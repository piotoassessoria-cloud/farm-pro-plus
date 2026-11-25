import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib'
import { formatarChave, formatarNumeroNota } from '@/lib/danfe-pdf'

export type DacceDados = {
  numero: number
  serie: number
  chave: string
  emitente: string
  documentoEmitente: string
  destinatario: string
  documentoDestinatario: string
  protocoloNota: string
  sequencia: number
  protocoloEvento: string
  dataEvento: string
  correcao: string
  homologacao: boolean
}

const CONDICAO_USO = 'A Carta de Correção é disciplinada pelo parágrafo 1º-A do art. 7º do Convênio S/N, de 15 de dezembro de 1970 e pode ser utilizada para regularização de erro ocorrido na emissão de documento fiscal, desde que o erro não esteja relacionado com: I - as variáveis que determinam o valor do imposto tais como: base de cálculo, alíquota, diferença de preço, quantidade, valor da operação ou da prestação; II - a correção de dados cadastrais que implique mudança do remetente ou do destinatário; III - a data de emissão ou de saída.'

const PAGE_W = 595.28
const PAGE_H = 841.89
const M = 28
const BLACK = rgb(0, 0, 0)
const LABEL = rgb(0.28, 0.31, 0.29)
const BAND = rgb(0.93, 0.95, 0.93)

export async function gerarDaccePdf(dados: DacceDados): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  const page = doc.addPage([PAGE_W, PAGE_H])
  const font = await doc.embedFont(StandardFonts.Helvetica)
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)
  const largura = PAGE_W - M * 2
  let y = 36

  const caixa = (x: number, topo: number, w: number, h: number) => {
    page.drawRectangle({
      x,
      y: PAGE_H - topo - h,
      width: w,
      height: h,
      borderWidth: 0.6,
      borderColor: BLACK,
    })
  }

  const texto = (valor: string, x: number, topo: number, size: number, fonte: PDFFont = font, cor = BLACK) => {
    page.drawText(latin(valor), { x, y: PAGE_H - topo - size, size, font: fonte, color: cor })
  }

  const linhas = (valor: string, x: number, topo: number, size: number, max: number, fonte: PDFFont = font) => {
    const itens = quebrar(valor, fonte, size, max)
    itens.forEach((linha, index) => texto(linha, x, topo + index * (size + 3), size, fonte))
    return itens.length * (size + 3)
  }

  caixa(M, y, largura, 78)
  texto('CC-e', M + 12, y + 14, 16, bold)
  texto('CARTA DE CORREÇÃO ELETRÔNICA', M + 12, y + 36, 11, bold)
  texto(`NF-e nº ${formatarNumeroNota(dados.numero)}    Série ${String(dados.serie).padStart(3, '0')}`, M + 12, y + 54, 9, bold)
  if (dados.homologacao) texto('HOMOLOGAÇÃO - SEM VALOR FISCAL', M + 300, y + 18, 8, bold)
  y += 90

  y = bloco(page, font, bold, M, y, largura, 'Chave de acesso', formatarChave(dados.chave))
  y = bloco(page, font, bold, M, y, largura, 'Protocolo de autorização da NF-e', dados.protocoloNota || ' ')
  y += 8

  const metade = largura / 2
  const alturaPartes = 52
  caixa(M, y, metade, alturaPartes)
  caixa(M + metade, y, metade, alturaPartes)
  texto('EMITENTE', M + 8, y + 8, 6, bold, LABEL)
  texto(limitar(dados.emitente, bold, 9, metade - 16), M + 8, y + 22, 9, bold)
  texto(limitar(dados.documentoEmitente, font, 8, metade - 16), M + 8, y + 36, 8)
  texto('DESTINATÁRIO', M + metade + 8, y + 8, 6, bold, LABEL)
  texto(limitar(dados.destinatario, bold, 9, metade - 16), M + metade + 8, y + 22, 9, bold)
  texto(limitar(dados.documentoDestinatario, font, 8, metade - 16), M + metade + 8, y + 36, 8)
  y += alturaPartes + 12

  page.drawRectangle({ x: M, y: PAGE_H - y - 18, width: largura, height: 18, color: BAND })
  texto('CORREÇÃO', M + 8, y + 5, 8, bold)
  y += 26
  texto(`Sequência ${dados.sequencia} de 20`, M, y, 9, bold)
  y += 16
  texto(`Protocolo do evento: ${dados.protocoloEvento || 'não informado'}`, M, y, 9)
  y += 14
  texto(`Data de registro: ${dados.dataEvento || 'não informada'}`, M, y, 9)
  y += 18
  y += linhas(dados.correcao, M, y, 11, largura, bold)
  if (dados.sequencia > 1) {
    y += 6
    texto('Esta carta substitui as anteriores. O texto acima é a correção em vigor.', M, y, 8, font, LABEL)
    y += 12
  }
  y += 16

  page.drawRectangle({ x: M, y: PAGE_H - y - 18, width: largura, height: 18, color: BAND })
  texto('CONDIÇÃO DE USO', M + 8, y + 5, 8, bold)
  y += 26
  linhas(CONDICAO_USO, M, y, 8, largura)

  return doc.save()
}

function bloco(
  page: PDFPage,
  font: PDFFont,
  bold: PDFFont,
  x: number,
  topo: number,
  w: number,
  rotulo: string,
  valor: string,
): number {
  const h = 36
  page.drawRectangle({
    x,
    y: PAGE_H - topo - h,
    width: w,
    height: h,
    borderWidth: 0.6,
    borderColor: BLACK,
  })
  page.drawText(rotulo, { x: x + 8, y: PAGE_H - topo - 12, size: 6, font, color: LABEL })
  page.drawText(limitar(valor, bold, 9, w - 16), { x: x + 8, y: PAGE_H - topo - 26, size: 9, font: bold, color: BLACK })
  return topo + h + 6
}

function latin(value: string | null | undefined): string {
  return String(value ?? '')
    .normalize('NFC')
    .replace(/[–—]/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[’]/g, "'")
    .replace(/[^\u0020-\u00FF]/g, ' ')
}

function limitar(texto: string, font: PDFFont, size: number, largura: number): string {
  const limpo = latin(texto)
  if (font.widthOfTextAtSize(limpo, size) <= largura) return limpo
  let corte = limpo
  while (corte.length > 1 && font.widthOfTextAtSize(`${corte}...`, size) > largura) corte = corte.slice(0, -1)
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
  return linhas.length > 0 ? linhas : [' ']
}
