import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import { formatDataBr } from '@/lib/plantio'
import { rotuloTipoFolha, type ItemFolhaDto } from '@/lib/rh'
import {
  formatBRLPdf,
  limitarTextoPdf,
  textoPdf,
} from '@/lib/pdf-texto'

const PAGE_W = 595
const PAGE_H = 842
const MARGIN = 36
const COLS = {
  data: { x: MARGIN, w: 58 },
  motorista: { x: MARGIN + 58, w: 110 },
  origem: { x: MARGIN + 168, w: 220 },
  valor: { x: MARGIN + 388, w: 80 },
  status: { x: MARGIN + 468, w: 90 },
}

export async function gerarRelatorioFolhaMotoristaPdf(opcoes: {
  empresaNome: string
  empresaDocumento?: string
  motoristaLabel: string
  periodoLabel: string
  statusLabel: string
  emitidoEm?: Date
  itens: ItemFolhaDto[]
  resumo: {
    totalSalario: number
    totalComissoes: number
    qtdFretesComissao: number
    totalDiarias: number
    totalAdiantamentos: number
    liquido: number
  }
}) {
  const doc = await PDFDocument.create()
  const font = await doc.embedFont(StandardFonts.Helvetica)
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold)
  const emitido = opcoes.emitidoEm || new Date()
  const emitidoStr = textoPdf(
    emitido.toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }),
  )

  let page = doc.addPage([PAGE_W, PAGE_H])
  let y = PAGE_H - MARGIN

  const drawText = (
    text: string,
    x: number,
    yy: number,
    size: number,
    bold = false,
    color = rgb(0.12, 0.14, 0.16),
  ) => {
    page.drawText(textoPdf(text), {
      x,
      y: yy,
      size,
      font: bold ? fontBold : font,
      color,
    })
  }

  const novaPagina = () => {
    page = doc.addPage([PAGE_W, PAGE_H])
    y = PAGE_H - MARGIN
    desenharCabecalhoTabela()
  }

  const desenharCabecalhoDoc = () => {
    drawText('Relatório de Folha e Pagamentos', MARGIN, y - 4, 14, true)
    y -= 20
    drawText(opcoes.empresaNome, MARGIN, y, 10, true)
    if (opcoes.empresaDocumento) {
      drawText(`CPF/CNPJ: ${opcoes.empresaDocumento}`, MARGIN + 280, y, 9)
    }
    y -= 14
    drawText(`Motorista: ${opcoes.motoristaLabel}`, MARGIN, y, 9)
    drawText(`Período: ${opcoes.periodoLabel}`, MARGIN + 220, y, 9)
    y -= 12
    drawText(`Status: ${opcoes.statusLabel}`, MARGIN, y, 9)
    drawText(`Emissão: ${emitidoStr}`, MARGIN + 220, y, 9)
    y -= 18
  }

  const desenharResumo = () => {
    const blocos = [
      { t: 'Salário Fixo', v: formatBRLPdf(opcoes.resumo.totalSalario) },
      {
        t: `Comissões (${opcoes.resumo.qtdFretesComissao} fretes)`,
        v: formatBRLPdf(opcoes.resumo.totalComissoes),
      },
      { t: 'Diárias', v: formatBRLPdf(opcoes.resumo.totalDiarias) },
      { t: 'Vales / Descontos', v: formatBRLPdf(opcoes.resumo.totalAdiantamentos) },
      { t: 'Líquido', v: formatBRLPdf(opcoes.resumo.liquido) },
    ]
    const gap = 6
    const boxW = (PAGE_W - MARGIN * 2 - gap * 4) / 5
    const boxH = 42
    const top = y
    blocos.forEach((b, i) => {
      const x = MARGIN + i * (boxW + gap)
      page.drawRectangle({
        x,
        y: top - boxH,
        width: boxW,
        height: boxH,
        borderColor: rgb(0.75, 0.78, 0.8),
        borderWidth: 0.8,
        color: rgb(0.97, 0.98, 0.97),
      })
      drawText(b.t, x + 4, top - 12, 7, true, rgb(0.35, 0.4, 0.42))
      drawText(b.v, x + 4, top - 28, 9, true)
    })
    y = top - boxH - 16
  }

  const desenharCabecalhoTabela = () => {
    const h = 18
    page.drawRectangle({
      x: MARGIN,
      y: y - h,
      width: PAGE_W - MARGIN * 2,
      height: h,
      color: rgb(0.88, 0.9, 0.9),
    })
    const yy = y - 13
    drawText('DATA', COLS.data.x + 2, yy, 8, true)
    drawText('MOTORISTA', COLS.motorista.x + 2, yy, 8, true)
    drawText('ORIGEM', COLS.origem.x + 2, yy, 8, true)
    const valorLabel = 'VALOR'
    const vw = fontBold.widthOfTextAtSize(valorLabel, 8)
    drawText(valorLabel, COLS.valor.x + COLS.valor.w - vw - 2, yy, 8, true)
    drawText('STATUS', COLS.status.x + 2, yy, 8, true)
    y -= h + 4
  }

  desenharCabecalhoDoc()
  desenharResumo()
  desenharCabecalhoTabela()

  let zebra = false
  for (const item of opcoes.itens) {
    if (y < 70) {
      novaPagina()
      zebra = false
    }
    const rowH = 16
    if (zebra) {
      page.drawRectangle({
        x: MARGIN,
        y: y - rowH + 2,
        width: PAGE_W - MARGIN * 2,
        height: rowH,
        color: rgb(0.96, 0.97, 0.96),
      })
    }
    zebra = !zebra
    const yy = y - 10
    const sinal = item.natureza === 'DESCONTO' ? '-' : '+'
    const valorStr = `${sinal}${formatBRLPdf(item.valor)}`
    const status =
      item.status === 'PAGO' ? 'Pago' : item.status === 'PENDENTE' ? 'A pagar' : item.status
    const origem = limitarTextoPdf(
      `${rotuloTipoFolha(item.tipo)}${item.descricao ? ` · ${item.descricao}` : ''}`,
      font,
      8,
      COLS.origem.w - 4,
    )
    const mot = limitarTextoPdf(
      item.motoristaNome || item.funcionarioNome || '—',
      font,
      8,
      COLS.motorista.w - 4,
    )
    drawText(formatDataBr(item.data), COLS.data.x + 2, yy, 8)
    drawText(mot, COLS.motorista.x + 2, yy, 8)
    drawText(origem, COLS.origem.x + 2, yy, 8)
    const vw = font.widthOfTextAtSize(textoPdf(valorStr), 8)
    drawText(valorStr, COLS.valor.x + COLS.valor.w - vw - 2, yy, 8, true)
    drawText(status, COLS.status.x + 2, yy, 8)
    y -= rowH
  }

  if (y < 50) novaPagina()
  y -= 6
  page.drawLine({
    start: { x: MARGIN, y },
    end: { x: PAGE_W - MARGIN, y },
    thickness: 0.8,
    color: rgb(0.6, 0.65, 0.65),
  })
  y -= 14
  drawText('Total Geral (líquido)', MARGIN, y, 10, true)
  const tot = formatBRLPdf(opcoes.resumo.liquido)
  const tw = fontBold.widthOfTextAtSize(textoPdf(tot), 10)
  drawText(tot, PAGE_W - MARGIN - tw, y, 10, true)

  return Buffer.from(await doc.save())
}
