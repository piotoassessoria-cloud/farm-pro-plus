import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import { formatDataBr } from '@/lib/plantio'
import { rotuloTipoFolha, type ItemFolhaDto } from '@/lib/rh'
import {
  formatBRLPdf,
  formatCpfCnpjPdf,
  quebrarTextoPdf,
  textoPdf,
  valorPorExtenso,
} from '@/lib/pdf-texto'

const PAGE_W = 595
const PAGE_H = 842
const MARGIN = 40

export async function gerarReciboFolhaMotoristaPdf(opcoes: {
  nome: string
  cpf?: string
  cargo?: string
  competencia: string
  periodoLabel?: string
  pagadorNome: string
  pagadorDocumento?: string
  municipio?: string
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

  let page = doc.addPage([PAGE_W, PAGE_H])
  let y = PAGE_H - MARGIN

  const draw = (
    text: string,
    x: number,
    size = 10,
    bold = false,
    color = rgb(0.1, 0.1, 0.1),
  ) => {
    page.drawText(textoPdf(text), {
      x,
      y,
      size,
      font: bold ? fontBold : font,
      color,
    })
  }

  const ensure = (minY: number) => {
    if (y < minY) {
      page = doc.addPage([PAGE_W, PAGE_H])
      y = PAGE_H - MARGIN
    }
  }

  const box = (x: number, yy: number, w: number, h: number) => {
    page.drawRectangle({
      x,
      y: yy,
      width: w,
      height: h,
      borderColor: rgb(0.55, 0.58, 0.6),
      borderWidth: 1,
    })
  }

  const periodo = opcoes.periodoLabel || opcoes.competencia || 'período informado'
  const liquido = Math.max(0, Number(opcoes.resumo.liquido) || 0)
  const liquidoFmt = formatBRLPdf(liquido)
  const extenso = valorPorExtenso(liquido)
  const cpfRecebedor = formatCpfCnpjPdf(opcoes.cpf)
  const docPagador = formatCpfCnpjPdf(opcoes.pagadorDocumento)

  // ——— Quadro superior ———
  draw('RECIBO DE PAGAMENTO DE SALÁRIO / FRETES', MARGIN, 13, true)
  y -= 8
  box(MARGIN, y - 78, PAGE_W - MARGIN * 2, 78)
  y -= 16
  draw('PAGADOR (Produtor / Empresa)', MARGIN + 8, 8, true, rgb(0.35, 0.38, 0.4))
  y -= 13
  draw(opcoes.pagadorNome, MARGIN + 8, 10, true)
  y -= 12
  if (docPagador) {
    draw(`CPF/CNPJ: ${docPagador}`, MARGIN + 8, 9)
    y -= 12
  }
  draw('RECEBEDOR (Motorista / Colaborador)', MARGIN + 8, 8, true, rgb(0.35, 0.38, 0.4))
  y -= 13
  draw(
    `${opcoes.nome}${cpfRecebedor ? ` · CPF ${cpfRecebedor}` : ''}${
      opcoes.cargo ? ` · ${opcoes.cargo}` : ' · Motorista'
    }`,
    MARGIN + 8,
    9,
    true,
  )
  y -= 22

  // ——— Texto de quitação ———
  const quitacao = `Recebi de ${opcoes.pagadorNome} a importância líquida de ${liquidoFmt} (${extenso}), referente aos serviços prestados / folha de pagamento no período de ${periodo}, dando plena e geral quitação.`
  const linhasQ = quebrarTextoPdf(quitacao, font, 9, PAGE_W - MARGIN * 2 - 8)
  const hQuit = linhasQ.length * 12 + 16
  box(MARGIN, y - hQuit, PAGE_W - MARGIN * 2, hQuit)
  y -= 14
  for (const linha of linhasQ) {
    draw(linha, MARGIN + 6, 9)
    y -= 12
  }
  y -= 14

  // ——— Demonstrativo Proventos × Descontos ———
  ensure(180)
  draw('DEMONSTRATIVO (Proventos × Descontos)', MARGIN, 10, true)
  y -= 6
  const demoTop = y
  const demoH = 88
  box(MARGIN, demoTop - demoH, PAGE_W - MARGIN * 2, demoH)
  const midX = PAGE_W / 2
  page.drawLine({
    start: { x: midX, y: demoTop },
    end: { x: midX, y: demoTop - demoH },
    thickness: 0.6,
    color: rgb(0.7, 0.72, 0.74),
  })
  let yL = demoTop - 14
  let yR = demoTop - 14
  page.drawText(textoPdf('PROVENTOS (créditos)'), {
    x: MARGIN + 8,
    y: yL,
    size: 8,
    font: fontBold,
    color: rgb(0.15, 0.45, 0.3),
  })
  page.drawText(textoPdf('DESCONTOS (débitos)'), {
    x: midX + 8,
    y: yR,
    size: 8,
    font: fontBold,
    color: rgb(0.55, 0.2, 0.2),
  })
  yL -= 14
  yR -= 14
  const proventos = [
    { l: 'Salário Fixo', v: opcoes.resumo.totalSalario },
    {
      l: `Comissões de Frete (${opcoes.resumo.qtdFretesComissao})`,
      v: opcoes.resumo.totalComissoes,
    },
    { l: 'Diárias', v: opcoes.resumo.totalDiarias },
  ]
  for (const p of proventos) {
    page.drawText(textoPdf(p.l), {
      x: MARGIN + 8,
      y: yL,
      size: 8,
      font,
      color: rgb(0.1, 0.1, 0.1),
    })
    const vs = formatBRLPdf(p.v)
    const vw = font.widthOfTextAtSize(textoPdf(vs), 8)
    page.drawText(textoPdf(vs), {
      x: midX - 10 - vw,
      y: yL,
      size: 8,
      font,
      color: rgb(0.1, 0.1, 0.1),
    })
    yL -= 12
  }
  page.drawText(textoPdf('Adiantamentos / Vales'), {
    x: midX + 8,
    y: yR,
    size: 8,
    font,
    color: rgb(0.1, 0.1, 0.1),
  })
  {
    const vs = formatBRLPdf(opcoes.resumo.totalAdiantamentos)
    const vw = font.widthOfTextAtSize(textoPdf(vs), 8)
    page.drawText(textoPdf(vs), {
      x: PAGE_W - MARGIN - 10 - vw,
      y: yR,
      size: 8,
      font,
      color: rgb(0.1, 0.1, 0.1),
    })
  }
  y = demoTop - demoH + 18
  page.drawLine({
    start: { x: MARGIN + 4, y: y + 6 },
    end: { x: PAGE_W - MARGIN - 4, y: y + 6 },
    thickness: 0.5,
    color: rgb(0.75, 0.78, 0.8),
  })
  page.drawText(textoPdf('Valor Líquido a Receber / Pago'), {
    x: MARGIN + 8,
    y,
    size: 9,
    font: fontBold,
    color: rgb(0.1, 0.1, 0.1),
  })
  {
    const vs = liquidoFmt
    const vw = fontBold.widthOfTextAtSize(textoPdf(vs), 10)
    page.drawText(textoPdf(vs), {
      x: PAGE_W - MARGIN - 10 - vw,
      y,
      size: 10,
      font: fontBold,
      color: rgb(0.1, 0.1, 0.1),
    })
  }
  y = demoTop - demoH - 16

  // ——— Detalhamento ———
  ensure(120)
  draw('DETALHAMENTO DOS LANÇAMENTOS DO PERÍODO', MARGIN, 10, true)
  y -= 6
  page.drawRectangle({
    x: MARGIN,
    y: y - 16,
    width: PAGE_W - MARGIN * 2,
    height: 16,
    color: rgb(0.9, 0.92, 0.92),
  })
  draw('DATA', MARGIN + 4, 8, true)
  draw('ORIGEM / DESCRIÇÃO', MARGIN + 70, 8, true)
  {
    const lab = 'VALOR'
    const vw = fontBold.widthOfTextAtSize(lab, 8)
    page.drawText(lab, {
      x: PAGE_W - MARGIN - 8 - vw,
      y,
      size: 8,
      font: fontBold,
      color: rgb(0.1, 0.1, 0.1),
    })
  }
  y -= 18

  for (const item of opcoes.itens) {
    ensure(50)
    const sinal = item.natureza === 'DESCONTO' ? '-' : '+'
    const valorStr = `${sinal}${formatBRLPdf(item.valor)}`
    const desc = `${rotuloTipoFolha(item.tipo)}${item.descricao ? ` · ${item.descricao}` : ''}`
    const descLinhas = quebrarTextoPdf(desc, font, 8, PAGE_W - MARGIN * 2 - 140)
    draw(formatDataBr(item.data), MARGIN + 4, 8)
    let yy = y
    for (const dl of descLinhas) {
      page.drawText(textoPdf(dl), {
        x: MARGIN + 70,
        y: yy,
        size: 8,
        font,
        color: rgb(0.15, 0.15, 0.15),
      })
      yy -= 10
    }
    const vw = font.widthOfTextAtSize(textoPdf(valorStr), 8)
    page.drawText(textoPdf(valorStr), {
      x: PAGE_W - MARGIN - 8 - vw,
      y,
      size: 8,
      font,
      color: rgb(0.1, 0.1, 0.1),
    })
    y = Math.min(yy, y - 12) - 2
  }

  // ——— Assinatura ———
  ensure(110)
  y -= 20
  const local = opcoes.municipio || '________________'
  const hoje = new Date().toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  })
  draw(`${local}, ${hoje}.`, MARGIN, 9)
  y -= 50
  const centro = PAGE_W / 2
  page.drawLine({
    start: { x: centro - 120, y },
    end: { x: centro + 120, y },
    thickness: 0.9,
    color: rgb(0.2, 0.2, 0.2),
  })
  y -= 14
  const nomeAss = textoPdf(opcoes.nome)
  const nw = fontBold.widthOfTextAtSize(nomeAss, 9)
  page.drawText(nomeAss, {
    x: centro - nw / 2,
    y,
    size: 9,
    font: fontBold,
    color: rgb(0.1, 0.1, 0.1),
  })
  y -= 12
  const cpfLinha = cpfRecebedor ? `CPF ${cpfRecebedor}` : 'Recebedor'
  const cw = font.widthOfTextAtSize(textoPdf(cpfLinha), 8)
  page.drawText(textoPdf(cpfLinha), {
    x: centro - cw / 2,
    y,
    size: 8,
    font,
    color: rgb(0.3, 0.3, 0.3),
  })

  return Buffer.from(await doc.save())
}
