import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib'
import bwipjs from 'bwip-js/browser'
import QRCode from 'qrcode'
import { formatarDocumento, formatarNumeroNota } from '@/lib/danfe-pdf'
import { textoPdf } from '@/lib/pdf-texto'

/** Único gerador DAMDFE do Farm Pro + — consumido por `pdf-do-manifesto.ts`. */

export type DamdfeNota = {
  numero: number
  serie: number
  chave: string
  valor: number
}

export type DamdfeVeiculo = {
  placa: string
  rntrc?: string
}

export type DamdfeDados = {
  numero: number
  serie: number
  chave: string
  status: string
  protocolo?: string
  dhEmissao?: string
  dhAutorizacao?: string
  protocoloEvento?: string
  dhEvento?: string
  emitente: string
  documento: string
  inscricaoEstadual: string
  logradouro?: string
  numeroEndereco?: string
  bairro?: string
  municipio?: string
  uf?: string
  cep?: string
  origem: string
  destino: string
  ufCarregamento?: string
  ufDescarregamento?: string
  percurso?: string
  placa: string
  ufPlaca: string
  rntrc?: string
  veiculos?: DamdfeVeiculo[]
  reboques: string[]
  condutor: string
  cpfCondutor: string
  pesoKg: string
  valorCarga: number
  seguradora: string
  apolice: string
  observacoes?: string
  notas: DamdfeNota[]
  /** Quantidade de CT-e vinculados (modelo 57). */
  qCte?: number
  homologacao?: boolean
}

const PAGE_W = 595.28
const PAGE_H = 841.89
const M = 18
const W = PAGE_W - M * 2
const BLACK = rgb(0, 0, 0)
/** #C4E1F7 — blocos azuis SimplesCT-e */
const BLUE = rgb(0xc4 / 255, 0xe1 / 255, 0xf7 / 255)
const WHITE = rgb(1, 1, 1)
/** #ECECEC — blocos cinza do modal */
const GRAY = rgb(0xec / 255, 0xec / 255, 0xec / 255)
const LINE = 0.5
const BLOCK_GAP = 4
const CONSULTA = 'https://dfe-portal.svrs.rs.gov.br/MDFE/Consulta'
const QR_BASE = 'https://dfe-portal.svrs.rs.gov.br/mdfe/qrCode'

const CODE128 = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213',
  '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
  '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211',
  '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331',
  '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
  '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214',
  '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
  '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
  '114131', '311141', '411131', '211412', '211214', '211232', '2331112',
]

/** DAMDFE visual limpo SimplesCT-e: blocos coloridos sem bordas + filetes horizontais. */
export async function gerarDamdfePdf(dados: DamdfeDados): Promise<Uint8Array> {
  const pdf = await PDFDocument.create()
  const page = pdf.addPage([PAGE_W, PAGE_H])
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
  const italic = await pdf.embedFont(StandardFonts.HelveticaOblique)

  const chave = dados.chave.replace(/\D/g, '').slice(0, 44)
  const tpAmb = dados.homologacao === false ? 1 : 2
  const qrUrl = `${QR_BASE}?chMDFe=${chave}&tpAmb=${tpAmb}`
  const qrDataUrl = await QRCode.toDataURL(qrUrl, {
    margin: 1,
    errorCorrectionLevel: 'M',
    width: 400,
    color: { dark: '#000000', light: '#FFFFFF' },
  })
  const qrBytes = Uint8Array.from(atob(qrDataUrl.split(',')[1] || ''), (c) => c.charCodeAt(0))
  const qrImg = await pdf.embedPng(qrBytes)

  // Colunas 50/50 para Veículo | Condutor (abaixo)
  const colGap = 14
  const colW = (W - colGap) / 2
  const leftX = M
  const rightX = M + colW + colGap

  // Topo: 69% esquerda / QR à direita a partir de 72%
  const W_topo = W * 0.69
  const qrSize = 108
  const qrZoneX = M + W * 0.72
  const qrZoneW = W - W * 0.72
  const qrX = qrZoneX + (qrZoneW - qrSize) / 2
  const yEmitTop = PAGE_H - M

  let y = yEmitTop

  // ========== Emitente + QR (topo direito, altura do cabeçalho) ==========
  const emitSize = 8
  const emitLh = 10.5
  text(page, win(dados.emitente.toUpperCase()), leftX, y - 12, 11, bold, W_topo)
  const qrBottom = yEmitTop - qrSize
  page.drawImage(qrImg, {
    x: qrX,
    y: qrBottom,
    width: qrSize,
    height: qrSize,
  })
  y -= 14
  const docLbl = dig(dados.documento).length === 11 ? 'CPF' : 'CNPJ'
  text(
    page,
    win(`${docLbl}: ${formatarDocumento(dados.documento)} - IE: ${fmtIe(dados.inscricaoEstadual)}`),
    leftX,
    y - emitSize,
    emitSize,
    font,
    W_topo,
  )
  y -= emitLh
  // Logradouro em linha única (8pt cabe em W_topo sem quebra)
  text(
    page,
    win(`Logradouro: ${dados.logradouro || '-'} - Nº: ${dados.numeroEndereco || 'SN'}`),
    leftX,
    y - emitSize,
    emitSize,
    font,
    W_topo,
  )
  y -= emitLh
  text(page, win(`Bairro: ${dados.bairro || '-'}`), leftX, y - emitSize, emitSize, font, W_topo)
  y -= emitLh
  text(
    page,
    win(`UF: ${dados.uf || '-'} - Município: ${dados.municipio || '-'} - CEP: ${fmtCep(dados.cep || '')}`),
    leftX,
    y - emitSize,
    emitSize,
    font,
    W_topo,
  )
  y -= emitLh
  // respiro ~6pt antes do título DAMDFE
  y -= 6

  // ========== Título DAMDFE (itálico, dentro de W_topo) ==========
  text(
    page,
    win('DAMDFE - Documento Auxiliar de Manifesto Eletrônico de Documentos Fiscais'),
    M,
    y - 12,
    10.5,
    italic,
    W_topo,
  )
  y -= 16

  const ufCar = (dados.ufCarregamento || ufOf(dados.origem) || dados.uf || '').toUpperCase()
  const ufDes = (dados.ufDescarregamento || ufOf(dados.destino) || dados.uf || '').toUpperCase()
  const dhEmi = fmtDh(dados.dhEmissao || dados.dhAutorizacao || '')

  // ========== Faixa azul (#C4E1F7) — total exatamente W_topo ==========
  const idH = 34
  const GAP_MS = 1 // Modelo | Série (vão de ponta a ponta)
  const GAP_B = 2.5
  const blueGaps = GAP_MS + GAP_B * 4 // 11pt
  const blueAvail = W_topo - blueGaps
  // pesos relativos ≈ % de W (6.5+20+5+21.5+7.5+7.5 = 68)
  const bModelo = blueAvail * (6.5 / 68)
  const bSerieNum = blueAvail * (20 / 68)
  const bFl = blueAvail * (5 / 68)
  const bDh = blueAvail * (21.5 / 68)
  const bUfCar = blueAvail * (7.5 / 68)
  const bUfDes = blueAvail - bModelo - bSerieNum - bFl - bDh - bUfCar

  softBlocks(page, font, bold, M, y, idH, BLUE, GAP_B, [
    { w: bModelo, fields: [{ label: 'Modelo', value: '58' }], gapAfter: GAP_MS },
    {
      w: bSerieNum,
      fields: [
        { label: 'Série', value: String(dados.serie || 0) },
        { label: 'Número', value: formatarNumeroNota(dados.numero) },
      ],
    },
    { w: bFl, fields: [{ label: 'FL', value: '1/1' }] },
    { w: bDh, fields: [{ label: 'Data e Hora de Emissão', value: dhEmi }] },
    { w: bUfCar, fields: [{ label: 'UF Carreg.', value: ufCar || '-' }] },
    { w: bUfDes, fields: [{ label: 'UF Descar.', value: ufDes || '-' }] },
  ])

  // Coluna esq. até fim da Data; coluna dir. a partir de UF Carreg.
  const modalLeftW = bModelo + GAP_MS + bSerieNum + GAP_B + bFl + GAP_B + bDh
  const fiscoX = M + modalLeftW + GAP_B
  const fiscoW = M + W - fiscoX
  y -= idH + 12

  // ========== Duas colunas: Modal (esq) + CONTROLE DO FISCO (dir) ==========
  const sectionTop = y
  const modalH = 34

  // —— Esquerda: Modal + Protocolo (alinhado ao fim de Data e Hora) ——
  text(page, win('Modal Rodoviário de Carga'), leftX, y - 11, 10.5, bold)
  y -= 14

  const modalGap = BLOCK_GAP
  const modalAvail = modalLeftW - modalGap * 3
  const wCte = (modalAvail - 4) / 4
  const wNfe = wCte
  const wPeso = wCte
  const wValor = wCte + 4
  softBlocks(page, font, bold, leftX, y, modalH, GRAY, modalGap, [
    { w: wCte, fields: [{ label: 'Qtd. CT-e', value: String(dados.qCte || 0).padStart(3, '0') }] },
    { w: wNfe, fields: [{ label: 'Qtd. NF-e', value: String(dados.notas.length).padStart(3, '0') }] },
    { w: wPeso, fields: [{ label: 'Peso Total (Kg)', value: fmtPeso(dados.pesoKg) }] },
    { w: wValor, fields: [{ label: 'Valor Total da Carga', value: money(dados.valorCarga) }] },
  ])
  let leftY = y - modalH - 12

  text(page, win('Protocolo de Autorização'), leftX, leftY - 10, 9, bold)
  leftY -= 14
  const protDh = fmtDhProt(dados.dhAutorizacao || '')
  const prot = [dados.protocolo || '-', protDh].filter(Boolean).join(' - ')
  text(page, win(prot), leftX, leftY - 10, 10.5, font, modalLeftW - 2)
  leftY -= 16

  // —— Direita: CONTROLE DO FISCO (início = UF Carreg.) ——
  let rightY = sectionTop
  text(page, 'CONTROLE DO FISCO', fiscoX, rightY - 11, 8, font)
  rightY -= 14

  const barH = 38
  const barW = fiscoW * 0.95
  const barX = fiscoX + (fiscoW - barW) / 2
  if (chave.length >= 44) {
    const png = await barrasCode128Png(chave.slice(0, 44))
    if (png) {
      const barImg = await pdf.embedPng(png)
      page.drawImage(barImg, { x: barX, y: rightY - barH, width: barW, height: barH })
    } else {
      drawBarcode(page, chave.slice(0, 44), barX, rightY - barH, barH, barW)
    }
  }
  rightY -= barH + 8

  text(page, win('Chave de Acesso'), fiscoX, rightY - 10, 9, bold)
  rightY -= 13
  const chaveFmt = formatarChave44(chave)
  const chaveExtra = drawChaveCompleta(page, font, chaveFmt, fiscoX, rightY - 9, fiscoW, 10.5)
  rightY -= 12 + chaveExtra
  text(page, win(`Consulte em ${CONSULTA}`), fiscoX, rightY - 9, 6.5, bold, fiscoW)
  rightY -= 14

  // ========== Veículo | Condutor — mesmo yInicioSecao ==========
  const yInicioSecao = Math.min(leftY, rightY) - 8
  const rntrcPadrao = (dados.rntrc || '').replace(/\D/g, '') || '00000000'
  const veiculos = (
    dados.veiculos?.length
      ? dados.veiculos
      : [
          { placa: dados.placa, rntrc: dados.rntrc },
          ...dados.reboques.map((placa) => ({ placa, rntrc: '' })),
        ]
  )
    .filter((v) => v.placa)
    .map((v, i) => ({
      placa: v.placa,
      rntrc: (v.rntrc || '').replace(/\D/g, '') || (i === 0 ? rntrcPadrao : '00000000'),
    }))

  const half = colW
  const rowH = 14
  const rows = Math.max(veiculos.length, 1)

  // cursors independentes a partir do mesmo Y
  let yVeic = yInicioSecao
  let yCond = yInicioSecao

  text(page, win('Veículo'), leftX, yVeic - 12, 10, bold)
  text(page, win('Condutor'), rightX, yCond - 12, 10, bold)
  yVeic -= 16
  yCond -= 16

  text(page, 'Placa', leftX + 2, yVeic - 11, 8, font)
  text(page, 'RNTRC', leftX + half * 0.48, yVeic - 11, 8, font)
  text(page, 'CPF', rightX + 2, yCond - 11, 8, font)
  text(page, 'Nome', rightX + half * 0.36, yCond - 11, 8, font)
  yVeic -= 14
  yCond -= 14
  // filete só abaixo do cabeçalho
  hline(page, leftX, yVeic, half)
  hline(page, rightX, yCond, half)

  for (let i = 0; i < rows; i++) {
    yVeic -= rowH
    yCond -= rowH
    const v = veiculos[i]
    if (v) {
      text(page, win(v.placa), leftX + 2, yVeic + 3, 9, bold)
      text(page, win(v.rntrc), leftX + half * 0.48, yVeic + 3, 9, font)
    }
    if (i === 0) {
      text(page, win(formatarDocumento(dados.cpfCondutor) || '-'), rightX + 2, yCond + 3, 9, bold)
      text(
        page,
        win((dados.condutor || '-').toUpperCase()),
        rightX + half * 0.36,
        yCond + 3,
        9,
        bold,
        half * 0.6,
      )
    }
    // Veículo: divisória só entre itens (não fecha após o último)
    if (i < rows - 1) hline(page, leftX, yVeic, half)
    // Condutor: só filete do cabeçalho — sem linha sob a única linha do motorista
  }

  // pdf-lib: Y cresce para cima — o bloco mais baixo tem o menor Y
  y = Math.min(yVeic, yCond) - 14

  // ========== Percurso ==========
  text(page, win('Percurso'), leftX, y - 11, 10, bold)
  y -= 16
  const perc =
    dados.percurso ||
    [ufCar, ufDes].filter(Boolean).join(' - ') ||
    `${dados.origem || '-'} / ${dados.destino || '-'}`
  text(page, win(perc), leftX + 2, y - 10, 10, bold)
  y -= 12
  hline(page, leftX, y, half)
  y -= 14

  // ========== Documentos da Carga ==========
  text(page, win('Documentos da Carga - NF-es'), M, y - 11, 10, bold)
  y -= 16
  text(page, win('Número'), M + 2, y - 10, 8, font)
  text(page, win('Chave de Acesso'), M + 90, y - 10, 8, font)
  y -= 13
  hline(page, M, y, W)

  const notasLista = dados.notas.slice(0, 16)
  if (!notasLista.length) {
    y -= 14
    text(page, '-', M + 2, y + 3, 9, font)
  } else {
    for (let i = 0; i < notasLista.length; i++) {
      const nota = notasLista[i]!
      y -= 14
      const nfeChave = formatarChave44(nota.chave)
      text(page, String(nota.numero), M + 2, y + 3, 9, bold)
      drawChaveCompleta(page, font, nfeChave, M + 90, y + 3, W - 94)
      if (i < notasLista.length - 1) hline(page, M, y, W)
    }
  }
  y -= 14

  // ========== Observações ==========
  text(page, win('Observações'), M, y - 11, 10, bold)
  y -= 16

  const obsLinhas = [
    dados.observacoes || '',
    dados.seguradora ? `Seguro: ${dados.seguradora}` : '',
    dados.apolice ? `Apólice: ${dados.apolice}` : '',
    dados.protocoloEvento
      ? `Evento: ${dados.protocoloEvento}${dados.dhEvento ? ` - ${fmtDh(dados.dhEvento)}` : ''}`
      : '',
  ].filter(Boolean)

  if (obsLinhas.length) {
    wrap(obsLinhas.join('  |  '), font, 8, W - 8)
      .slice(0, 5)
      .forEach((line, i) => text(page, win(line), M + 2, y - 10 - i * 11, 8, font))
  }

  text(page, win('Emitido por Farm Pro+'), M, M + 12, 7, font)

  if (dados.homologacao !== false) {
    const msg = 'EMITIDO EM AMBIENTE DE HOMOLOGAÇÃO - SEM VALOR FISCAL'
    const mw = bold.widthOfTextAtSize(win(msg), 8)
    text(page, win(msg), M + (W - mw) / 2, M + 2, 8, bold)
  }

  return pdf.save()
}

type SoftField = { label: string; value: string }
type SoftBlock = {
  w: number
  fields: SoftField[]
  /** índices de campo após os quais desenhar divisória branca vertical (1pt) */
  dividersAfter?: number[]
  /** gap branco após este bloco (override do gap padrão) */
  gapAfter?: number
}

/** Retângulos coloridos sem borda, separados por gap branco. */
function softBlocks(
  page: PDFPage,
  font: PDFFont,
  bold: PDFFont,
  x: number,
  y: number,
  h: number,
  fill: ReturnType<typeof rgb>,
  gap: number,
  blocks: SoftBlock[],
) {
  let cx = x
  for (let bi = 0; bi < blocks.length; bi++) {
    const block = blocks[bi]
    page.drawRectangle({
      x: cx,
      y: y - h,
      width: block.w,
      height: h,
      color: fill,
    })
    const n = Math.max(block.fields.length, 1)
    const slot = block.w / n
    const dividers = new Set(block.dividersAfter || [])
    block.fields.forEach((field, i) => {
      const fx = cx + i * slot + 4
      text(page, win(field.label), fx, y - 9, 6.2, font, slot - 6)
      const val = win(field.value || '-')
      const size = bold.widthOfTextAtSize(val, 9) > slot - 8 ? 7.2 : 9
      text(page, val, fx, y - h + 5, size, bold, slot - 6)
      if (dividers.has(i) && i < n - 1) {
        const dx = cx + (i + 1) * slot
        page.drawRectangle({
          x: dx - 0.5,
          y: y - h,
          width: 1,
          height: h,
          color: WHITE,
        })
      }
    })
    if (bi < blocks.length - 1) {
      cx += block.w + (block.gapAfter ?? gap)
    } else {
      cx += block.w
    }
  }
}

/** Chave completa sem reticências. Retorna altura extra se quebrou em 2 linhas. */
function drawChaveCompleta(
  page: PDFPage,
  font: PDFFont,
  chaveFmt: string,
  x: number,
  y: number,
  maxW: number,
  preferredSize = 10.5,
): number {
  const limpo = win(chaveFmt)
  for (let size = preferredSize; size >= 5.5; size -= 0.25) {
    if (font.widthOfTextAtSize(limpo, size) <= maxW) {
      page.drawText(limpo, { x, y, size, font, color: BLACK })
      return 0
    }
  }
  const grupos = limpo.split(/\s+/).filter(Boolean)
  const l1 = grupos.slice(0, 6).join(' ')
  const l2 = grupos.slice(6).join(' ')
  page.drawText(l1, { x, y, size: 7, font, color: BLACK })
  if (l2) {
    page.drawText(l2, { x, y: y - 9, size: 7, font, color: BLACK })
    return 9
  }
  return 0
}

/** 44 dígitos → 11 grupos de 4 com espaço. */
function formatarChave44(chave: string): string {
  return chave
    .replace(/\D/g, '')
    .slice(0, 44)
    .padStart(44, '0')
    .replace(/(\d{4})/g, '$1 ')
    .trim()
}

/** Code 128 via bwip-js (canvas no browser); null se indisponível. */
async function barrasCode128Png(chave44: string): Promise<Uint8Array | null> {
  if (typeof document === 'undefined') return null
  try {
    const canvas = document.createElement('canvas')
    bwipjs.toCanvas(canvas, {
      bcid: 'code128',
      text: chave44,
      scale: 3,
      height: 14,
      includetext: false,
      paddingwidth: 2,
      paddingheight: 0,
    })
    const b64 = canvas.toDataURL('image/png').split(',')[1] || ''
    return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
  } catch {
    return null
  }
}

function drawBarcode(page: PDFPage, chave: string, x: number, y: number, height: number, maxWidth: number) {
  const digitos = chave.replace(/\D/g, '').slice(0, 44)
  if (digitos.length < 44) return
  const pares = digitos.length % 2 === 0 ? digitos : `0${digitos}`
  const codes = [105]
  for (let i = 0; i < pares.length; i += 2) codes.push(Number(pares.slice(i, i + 2)))
  let sum = codes[0] ?? 105
  for (let i = 1; i < codes.length; i++) sum += (codes[i] ?? 0) * i
  codes.push(sum % 103, 106)
  const pattern = codes.map((c) => CODE128[c] ?? '').join('')
  const modules = [...pattern].reduce((t, ch) => t + Number(ch), 0)
  const quiet = 10
  const module = maxWidth / (modules + quiet * 2)
  let cursor = x + quiet * module
  let bar = true
  for (const ch of pattern) {
    const w = Number(ch) * module
    if (bar && w > 0) {
      page.drawRectangle({
        x: cursor,
        y,
        width: Math.max(w, 0.4),
        height,
        color: BLACK,
      })
    }
    cursor += w
    bar = !bar
  }
}

function text(
  page: PDFPage,
  value: string,
  x: number,
  y: number,
  size: number,
  font: PDFFont,
  maxWidth?: number,
) {
  const t = maxWidth ? clip(value, font, size, maxWidth) : value
  page.drawText(t, { x, y, size, font, color: BLACK })
}

function hline(page: PDFPage, x: number, y: number, w: number) {
  page.drawLine({ start: { x, y }, end: { x: x + w, y }, thickness: LINE, color: BLACK })
}

function clip(texto: string, font: PDFFont, size: number, width: number): string {
  const clean = win(texto)
  if (font.widthOfTextAtSize(clean, size) <= width) return clean
  let cut = clean
  while (cut.length > 1 && font.widthOfTextAtSize(`${cut}...`, size) > width) cut = cut.slice(0, -1)
  return `${cut.trimEnd()}...`
}

function wrap(texto: string, font: PDFFont, size: number, width: number): string[] {
  const words = win(texto).split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let cur = ''
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w
    if (font.widthOfTextAtSize(next, size) <= width) {
      cur = next
      continue
    }
    if (cur) lines.push(cur)
    cur = clip(w, font, size, width)
  }
  if (cur) lines.push(cur)
  return lines
}

function money(v: number) {
  return v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function fmtPeso(pesoKg: string): string {
  const raw = String(pesoKg || '').trim()
  if (!raw) return '0,00'
  let n: number
  if (/,/.test(raw)) n = Number(raw.replace(/\./g, '').replace(',', '.'))
  else if (/^\d{1,3}(\.\d{3})+$/.test(raw)) n = Number(raw.replace(/\./g, ''))
  else n = Number(raw)
  if (!Number.isFinite(n) || n < 0) return raw
  return n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function fmtCep(cep: string): string {
  const d = dig(cep)
  if (d.length === 8) return d.replace(/(\d{2})(\d{3})(\d{3})/, '$1.$2-$3')
  return cep || '-'
}

function fmtIe(ie: string): string {
  const d = dig(ie)
  if (d.length === 9) return `${d.slice(0, 2)}/${d.slice(2)}`
  return ie || '-'
}

function fmtDh(valor: string): string {
  if (!valor) return ''
  const m = valor.match(/(\d{2}\/\d{2}\/\d{4})[,\s-]+(\d{2}:\d{2}:\d{2})/)
  if (m) return `${m[1]} - ${m[2]}`
  try {
    const d = new Date(valor)
    if (!Number.isNaN(d.getTime())) {
      return `${d.toLocaleDateString('pt-BR')} - ${d.toLocaleTimeString('pt-BR', { hour12: false })}`
    }
  } catch {
    /* ignore */
  }
  return valor.replace(',', ' -')
}

function fmtDhProt(valor: string): string {
  if (!valor) return ''
  const m = valor.match(/(\d{2}\/\d{2}\/\d{4})[,\s-]+(\d{2}:\d{2}:\d{2})/)
  if (m) return `${m[1]} ${m[2]}`
  try {
    const d = new Date(valor)
    if (!Number.isNaN(d.getTime())) {
      return `${d.toLocaleDateString('pt-BR')} ${d.toLocaleTimeString('pt-BR', { hour12: false })}`
    }
  } catch {
    /* ignore */
  }
  return valor.replace(',', ' ').replace(/\s-\s/, ' ')
}

function ufOf(valor: string): string {
  const parts = valor.split(/[|/]/).map((p) => p.trim().toUpperCase())
  return parts.find((p) => /^[A-Z]{2}$/.test(p)) || valor.toUpperCase().match(/\b([A-Z]{2})\b/)?.[1] || ''
}

function dig(v: string) {
  return v.replace(/\D/g, '')
}

function win(valor: string): string {
  return textoPdf(valor)
}
