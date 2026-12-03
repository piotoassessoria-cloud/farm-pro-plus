import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import { formatBRLPdf, limitarTextoPdf, textoPdf } from '@/lib/pdf-texto'
import type { RelatorioTransportesDto } from '@/lib/relatorio-transportes'

const PAGE_W = 595
const PAGE_H = 842
const M = 36

function formatDataBrIso(iso: string) {
  const [a, m, d] = String(iso || '').slice(0, 10).split('-')
  if (!a || !m || !d) return iso
  return `${d}/${m}/${a}`
}

function formatNum(valor: number | null | undefined, casas = 2) {
  if (valor == null || !Number.isFinite(valor)) return '-'
  return textoPdf(
    valor.toLocaleString('pt-BR', {
      minimumFractionDigits: casas,
      maximumFractionDigits: casas,
    }),
  )
}

export async function gerarRelatorioTransportesPdf(relatorio: RelatorioTransportesDto) {
  const doc = await PDFDocument.create()
  const font = await doc.embedFont(StandardFonts.Helvetica)
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)
  let page = doc.addPage([PAGE_W, PAGE_H])
  let y = PAGE_H - M

  const drawText = (
    text: string,
    x: number,
    yy: number,
    size: number,
    isBold = false,
    color = rgb(0.12, 0.14, 0.16),
  ) => {
    page.drawText(textoPdf(text), {
      x,
      y: yy,
      size,
      font: isBold ? bold : font,
      color,
    })
  }

  const novaPagina = () => {
    page = doc.addPage([PAGE_W, PAGE_H])
    y = PAGE_H - M
  }

  const garantirEspaco = (h: number) => {
    if (y - h < M + 20) novaPagina()
  }

  const periodo = `${formatDataBrIso(relatorio.dataInicio)} a ${formatDataBrIso(relatorio.dataFim)}`
  const filtros: string[] = []
  if (relatorio.veiculoPlaca) filtros.push(`Placa ${relatorio.veiculoPlaca}`)
  else filtros.push('Todos os veículos')
  if (relatorio.motoristaNome) filtros.push(`Motorista ${relatorio.motoristaNome}`)
  else filtros.push('Todos os motoristas')
  const emitido = new Date().toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })

  drawText('Relatorio de Receitas e Custos de Transportes', M, y - 2, 14, true)
  y -= 18
  drawText(relatorio.empresaNome, M, y, 10, true)
  if (relatorio.empresaDocumento) {
    drawText(`CPF/CNPJ: ${textoPdf(relatorio.empresaDocumento)}`, M + 280, y, 9)
  }
  y -= 13
  drawText(`Periodo: ${periodo}`, M, y, 9)
  drawText(`Emissao: ${textoPdf(emitido)}`, M + 280, y, 9)
  y -= 12
  drawText(`Filtros: ${filtros.join(' · ')}`, M, y, 9)
  y -= 18

  const k = relatorio.kpis
  const kpis = [
    { t: 'Receita Total', v: formatBRLPdf(k.receitaTotal) },
    { t: 'Custos Totais', v: formatBRLPdf(k.custoTotal) },
    { t: 'Resultado Liquido', v: formatBRLPdf(k.resultadoLiquido) },
    { t: 'Margem %', v: k.margemPercentual == null ? '-' : `${formatNum(k.margemPercentual, 1)}%` },
    { t: 'KM Rodado', v: formatNum(k.kmRodado, 0) },
    { t: 'Media km/L', v: k.mediaKmPorLitro == null ? '-' : formatNum(k.mediaKmPorLitro, 2) },
    { t: 'Custo Total/km', v: k.custoTotalPorKm == null ? '-' : formatBRLPdf(k.custoTotalPorKm) },
  ]
  const gap = 5
  const boxW = (PAGE_W - M * 2 - gap * (kpis.length - 1)) / kpis.length
  const boxH = 40
  garantirEspaco(boxH + 10)
  kpis.forEach((b, i) => {
    const x = M + i * (boxW + gap)
    page.drawRectangle({
      x,
      y: y - boxH,
      width: boxW,
      height: boxH,
      borderColor: rgb(0.75, 0.78, 0.8),
      borderWidth: 0.7,
      color: rgb(0.97, 0.98, 0.97),
    })
    drawText(b.t, x + 3, y - 11, 6, true, rgb(0.35, 0.4, 0.42))
    drawText(limitarTextoPdf(b.v, bold, 8, boxW - 6), x + 3, y - 26, 8, true)
  })
  y -= boxH + 16

  const secao = (titulo: string) => {
    garantirEspaco(28)
    drawText(titulo, M, y, 11, true)
    y -= 14
  }

  const cabecalhoTabela = (cols: { label: string; x: number; w: number }[]) => {
    garantirEspaco(22)
    page.drawRectangle({
      x: M,
      y: y - 14,
      width: PAGE_W - M * 2,
      height: 16,
      color: rgb(0.88, 0.9, 0.91),
    })
    for (const c of cols) {
      drawText(c.label, c.x, y - 11, 7, true)
    }
    y -= 18
  }

  // Categorias
  secao('Resumo por Categoria de Custo')
  const colsCat = [
    { label: 'Categoria', x: M + 2, w: 220 },
    { label: 'Valor (R$)', x: M + 240, w: 90 },
    { label: '% Custo', x: M + 340, w: 70 },
    { label: '% Receita', x: M + 420, w: 80 },
  ]
  cabecalhoTabela(colsCat)
  let zebra = false
  let totalCat = 0
  for (const cat of relatorio.porCategoria) {
    if (!(cat.valor > 0)) continue
    garantirEspaco(16)
    if (zebra) {
      page.drawRectangle({
        x: M,
        y: y - 11,
        width: PAGE_W - M * 2,
        height: 13,
        color: rgb(0.96, 0.97, 0.97),
      })
    }
    drawText(limitarTextoPdf(cat.label, font, 8, 230), M + 2, y - 9, 8)
    drawText(formatBRLPdf(cat.valor), M + 240, y - 9, 8)
    drawText(`${formatNum(cat.percentualCusto, 1)}%`, M + 340, y - 9, 8)
    drawText(`${formatNum(cat.percentualReceita, 1)}%`, M + 420, y - 9, 8)
    totalCat += cat.valor
    y -= 13
    zebra = !zebra
  }
  garantirEspaco(16)
  drawText('Totais', M + 2, y - 9, 8, true)
  drawText(formatBRLPdf(totalCat), M + 240, y - 9, 8, true)
  y -= 20

  // Por placa
  secao('Resumo por Placa')
  const colsPlaca = [
    { label: 'Placa', x: M + 2, w: 55 },
    { label: 'KM', x: M + 58, w: 40 },
    { label: 'Receita', x: M + 100, w: 70 },
    { label: 'Diesel', x: M + 172, w: 65 },
    { label: 'Manut.', x: M + 240, w: 65 },
    { label: 'Motorista', x: M + 308, w: 70 },
    { label: 'Outros', x: M + 380, w: 60 },
    { label: 'Resultado', x: M + 445, w: 75 },
  ]
  cabecalhoTabela(colsPlaca)
  zebra = false
  let totRec = 0
  let totRes = 0
  for (const v of relatorio.porVeiculo) {
    garantirEspaco(16)
    if (zebra) {
      page.drawRectangle({
        x: M,
        y: y - 11,
        width: PAGE_W - M * 2,
        height: 13,
        color: rgb(0.96, 0.97, 0.97),
      })
    }
    drawText(v.placa || '-', M + 2, y - 9, 7)
    drawText(formatNum(v.kmRodado, 0), M + 58, y - 9, 7)
    drawText(formatBRLPdf(v.receita), M + 100, y - 9, 7)
    drawText(formatBRLPdf(v.diesel), M + 172, y - 9, 7)
    drawText(formatBRLPdf(v.manutencao), M + 240, y - 9, 7)
    drawText(formatBRLPdf(v.motorista), M + 308, y - 9, 7)
    drawText(formatBRLPdf(v.outros), M + 380, y - 9, 7)
    drawText(formatBRLPdf(v.resultadoLiquido), M + 445, y - 9, 7, true)
    totRec += v.receita
    totRes += v.resultadoLiquido
    y -= 13
    zebra = !zebra
  }
  garantirEspaco(16)
  drawText('Totais', M + 2, y - 9, 8, true)
  drawText(formatBRLPdf(totRec), M + 100, y - 9, 8, true)
  drawText(formatBRLPdf(totRes), M + 445, y - 9, 8, true)
  y -= 20

  // Extrato
  secao('Extrato Cronologico de Movimentacoes')
  const colsMov = [
    { label: 'Data', x: M + 2, w: 55 },
    { label: 'Tipo', x: M + 58, w: 45 },
    { label: 'Placa', x: M + 105, w: 50 },
    { label: 'Motorista', x: M + 158, w: 90 },
    { label: 'Categoria / Descricao', x: M + 252, w: 200 },
    { label: 'Valor', x: M + 460, w: 70 },
  ]

  const desenharCabMov = () => cabecalhoTabela(colsMov)
  desenharCabMov()
  zebra = false
  let totReceitas = 0
  let totCustos = 0
  for (const m of relatorio.movimentos) {
    if (y < M + 40) {
      novaPagina()
      desenharCabMov()
      zebra = false
    }
    if (zebra) {
      page.drawRectangle({
        x: M,
        y: y - 11,
        width: PAGE_W - M * 2,
        height: 13,
        color: rgb(0.96, 0.97, 0.97),
      })
    }
    const desc = limitarTextoPdf(`${m.categoria} · ${m.descricao}`, font, 7, 198)
    drawText(formatDataBrIso(m.data), M + 2, y - 9, 7)
    drawText(m.tipo === 'receita' ? 'Receita' : 'Custo', M + 58, y - 9, 7)
    drawText(m.placa || '-', M + 105, y - 9, 7)
    drawText(limitarTextoPdf(m.motorista || '-', font, 7, 88), M + 158, y - 9, 7)
    drawText(desc, M + 252, y - 9, 7)
    drawText(formatBRLPdf(m.valor), M + 460, y - 9, 7)
    if (m.tipo === 'receita') totReceitas += m.valor
    else totCustos += m.valor
    y -= 13
    zebra = !zebra
  }
  garantirEspaco(20)
  drawText('Totais', M + 2, y - 9, 8, true)
  drawText(`Receitas ${formatBRLPdf(totReceitas)}`, M + 158, y - 9, 8, true)
  drawText(`Custos ${formatBRLPdf(totCustos)}`, M + 320, y - 9, 8, true)
  drawText(formatBRLPdf(totReceitas - totCustos), M + 460, y - 9, 8, true)

  doc.setTitle('Relatorio de Receitas e Custos de Transportes')
  return doc.save()
}
