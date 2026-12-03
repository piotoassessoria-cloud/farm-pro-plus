import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib'
import {
  aplicarTpEmisNaChave,
  digitoChave,
  montarChaveAcesso,
} from '@/lib/nfe/chave'
import { textoPdf } from '@/lib/pdf-texto'

export { aplicarTpEmisNaChave, digitoChave, montarChaveAcesso }

export type DanfeParte = {
  nome: string
  documento: string
  inscricaoEstadual: string
  endereco: string
  bairro: string
  municipio: string
  uf: string
  cep: string
  telefone: string
}

export type DanfeProduto = {
  codigo: string
  descricao: string
  ncm: string
  cst: string
  cfop: string
  unidade: string
  quantidade: number
  valorUnitario: number
  valorTotal: number
  baseIcms?: number
  valorIcms?: number
  aliquotaIcms?: number
  valorIpi?: number
  aliquotaIpi?: number
}

export type DanfeTransportador = {
  nome: string
  documento: string
  endereco: string
  municipio: string
  uf: string
  inscricaoEstadual: string
  placa: string
  ufPlaca: string
}

export type DanfeDados = {
  numero: number
  serie: number
  chave: string
  dataEmissao: Date
  tipo: 'saida' | 'entrada'
  natureza: string
  emitente: DanfeParte
  destinatario: DanfeParte
  produtos: DanfeProduto[]
  desconto: number
  totalProdutos: number
  totalNota: number
  baseIcms?: number
  valorIcms?: number
  baseIcmsSt?: number
  valorIcmsSt?: number
  valorFrete?: number
  valorSeguro?: number
  outrasDespesas?: number
  valorIpi?: number
  transporte: string
  transportador: DanfeTransportador
  quantidadeVolumes: string
  especie: string
  pesoBruto: string
  pesoLiquido: string
  informacoes: string
  titulo?: string
  protocolo?: string
  reservaFisco?: string
  homologacao?: boolean
}

/** A4: 210×297 mm. Margem ~5 mm. */
const PAGE_W = 595.28
const PAGE_H = 841.89
const M = 14.17
const BLACK = rgb(0, 0, 0)
const LABEL = rgb(0.12, 0.12, 0.12)
/** Caixas encostadas (gap 0) — encontro arredondado NFePHP / Farm Pro +. */
const CELL_GAP = 0
const BOX_RADIUS = 3

/**
 * Retângulo com cantos arredondados via SVG path.
 * `y` é top-down (distância do topo da página), como nas demais caixas do DANFE.
 * O path usa coords SVG (Y para baixo); pdf-lib aplica scale(1,-1) a partir do topo-esquerdo.
 */
function drawRoundedBox(
  page: PDFPage,
  opts: {
    x: number
    y: number
    width: number
    height: number
    radius?: number
    borderWidth?: number
    borderColor?: ReturnType<typeof rgb>
    fillColor?: ReturnType<typeof rgb>
  },
) {
  const w = Math.max(opts.width, 0.5)
  const h = Math.max(opts.height, 0.5)
  const r = Math.min(opts.radius ?? BOX_RADIUS, w / 2, h / 2)
  const pdfTop = PAGE_H - opts.y
  const path =
    `M ${r},0 ` +
    `H ${w - r} ` +
    `A ${r} ${r} 0 0 1 ${w},${r} ` +
    `V ${h - r} ` +
    `A ${r} ${r} 0 0 1 ${w - r},${h} ` +
    `H ${r} ` +
    `A ${r} ${r} 0 0 1 0,${h - r} ` +
    `V ${r} ` +
    `A ${r} ${r} 0 0 1 ${r},0 ` +
    `Z`
  page.drawSvgPath(path, {
    x: opts.x,
    y: pdfTop,
    borderWidth: opts.borderWidth ?? 0.5,
    borderColor: opts.borderColor ?? BLACK,
    color: opts.fillColor,
  })
}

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

export function formatarNumeroNota(numero: number): string {
  const digitos = String(Math.abs(Math.trunc(numero))).padStart(9, '0').slice(-9)
  return digitos.replace(/(\d{3})(\d{3})(\d{3})/, '$1.$2.$3')
}

export function formatarChave(chave: string): string {
  return chave.replace(/\D/g, '').replace(/(\d{4})(?=\d)/g, '$1 ').trim()
}

export function formatarDocumento(documento: string): string {
  const d = documento.replace(/\D/g, '')
  if (d.length === 11) return d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
  if (d.length === 14) return d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5')
  return documento
}

export function formatarCep(cep: string): string {
  const d = cep.replace(/\D/g, '')
  if (d.length === 8) return d.replace(/(\d{5})(\d{3})/, '$1-$2')
  return cep
}

function moeda(value: number): string {
  return value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function decimal(value: number, casas: number): string {
  return value.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })
}

function dataBrasil(data: Date): string {
  return data.toLocaleDateString('pt-BR', { timeZone: 'America/Belem' })
}

function horaBrasil(data: Date): string {
  return data.toLocaleTimeString('pt-BR', {
    timeZone: 'America/Belem',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })
}

/** WinAnsi-safe: remove glyphs que crasham StandardFonts no pdf-lib. */
function latin(value: string | null | undefined): string {
  return textoPdf(value)
}

function limitar(texto: string, font: PDFFont, size: number, largura: number): string {
  const limpo = latin(texto)
  if (font.widthOfTextAtSize(limpo, size) <= largura) return limpo
  let corte = limpo
  while (corte.length > 1 && font.widthOfTextAtSize(`${corte}...`, size) > largura) {
    corte = corte.slice(0, -1)
  }
  return `${corte.trimEnd()}...`
}

function quebrar(texto: string, font: PDFFont, size: number, largura: number): string[] {
  const palavras = latin(texto).split(/\s+/).filter(Boolean)
  const linhas: string[] = []
  let atual = ''
  for (const palavra of palavras) {
    const candidata = atual ? `${atual} ${palavra}` : palavra
    if (font.widthOfTextAtSize(candidata, size) <= largura) {
      atual = candidata
      continue
    }
    if (atual) linhas.push(atual)
    atual = limitar(palavra, font, size, largura)
  }
  if (atual) linhas.push(atual)
  return linhas
}

function desenharCodigoBarras(page: PDFPage, chave: string, x: number, y: number, altura: number, larguraMaxima: number) {
  const digitos = chave.replace(/\D/g, '')
  const pares = digitos.length % 2 === 0 ? digitos : `0${digitos}`
  const codigos = [105]
  for (let i = 0; i < pares.length; i += 2) codigos.push(Number(pares.slice(i, i + 2)))
  let soma = codigos[0] ?? 105
  for (let i = 1; i < codigos.length; i += 1) soma += (codigos[i] ?? 0) * i
  codigos.push(soma % 103, 106)
  const padrao = codigos.map((codigo) => CODE128[codigo] ?? '').join('')
  const modulos = [...padrao].reduce((total, item) => total + Number(item), 0)
  const modulo = Math.min(1.15, larguraMaxima / Math.max(modulos, 1))
  let cursor = x
  let barra = true
  for (const item of padrao) {
    const largura = Number(item) * modulo
    if (barra) {
      page.drawRectangle({ x: cursor, y, width: largura, height: altura, color: BLACK })
    }
    cursor += largura
    barra = !barra
  }
}

/**
 * DANFE Layout 4.00 (padrão SEFAZ / NFePHP–Farm Pro +) — A4 portrait, Times Roman.
 */
export async function gerarDanfePdf(dados: DanfeDados): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  let page = doc.addPage([PAGE_W, PAGE_H])
  const font = await doc.embedFont(StandardFonts.TimesRoman)
  const bold = await doc.embedFont(StandardFonts.TimesRomanBold)
  const italic = await doc.embedFont(StandardFonts.TimesRomanItalic)
  const W = PAGE_W - M * 2
  let top = M * 0.35

  const BORDER = 0.5

  const caixa = (x: number, y: number, w: number, h: number, fill?: ReturnType<typeof rgb>) => {
    drawRoundedBox(page, {
      x,
      y,
      width: w,
      height: h,
      radius: BOX_RADIUS,
      borderWidth: BORDER,
      borderColor: BLACK,
      fillColor: fill,
    })
  }

  /** `yDoc` = distância do topo da página (top-down). Baseline PDF = PAGE_H - yDoc - size. */
  const texto = (valor: string, x: number, yDoc: number, size: number, fonte: PDFFont = font, cor = BLACK) => {
    page.drawText(latin(valor), { x, y: PAGE_H - yDoc - size, size, font: fonte, color: cor })
  }

  const rotulo = (valor: string, x: number, yDoc: number, size = 5) => texto(valor, x, yDoc, size, font, LABEL)

  /**
   * Desenha texto cabendo em maxWidth com 2pt de padding L/R.
   * Se estourar, reduz fontSize proporcionalmente até minSize.
   * `y` é baseline PDF (bottom-up). `x` é a borda esquerda da célula.
   */
  const drawFittedText = (
    text: string,
    opts: {
      x: number
      y: number
      maxWidth: number
      font: PDFFont
      fontSize: number
      align?: 'left' | 'center' | 'right'
      minSize?: number
      color?: ReturnType<typeof rgb>
    },
  ) => {
    const limpo = latin(text || ' ')
    const minSize = opts.minSize ?? 6
    const avail = Math.max(1, opts.maxWidth - 4)
    let size = opts.fontSize
    const w0 = opts.font.widthOfTextAtSize(limpo, size)
    if (w0 > avail) {
      size = Math.max(minSize, (size * avail) / w0)
    }
    const tw = opts.font.widthOfTextAtSize(limpo, size)
    const align = opts.align || 'left'
    const drawX =
      align === 'right'
        ? opts.x + opts.maxWidth - 2 - tw
        : align === 'center'
          ? opts.x + (opts.maxWidth - tw) / 2
          : opts.x + 2
    page.drawText(limpo, {
      x: drawX,
      y: opts.y,
      size,
      font: opts.font,
      color: opts.color ?? BLACK,
    })
    return size
  }

  type CampoOpts = {
    align?: 'left' | 'center' | 'right'
    boldValor?: boolean
    rotuloSize?: number
    /** Quebra em até 2 linhas sem truncar com "...". */
    wrap?: boolean
    /** Desenha o valor inteiro sem `limitar`/`...` (ainda pode auto-reduzir via drawFittedText). */
    noTruncate?: boolean
  }

  /** Caixa arredondada: rótulo a 6.2pt do topo; valor com baseline a 4.2pt da base. */
  const campo = (
    x: number,
    y: number,
    w: number,
    h: number,
    titulo: string,
    valor: string,
    size = 8.5,
    opts?: CampoOpts,
  ) => {
    caixa(x, y, w, h)
    const yTopo = PAGE_H - y
    const yBase = PAGE_H - y - h
    const rotSize = opts?.rotuloSize ?? 5
    drawFittedText(titulo, {
      x,
      y: yTopo - 6.2,
      maxWidth: w,
      font,
      fontSize: rotSize,
      align: 'left',
      minSize: 4.5,
      color: LABEL,
    })
    const fonteVal = opts?.boldValor === false ? font : bold
    const align = opts?.align || 'left'
    const maxWrap = Math.max(1, w - 4)
    if (opts?.wrap) {
      const linhas = quebrar(valor || ' ', fonteVal, size, maxWrap).slice(0, 2)
      const lineGap = size + 1
      linhas.forEach((l, i) => {
        const yLine = yBase + 4.2 + (linhas.length - 1 - i) * lineGap
        drawFittedText(l, {
          x,
          y: yLine,
          maxWidth: w,
          font: fonteVal,
          fontSize: size,
          align,
          minSize: 6,
        })
      })
      return
    }
    const bruto = latin(valor || ' ')
    const val = opts?.noTruncate ? bruto : limitar(bruto, fonteVal, size, maxWrap)
    drawFittedText(val, {
      x,
      y: yBase + 4.2,
      maxWidth: w,
      font: fonteVal,
      fontSize: size,
      align,
      minSize: 6,
    })
  }

  const linhaCamposOpts = (
    col: {
      w: number
      rotulo: string
      valor: string
      size?: number
      align?: 'left' | 'center' | 'right'
      boldValor?: boolean
      rotuloSize?: number
      wrap?: boolean
      noTruncate?: boolean
    },
  ): CampoOpts => ({
    align: col.align,
    boldValor: col.boldValor,
    rotuloSize: col.rotuloSize,
    wrap: col.wrap,
    noTruncate: col.noTruncate,
  })

  /** Título de seção flush-left (sem faixa cinza). */
  const faixa = (y: number, _h: number, titulo: string) => {
    texto(titulo, M, y + 1, 7, bold)
  }

  const linhaCampos = (
    y: number,
    h: number,
    cols: {
      w: number
      rotulo: string
      valor: string
      size?: number
      align?: 'left' | 'center' | 'right'
      boldValor?: boolean
      rotuloSize?: number
      wrap?: boolean
      noTruncate?: boolean
    }[],
  ) => {
    let x = M
    for (const col of cols) {
      campo(x, y, col.w, h, col.rotulo, col.valor, col.size ?? 8.5, linhaCamposOpts(col))
      x += col.w
    }
  }

  /** Altura mínima de linha de campos (rótulo + valor com respiro). */
  const ROW_H = 19

  // Frete próprio (0/3) sem transportadora → dados do emitente
  const freteCodigo = String(dados.transporte || '').trim().charAt(0)
  const freteProprio = freteCodigo === '0' || freteCodigo === '3'
  const semTransportadora =
    !String(dados.transportador.nome || '').trim() && !String(dados.transportador.documento || '').trim()
  const usarEmitenteFrete = freteProprio && semTransportadora
  const placaInfo =
    String(dados.transportador.placa || '').trim() ||
    (String(dados.informacoes || '').match(/PLACA[:\s]+([A-Z]{3}[0-9][A-Z0-9][0-9]{2})/i)?.[1] || '').toUpperCase()
  const transp = usarEmitenteFrete
    ? {
        nome: dados.emitente.nome,
        documento: dados.emitente.documento,
        endereco: dados.emitente.endereco,
        municipio: dados.emitente.municipio,
        uf: dados.emitente.uf,
        inscricaoEstadual: dados.emitente.inscricaoEstadual,
        placa: placaInfo,
        ufPlaca: dados.transportador.ufPlaca || dados.emitente.uf,
      }
    : {
        ...dados.transportador,
        placa: placaInfo || dados.transportador.placa,
      }
  const transpDocFmt = formatarDocumento(transp.documento)

  const vazioNum = (v: string) => {
    const t = String(v || '').trim()
    if (!t) return true
    const n = Number(t.replace(/\./g, '').replace(',', '.').replace(/[^\d.-]/g, ''))
    return !Number.isFinite(n) || n === 0
  }
  const somaQtdItens = dados.produtos.reduce((s, p) => s + (Number(p.quantidade) || 0), 0)
  const qtdItensFmt = decimal(somaQtdItens, 3)
  let qtdVolumes = dados.quantidadeVolumes
  let pesoBrutoTxt = dados.pesoBruto
  let pesoLiquidoTxt = dados.pesoLiquido
  let especieTxt = dados.especie
  if (freteProprio) {
    if (vazioNum(qtdVolumes)) qtdVolumes = qtdItensFmt
    if (vazioNum(pesoBrutoTxt)) pesoBrutoTxt = qtdItensFmt
    if (vazioNum(pesoLiquidoTxt)) pesoLiquidoTxt = qtdItensFmt
    if (!String(especieTxt || '').trim()) especieTxt = 'GRANEL'
  }

  const serieTxt = String(dados.serie).padStart(3, '0')
  const numeroTxt = formatarNumeroNota(dados.numero)
  const chaveFmt = formatarChave(dados.chave)
  const digitoTipo = dados.tipo === 'entrada' ? '0' : '1'
  const emitDoc = formatarDocumento(dados.emitente.documento)
  const destDoc = formatarDocumento(dados.destinatario.documento)
  const emitCep = formatarCep(dados.emitente.cep)
  const destCep = formatarCep(dados.destinatario.cep)

  // ========== 1. CANHOTO ==========
  const canhotoH = 58
  const reciboW = W * 0.82
  const nfBoxW = W - reciboW
  caixa(M, top, reciboW, canhotoH)
  caixa(M + reciboW, top, nfBoxW, canhotoH)

  const destResumo = [
    dados.destinatario.nome.toUpperCase(),
    dados.destinatario.endereco,
    dados.destinatario.bairro,
    `${dados.destinatario.municipio}-${dados.destinatario.uf}`,
  ]
    .filter(Boolean)
    .join(' ')
  const canhotoL1 =
    `RECEBEMOS DE ${dados.emitente.nome.toUpperCase()} OS PRODUTOS E/OU SERVIÇOS CONSTANTES DA NOTA FISCAL ELETRÔNICA INDICADA ABAIXO.`
  const canhotoL2 = `EMISSÃO: ${dataBrasil(dados.dataEmissao)} VALOR TOTAL: R$ ${moeda(dados.totalNota)} DESTINATÁRIO: ${destResumo}`
  const canhotoLineH = 7.5
  texto(limitar(canhotoL1, font, 6.5, reciboW - 8), M + 3, top + 2, 6.5)
  texto(limitar(canhotoL2, font, 6.5, reciboW - 8), M + 3, top + 2 + canhotoLineH, 6.5)

  const assY = top + 28
  const dataRecW = reciboW * 0.22
  const assH = canhotoH - 28
  caixa(M, assY, dataRecW, assH)
  caixa(M + dataRecW, assY, reciboW - dataRecW, assH)
  rotulo('DATA DE RECEBIMENTO', M + 2, assY + 1.5, 5)
  rotulo('IDENTIFICAÇÃO E ASSINATURA DO RECEBEDOR', M + dataRecW + 2, assY + 1.5, 5)

  {
    const nfeX = M + reciboW
    const nfeTit = 'NF-e'
    const nfeTitW = bold.widthOfTextAtSize(nfeTit, 12)
    texto(nfeTit, nfeX + (nfBoxW - nfeTitW) / 2, top + 8, 12, bold)
    texto(`Nº. ${numeroTxt}`, nfeX + 6, top + 26, 9.5, bold)
    texto(`Série ${serieTxt}`, nfeX + 6, top + 38, 9.5, bold)
  }

  // Linha pontilhada de corte
  const cutY = PAGE_H - top - canhotoH - 5
  page.drawLine({
    start: { x: M, y: cutY },
    end: { x: M + W, y: cutY },
    thickness: 0.6,
    color: BLACK,
    dashArray: [3, 2],
  })
  top += canhotoH + 8

  // ========== 2. CABEÇALHO 3 COLUNAS (~41% | ~17% | ~42%) ==========
  const cabH = 96
  const emitW = W * 0.41
  const danfeW = W * 0.17
  const chaveW = W - emitW - danfeW
  caixa(M, top, emitW, cabH)
  caixa(M + emitW, top, danfeW, cabH)

  // Emitente — título no topo; bloco Nome/Endereço centralizado verticalmente
  {
    const rotEmit = 'IDENTIFICAÇÃO DO EMITENTE'
    const rotEmitW = italic.widthOfTextAtSize(latin(rotEmit), 6)
    texto(rotEmit, M + (emitW - rotEmitW) / 2, top + 3, 6, italic)

    const padX = 7
    const maxW = emitW - 14
    const nomeEmit = dados.emitente.nome.toUpperCase()
    const logradouro = String(dados.emitente.endereco || '').trim()
    const bairroCep = [dados.emitente.bairro, emitCep].filter(Boolean).join(' - ')
    const munUf = [
      `${dados.emitente.municipio} - ${dados.emitente.uf}`,
      dados.emitente.telefone ? `Fone/Fax: ${dados.emitente.telefone}` : '',
    ]
      .filter(Boolean)
      .join(' ')

    const bodySize = 6.5
    const nomeSize = 12
    const lineGap = 2.5
    const linhas: { text: string; size: number; fonte: PDFFont; fit?: boolean }[] = [
      { text: nomeEmit, size: nomeSize, fonte: bold },
      { text: logradouro, size: bodySize, fonte: font, fit: true },
      { text: bairroCep, size: bodySize, fonte: font },
      { text: munUf, size: bodySize, fonte: font },
    ].filter((l) => l.text.replace(/[-/:\s|]/g, ''))

    const blockH = linhas.reduce((s, l, i) => s + l.size + (i > 0 ? lineGap : 0), 0)
    const titleReserve = 14
    const avail = cabH - titleReserve - 4
    let yCursor = top + titleReserve + Math.max(0, (avail - blockH) / 2)
    for (const l of linhas) {
      if (l.fit) {
        drawFittedText(l.text, {
          x: M + padX,
          y: PAGE_H - yCursor - l.size,
          maxWidth: maxW,
          font: l.fonte,
          fontSize: l.size,
          align: 'center',
          minSize: 6,
        })
      } else {
        const t = limitar(l.text, l.fonte, l.size, maxW)
        const tw = l.fonte.widthOfTextAtSize(t, l.size)
        texto(t, M + (emitW - tw) / 2, yCursor, l.size, l.fonte)
      }
      yCursor += l.size + lineGap
    }
  }

  // DANFE central — texto livre ENTRADA/SAÍDA; caixa só no dígito; Folha com folga inferior
  const dx = M + emitW
  {
    const danfeTit = 'DANFE'
    const danfeTitW = bold.widthOfTextAtSize(danfeTit, 12)
    texto(danfeTit, dx + (danfeW - danfeTitW) / 2, top + 3, 12, bold)
    quebrar('Documento Auxiliar da Nota Fiscal Eletrônica', font, 7, danfeW - 8).forEach((l, i) => {
      const lw = font.widthOfTextAtSize(latin(l), 7)
      texto(l, dx + (danfeW - lw) / 2, top + 15 + i * 8, 7)
    })

    const tipoY = top + 33
    texto('0 - ENTRADA', dx + 4, tipoY, 5.5, font)
    texto('1 - SAÍDA', dx + 4, tipoY + 9, 5.5, font)
    const digBoxW = 18
    const digBoxH = 20
    const digBoxX = dx + danfeW - digBoxW - 4
    caixa(digBoxX, tipoY, digBoxW, digBoxH)
    const digW = bold.widthOfTextAtSize(digitoTipo, 13)
    texto(digitoTipo, digBoxX + (digBoxW - digW) / 2, tipoY + 3.5, 13, bold)

    texto(`Nº. ${numeroTxt}`, dx + 4, top + 56, 9.5, bold)
    texto(`Série ${serieTxt}`, dx + 4, top + 66, 9.5, bold)
    // Folha ≥ 3.5pt acima da borda inferior (cabH - size - 3.5 = 84.5)
    texto('Folha 1/1', dx + 4, top + 76, 8, italic)
  }

  // Direita: 3 caixas arredondadas encostadas (gap 0), altura total = cabH
  const cx = M + emitW + danfeW
  const chaveBoxH = 25
  const consH = 30
  const barH = cabH - chaveBoxH - consH

  // Caixa 1 — Código de barras (padding 12pt L/R, 5pt topo/base)
  caixa(cx, top, chaveW, barH)
  const chaveDigitos = dados.chave.replace(/\D/g, '')
  if (chaveDigitos.length >= 44) {
    desenharCodigoBarras(
      page,
      chaveDigitos,
      cx + 12,
      PAGE_H - top - barH + 5,
      barH - 10,
      chaveW - 24,
    )
  }

  // Caixa 2 — CHAVE DE ACESSO (~25pt)
  const chaveBoxTop = top + barH
  caixa(cx, chaveBoxTop, chaveW, chaveBoxH)
  {
    const yTopoCh = PAGE_H - chaveBoxTop
    const yBaseCh = PAGE_H - chaveBoxTop - chaveBoxH
    page.drawText(latin('CHAVE DE ACESSO'), {
      x: cx + 3,
      y: yTopoCh - 6,
      size: 5.5,
      font,
      color: LABEL,
    })
    const ch = limitar(chaveFmt, bold, 8.5, chaveW - 8)
    const chW = bold.widthOfTextAtSize(ch, 8.5)
    page.drawText(ch, {
      x: cx + (chaveW - chW) / 2,
      y: yBaseCh + 5,
      size: 8.5,
      font: bold,
      color: BLACK,
    })
  }

  // Caixa 3 — Consulta nacional (fecha na base do DANFE)
  const consTop = chaveBoxTop + chaveBoxH
  caixa(cx, consTop, chaveW, consH)
  {
    const consLinhas = [
      'Consulta de autenticidade no portal nacional da NF-e',
      'www.nfe.fazenda.gov.br/portal ou no site da Sefaz Autorizadora',
    ]
    const lineH = 10
    const blockH = consLinhas.length * lineH
    const startYDoc = consTop + (consH - blockH) / 2
    consLinhas.forEach((l, i) => {
      const lw = font.widthOfTextAtSize(latin(l), 8)
      texto(l, cx + (chaveW - lw) / 2, startYDoc + i * lineH, 8)
    })
  }

  top += cabH

  // ========== Natureza | Protocolo (protocolo alinhado à coluna direita, encostado na Caixa 3) ==========
  const natW = W - chaveW
  const protTxt = String(dados.protocolo || '').replace(/\s*-\s*/, ' - ') || 'SEM VALOR FISCAL'
  const ctr8 = { align: 'center' as const, boldValor: true as const }
  campo(M, top, natW, ROW_H, 'NATUREZA DA OPERAÇÃO', dados.natureza, 9, { ...ctr8 })
  // Protocolo: caixa própria sob a coluna direita
  {
    const protH = ROW_H
    caixa(cx, top, chaveW, protH)
    const yTopoP = PAGE_H - top
    const yBaseP = PAGE_H - top - protH
    page.drawText(latin('PROTOCOLO DE AUTORIZAÇÃO DE USO'), {
      x: cx + 3,
      y: yTopoP - 6,
      size: 5.5,
      font,
      color: LABEL,
    })
    const val = limitar(protTxt, bold, 9.5, chaveW - 8)
    const valW = bold.widthOfTextAtSize(val, 9.5)
    page.drawText(val, {
      x: cx + (chaveW - valW) / 2,
      y: yBaseP + 5,
      size: 9.5,
      font: bold,
      color: BLACK,
    })
  }
  top += ROW_H

  // ========== IE | Municipal | IE subst | CNPJ ==========
  const ieW = W / 4
  linhaCampos(top, ROW_H, [
    { w: ieW, rotulo: 'INSCRIÇÃO ESTADUAL', valor: dados.emitente.inscricaoEstadual, size: 8.5, ...ctr8 },
    { w: ieW, rotulo: 'INSCRIÇÃO MUNICIPAL', valor: '', size: 8.5, ...ctr8 },
    { w: ieW, rotulo: 'INSCRIÇÃO ESTADUAL DO SUBST. TRIBUT.', valor: '', size: 8.5, ...ctr8, rotuloSize: 4.5 },
    { w: ieW, rotulo: 'CNPJ / CPF', valor: emitDoc, size: 8.5, ...ctr8 },
  ])
  top += ROW_H

  // ========== Destinatário ==========
  faixa(top, 10, 'DESTINATÁRIO / REMETENTE')
  top += 10
  const dw = 88
  const mid = W - dw
  const destOpts = { boldValor: true as const }
  const leftV = { ...destOpts, align: 'left' as const }
  const ctrV = { ...destOpts, align: 'center' as const }
  linhaCampos(top, ROW_H, [
    { w: mid * 0.58, rotulo: 'NOME / RAZÃO SOCIAL', valor: dados.destinatario.nome.toUpperCase(), size: 9, ...leftV },
    { w: mid * 0.42, rotulo: 'CNPJ / CPF', valor: destDoc, size: 8.5, ...ctrV },
    { w: dw, rotulo: 'DATA DA EMISSÃO', valor: dataBrasil(dados.dataEmissao), size: 8.5, ...ctrV },
  ])
  top += ROW_H
  linhaCampos(top, ROW_H, [
    { w: mid * 0.48, rotulo: 'ENDEREÇO', valor: dados.destinatario.endereco, size: 8.5, ...leftV },
    { w: mid * 0.3, rotulo: 'BAIRRO / DISTRITO', valor: dados.destinatario.bairro, size: 8.5, ...ctrV },
    { w: mid * 0.22, rotulo: 'CEP', valor: destCep, size: 8.5, ...ctrV },
    { w: dw, rotulo: 'DATA DA SAÍDA/ENTRADA', valor: '', size: 8.5, ...ctrV },
  ])
  top += ROW_H
  linhaCampos(top, ROW_H, [
    { w: mid * 0.38, rotulo: 'MUNICÍPIO', valor: dados.destinatario.municipio, size: 8.5, ...leftV },
    { w: mid * 0.08, rotulo: 'UF', valor: dados.destinatario.uf, size: 8.5, ...ctrV },
    { w: mid * 0.24, rotulo: 'FONE / FAX', valor: dados.destinatario.telefone, size: 8.5, ...ctrV },
    { w: mid * 0.3, rotulo: 'INSCRIÇÃO ESTADUAL', valor: dados.destinatario.inscricaoEstadual, size: 8.5, ...ctrV },
    { w: dw, rotulo: 'HORA DA SAÍDA/ENTRADA', valor: '', size: 8.5, ...ctrV },
  ])
  top += ROW_H

  // ========== Cálculo do imposto ==========
  faixa(top, 10, 'CÁLCULO DO IMPOSTO')
  top += 10
  const impW = [
    W * 0.135,
    W * 0.115,
    W * 0.14,
    W * 0.135,
    W * 0.125,
    W * 0.115,
    W * 0.11,
    W * 0.125,
  ]
  const impostoH = ROW_H
  const impOpts = { align: 'right' as const, boldValor: true as const, rotuloSize: 4.5 }
  linhaCampos(top, impostoH, [
    { w: impW[0], rotulo: 'BASE DE CÁLC. DO ICMS', valor: moeda(dados.baseIcms || 0), size: 8.5, ...impOpts },
    { w: impW[1], rotulo: 'VALOR DO ICMS', valor: moeda(dados.valorIcms || 0), size: 8.5, ...impOpts },
    { w: impW[2], rotulo: 'BASE DE CÁLC. ICMS S.T.', valor: moeda(dados.baseIcmsSt || 0), size: 8.5, ...impOpts },
    { w: impW[3], rotulo: 'VALOR DO ICMS SUBST.', valor: moeda(dados.valorIcmsSt || 0), size: 8.5, ...impOpts },
    { w: impW[4], rotulo: 'V. IMP. IMPORTAÇÃO', valor: moeda(0), size: 8.5, ...impOpts },
    { w: impW[5], rotulo: 'V. ICMS UF REMET.', valor: moeda(0), size: 8.5, ...impOpts },
    { w: impW[6], rotulo: 'V. FCP UF DEST.', valor: moeda(0), size: 8.5, ...impOpts },
    { w: impW[7], rotulo: 'V. TOTAL PRODUTOS', valor: moeda(dados.totalProdutos), size: 8.5, ...impOpts },
  ])
  top += impostoH
  linhaCampos(top, impostoH, [
    { w: impW[0], rotulo: 'VALOR DO FRETE', valor: moeda(dados.valorFrete || 0), size: 8.5, ...impOpts },
    { w: impW[1], rotulo: 'VALOR DO SEGURO', valor: moeda(dados.valorSeguro || 0), size: 8.5, ...impOpts },
    { w: impW[2], rotulo: 'DESCONTO', valor: moeda(dados.desconto || 0), size: 8.5, ...impOpts },
    { w: impW[3], rotulo: 'OUTRAS DESPESAS', valor: moeda(dados.outrasDespesas || 0), size: 8.5, ...impOpts },
    { w: impW[4], rotulo: 'VALOR TOTAL IPI', valor: moeda(dados.valorIpi || 0), size: 8.5, ...impOpts },
    { w: impW[5], rotulo: 'V. ICMS UF DEST.', valor: moeda(0), size: 8.5, ...impOpts },
    { w: impW[6], rotulo: 'V. TOT. TRIB.', valor: moeda(0), size: 8.5, ...impOpts },
    { w: impW[7], rotulo: 'V. TOTAL DA NOTA', valor: moeda(dados.totalNota), size: 8.5, ...impOpts },
  ])
  top += impostoH

  // ========== Transportador ==========
  faixa(top, 10, 'TRANSPORTADOR / VOLUMES TRANSPORTADOS')
  top += 10
  const ctr = { align: 'center' as const, boldValor: true as const }
  const leftT = { align: 'left' as const, boldValor: true as const }
  linhaCampos(top, ROW_H, [
    { w: W * 0.42, rotulo: 'NOME / RAZÃO SOCIAL', valor: transp.nome, size: 8.5, ...leftT },
    {
      w: W * 0.14,
      rotulo: 'FRETE',
      valor: String(dados.transporte || '').replace(/Proprio/g, 'Próprio'),
      size: 7.5,
      ...leftT,
      noTruncate: true,
    },
    { w: W * 0.08, rotulo: 'CÓDIGO ANTT', valor: '', size: 8.5, ...ctr },
    { w: W * 0.12, rotulo: 'PLACA DO VEÍCULO', valor: transp.placa, size: 8.5, ...ctr },
    { w: W * 0.05, rotulo: 'UF', valor: transp.ufPlaca, size: 8.5, ...ctr },
    { w: W * 0.19, rotulo: 'CNPJ / CPF', valor: transpDocFmt, size: 8.5, ...ctr },
  ])
  top += ROW_H
  linhaCampos(top, ROW_H, [
    {
      w: W * 0.48,
      rotulo: 'ENDEREÇO',
      valor: transp.endereco,
      size: 6.5,
      ...leftT,
      wrap: true,
    },
    { w: W * 0.24, rotulo: 'MUNICÍPIO', valor: transp.municipio, size: 8.5, ...leftT },
    { w: W * 0.06, rotulo: 'UF', valor: transp.uf, size: 8.5, ...ctr },
    { w: W * 0.22, rotulo: 'INSCRIÇÃO ESTADUAL', valor: transp.inscricaoEstadual, size: 8.5, ...ctr },
  ])
  top += ROW_H
  const v6 = W / 6
  const pesoOpts = { align: 'right' as const, boldValor: true as const }
  linhaCampos(top, ROW_H, [
    { w: v6, rotulo: 'QUANTIDADE', valor: qtdVolumes, size: 8.5, ...ctr },
    { w: v6, rotulo: 'ESPÉCIE', valor: especieTxt, size: 8.5, ...ctr },
    { w: v6, rotulo: 'MARCA', valor: '', size: 8.5, ...ctr },
    { w: v6, rotulo: 'NUMERAÇÃO', valor: '', size: 8.5, ...ctr },
    { w: v6, rotulo: 'PESO BRUTO', valor: pesoBrutoTxt, size: 8.5, ...pesoOpts },
    { w: v6, rotulo: 'PESO LÍQUIDO', valor: pesoLiquidoTxt, size: 8.5, ...pesoOpts },
  ])
  top += ROW_H

  // ========== Produtos + DADOS ADICIONAIS ancorados no rodapé ==========
  // larguras percentuais NFePHP (soma = 100%)
  const colPct = [7.5, 25.0, 6.5, 4.5, 4.5, 3.5, 8.5, 6.5, 7.5, 5.5, 5.5, 5.0, 3.5, 3.5, 3.0]
  const cols = colPct.map((p, i) =>
    i === colPct.length - 1
      ? W - colPct.slice(0, -1).reduce((s, x) => s + (W * x) / 100, 0)
      : (W * p) / 100,
  )
  const headers = [
    ['CÓDIGO', 'PRODUTO'],
    ['DESCRIÇÃO DO PRODUTO / SERVIÇO', ''],
    ['NCM/SH', ''],
    ['O/CST', ''],
    ['CFOP', ''],
    ['UN', ''],
    ['QUANT', ''],
    ['VALOR', 'UNIT'],
    ['VALOR', 'TOTAL'],
    ['VALOR', 'DESC'],
    ['B.CÁLC', 'ICMS'],
    ['VALOR', 'ICMS'],
    ['VALOR', 'IPI'],
    ['ALÍQ.', 'ICMS'],
    ['ALÍQ.', 'IPI'],
  ]
  const headH = 16
  const linhaH = 12
  const prodSize = 7.5
  const descLineH = prodSize + 1.5
  const descMaxLinhas = 4
  const prodFaixaH = 10
  const adicFaixaH = 10
  const adicHBase = 62
  const infoLineH = 9
  const infoPadTop = 14
  /** Rodapé externo fixo (PDF bottom-up). */
  const yRodape = 24
  const gapRodapeAdic = 10
  const gapProdutosAdic = 12

  const descColW = Math.max(20, (cols[1] ?? 80) - 4)
  const alturaLinhaProduto = (descricao: string): number => {
    const linhas = quebrar(descricao || ' ', font, prodSize, descColW)
    const n = Math.min(descMaxLinhas, Math.max(1, linhas.length))
    return Math.max(linhaH, 3.5 + n * descLineH)
  }

  const infoW = W * 0.66
  const fiscoW = W - infoW
  const infoLimpa = String(dados.informacoes || '').replace(/^Inf\.\s*Contribuinte:\s*/i, '')
  const infoTxt = [
    dados.homologacao ? 'NF-E EMITIDA EM AMBIENTE DE HOMOLOGAÇÃO - SEM VALOR FISCAL' : '',
    infoLimpa,
  ]
    .filter(Boolean)
    .join(' ')
  const infoLinhasAll = quebrar(infoTxt, font, 7.5, infoW - 8)
  const fiscoLinhasAll = dados.reservaFisco
    ? quebrar(dados.reservaFisco, font, 7.5, fiscoW - 8)
    : []
  const adicH = Math.min(
    140,
    Math.max(adicHBase, infoPadTop + Math.max(infoLinhasAll.length, fiscoLinhasAll.length, 1) * infoLineH + 4),
  )
  const maxInfoLinhas = Math.max(1, Math.floor((adicH - infoPadTop) / infoLineH))
  const infoLinhas = infoLinhasAll.slice(0, maxInfoLinhas)
  const fiscoLinhas = fiscoLinhasAll.slice(0, maxInfoLinhas)

  // Top-down: base das caixas de DADOS ADICIONAIS imediatamente acima do rodapé
  const yAdicBoxesBottomDoc = PAGE_H - (yRodape + gapRodapeAdic)
  const yAdicBoxesTopDoc = yAdicBoxesBottomDoc - adicH
  const yAdicTitleDoc = yAdicBoxesTopDoc - adicFaixaH
  const yProdutosFimDoc = yAdicTitleDoc - gapProdutosAdic

  const alinharCelula = (ci: number): 'left' | 'center' | 'right' => {
    if (ci === 5) return 'center'
    if (ci >= 6) return 'right'
    return 'left'
  }

  const formatarOcCst = (raw: string): string => {
    const limpo = String(raw || '').trim()
    if (limpo.includes('/')) return limpo
    const digitos = limpo.replace(/\D/g, '')
    if (digitos.length >= 3) return `${digitos[0]}/${digitos.slice(1)}`
    if (digitos.length === 2) return `0/${digitos}`
    if (digitos.length === 1) return `0/0${digitos}`
    return limpo || '0/00'
  }

  const desenharRodapeExterno = () => {
    const impresso = new Date()
    const yDoc = PAGE_H - yRodape
    texto(
      `Impresso em ${dataBrasil(impresso)} as ${horaBrasil(impresso)}  Farm Pro+`,
      M,
      yDoc - 6.5,
      6.5,
      italic,
    )
    const powered = 'Powered by Farm Pro+'
    const poweredW = italic.widthOfTextAtSize(powered, 6.5)
    texto(powered, M + W - poweredW, yDoc - 6.5, 6.5, italic)
  }

  const desenharDadosAdicionais = () => {
    texto('DADOS ADICIONAIS', M, yAdicTitleDoc + 1, 7, bold)
    caixa(M, yAdicBoxesTopDoc, infoW, adicH)
    caixa(M + infoW, yAdicBoxesTopDoc, fiscoW, adicH)
    rotulo('INFORMAÇÕES COMPLEMENTARES', M + 2, yAdicBoxesTopDoc + 1.5)
    rotulo('RESERVADO AO FISCO', M + infoW + 2, yAdicBoxesTopDoc + 1.5)
    infoLinhas.forEach((l, i) => texto(l, M + 2.5, yAdicBoxesTopDoc + 12 + i * infoLineH, 7.5))
    fiscoLinhas.forEach((l, i) => texto(l, M + infoW + 3, yAdicBoxesTopDoc + 12 + i * infoLineH, 7.5, font))
  }

  const desenharTabelaProdutos = (
    prodTop: number,
    tabelaH: number,
    itens: DanfeProduto[],
    indiceBase: number,
    alturas: number[],
  ) => {
    caixa(M, prodTop, W, tabelaH)

    page.drawLine({
      start: { x: M, y: PAGE_H - prodTop - headH },
      end: { x: M + W, y: PAGE_H - prodTop - headH },
      thickness: BORDER,
      color: BLACK,
    })

    // 14 divisórias verticais tracejadas do cabeçalho até a base do quadro
    let gx = M
    for (const c of cols.slice(0, -1)) {
      gx += c
      page.drawLine({
        start: { x: gx, y: PAGE_H - prodTop },
        end: { x: gx, y: PAGE_H - prodTop - tabelaH },
        thickness: BORDER,
        color: BLACK,
        dashArray: [2, 2],
      })
    }

    const headSize = 5
    let hx = M
    headers.forEach((h, i) => {
      const cw = cols[i] ?? 16
      const l1 = String(h[0] ?? '').replace(/^I(?=NCM\/SH)/, '')
      const l2 = String(h[1] ?? '')
      drawFittedText(l1, {
        x: hx,
        y: PAGE_H - prodTop - 6.2,
        maxWidth: cw,
        font: bold,
        fontSize: headSize,
        align: 'left',
        minSize: 4.5,
      })
      if (l2) {
        drawFittedText(l2, {
          x: hx,
          y: PAGE_H - prodTop - 12.2,
          maxWidth: cw,
          font: bold,
          fontSize: headSize,
          align: 'left',
          minSize: 4.5,
        })
      }
      hx += cw
    })

    const nCols = 15
    const bodyTop = prodTop + headH
    let yAcum = 0
    itens.forEach((p, i) => {
      const hLinha = alturas[i] ?? linhaH
      const yLinhaTopo = PAGE_H - (bodyTop + yAcum)
      const yPrimeira = yLinhaTopo - 8.2
      const codigoProduto = String(p.codigo || '').trim() || String(indiceBase + i + 1)
      const descLinhas = quebrar(p.descricao || ' ', font, prodSize, descColW).slice(0, descMaxLinhas)
      const vals: string[] = [
        codigoProduto,
        '', // descrição desenhada à parte (quebra de linha)
        String(p.ncm || '').replace(/^I(?=\d)/, ''),
        formatarOcCst(p.cst),
        p.cfop,
        p.unidade,
        decimal(p.quantidade, 4),
        decimal(p.valorUnitario, 4),
        moeda(p.valorTotal),
        moeda(0),
        moeda(p.baseIcms || 0),
        moeda(p.valorIcms || 0),
        moeda(p.valorIpi || 0),
        (p.aliquotaIcms ?? 0).toFixed(2).replace('.', ','),
        (p.aliquotaIpi ?? 0).toFixed(2).replace('.', ','),
      ]
      let cxp = M
      for (let ci = 0; ci < nCols; ci++) {
        const cw = cols[ci] ?? 16
        if (ci === 1) {
          descLinhas.forEach((linhaDesc, li) => {
            const t = limitar(linhaDesc, font, prodSize, Math.max(1, cw - 4))
            page.drawText(latin(t), {
              x: cxp + 2,
              y: yPrimeira - li * descLineH,
              size: prodSize,
              font,
              color: BLACK,
            })
          })
        } else {
          drawFittedText(vals[ci] ?? '', {
            x: cxp,
            y: yPrimeira,
            maxWidth: cw,
            font,
            fontSize: prodSize,
            align: alinharCelula(ci),
            minSize: 5.5,
          })
        }
        cxp += cw
      }
      yAcum += hLinha
      if (i < itens.length - 1) {
        page.drawLine({
          start: { x: M, y: PAGE_H - (bodyTop + yAcum) },
          end: { x: M + W, y: PAGE_H - (bodyTop + yAcum) },
          thickness: 0.4,
          color: rgb(0.75, 0.75, 0.75),
        })
      }
    })
  }

  const produtos = dados.produtos.length > 0 ? dados.produtos : []
  const alturasProdutos = produtos.map((p) => alturaLinhaProduto(p.descricao))
  let produtoIdx = 0
  let paginaProdutos = 0
  const notaVazia = produtos.length === 0

  const quantosCabem = (desde: number, area: number): number => {
    if (notaVazia) return 1
    let usado = 0
    let n = 0
    for (let i = desde; i < produtos.length; i += 1) {
      const h = alturasProdutos[i] ?? linhaH
      if (n > 0 && usado + h > area) break
      usado += h
      n += 1
      if (usado > area && n === 1) break
    }
    return Math.max(1, n)
  }

  const alturaRestante = (desde: number): number =>
    alturasProdutos.slice(desde).reduce((s, h) => s + h, 0)

  while (true) {
    if (paginaProdutos > 0) {
      page = doc.addPage([PAGE_W, PAGE_H])
      top = M
      texto(`DANFE — Continuação  Nº ${numeroTxt}  Série ${serieTxt}`, M, top, 9, bold)
      top += 14
      texto(`CHAVE DE ACESSO: ${chaveFmt}`, M, top, 7, font)
      top += 14
    }

    const restam = notaVazia ? 1 : produtos.length - produtoIdx
    const areaUltima = Math.max(0, yProdutosFimDoc - (top + prodFaixaH) - headH)
    const yFimIntermediaria = PAGE_H - (yRodape + gapRodapeAdic)
    const areaCheia = Math.max(0, yFimIntermediaria - (top + prodFaixaH) - headH)

    // Só ancora DADOS ADICIONAIS se todos os itens restantes cabem na área útil da última página
    const ehUltima = notaVazia || alturaRestante(produtoIdx) <= areaUltima + 0.5
    const fimTabelaDoc = ehUltima ? yProdutosFimDoc : yFimIntermediaria
    let take = ehUltima ? restam : Math.min(quantosCabem(produtoIdx, areaCheia), restam)
    // Nunca esvaziar a lista numa página intermediária (senão o rodapé adicional sobrepõe a tabela)
    if (!ehUltima && take >= restam) take = Math.max(1, restam - 1)

    faixa(top, prodFaixaH, 'DADOS DOS PRODUTOS / SERVIÇOS')
    const prodTop = top + prodFaixaH
    const tabelaH = Math.max(headH + linhaH + 2, fimTabelaDoc - prodTop)

    const fatia = notaVazia ? ([] as DanfeProduto[]) : produtos.slice(produtoIdx, produtoIdx + take)
    const alturasFatia = notaVazia ? [] : alturasProdutos.slice(produtoIdx, produtoIdx + take)
    desenharTabelaProdutos(prodTop, tabelaH, fatia, produtoIdx, alturasFatia)
    if (!notaVazia) produtoIdx += fatia.length

    if (ehUltima) {
      desenharDadosAdicionais()
      desenharRodapeExterno()
      break
    }

    desenharRodapeExterno()
    paginaProdutos += 1
    if (paginaProdutos > 50) {
      desenharDadosAdicionais()
      break
    }
  }

  doc.setTitle(dados.titulo || `DANFE ${numeroTxt}`)
  doc.setSubject(
    dados.protocolo && dados.homologacao === false
      ? 'NF-e autorizada'
      : dados.protocolo
        ? 'NF-e autorizada em homologacao, sem valor fiscal'
        : 'Pre-visualizacao de rascunho sem valor fiscal',
  )
  return doc.save()
}
