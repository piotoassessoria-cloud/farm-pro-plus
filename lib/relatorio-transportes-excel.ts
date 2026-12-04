import ExcelJS from 'exceljs'
import path from 'path'
import { prisma } from '@/lib/db'
import { dataCalendarioOuAgora, fimDoDiaCalendario, partesDataCalendario } from '@/lib/plantio'
import {
  listarDespesasTransporte,
  listarMotoristas,
  listarReceitasFrete,
  listarVeiculos,
} from '@/lib/persistencia-transportes'
import { montarRelatorioTransportes } from '@/lib/relatorio-transportes'

const COR_CABECALHO = 'FF9900'
const COR_TOTAL = 'FFF2CC'
const FMT_DATA = 'dd/mm/yyyy'
const FMT_NUM = '#,##0.00'
const FMT_MOEDA = '"R$" #,##0.00'
const FMT_PCT = '0.00"%"'
const SEM_CODIGO = 'Sem código vinculado'

function placaNorm(placa?: string | null) {
  return (placa || '').replace(/\s/g, '').toUpperCase()
}

function nomeArquivo(caminho?: string | string[] | null) {
  if (!caminho) return ''
  const lista = Array.isArray(caminho)
    ? caminho
    : (() => {
        const texto = String(caminho).trim()
        if (!texto) return [] as string[]
        try {
          const parsed = JSON.parse(texto) as unknown
          if (Array.isArray(parsed)) return parsed.map((p) => String(p || '').trim()).filter(Boolean)
        } catch {
          /* legado */
        }
        return [texto]
      })()
  return lista
    .map((c) => path.basename(String(c).replace(/\\/g, '/')))
    .filter(Boolean)
    .join('; ')
}

function dataPlanilha(valor: Date | string) {
  const partes = partesDataCalendario(valor)
  if (!partes) return null
  // ExcelJS: meio-dia local evita deslocar o dia civil.
  return new Date(partes.y, partes.m - 1, partes.d, 12, 0, 0)
}

function formatDataBrIso(iso: string) {
  const [a, m, d] = String(iso || '').slice(0, 10).split('-')
  if (!a || !m || !d) return iso
  return `${d}/${m}/${a}`
}

/** Categorias padronizadas da planilha operacional. */
export function categoriaDespesaPlanilha(categoria: string, detalhe?: string | null) {
  const cat = String(categoria || '').toUpperCase().replace(/DIESEL_S10/, 'DIESEL')
  const det = String(detalhe || '')
  if (cat === 'DIESEL' || /diesel/i.test(det)) return 'DIESEL S10'
  if (cat === 'ARLA' || /arla/i.test(det)) return 'ARLA 32'
  if (cat === 'RODAGEM') return 'RODAGEM'
  if (
    cat === 'FOLHA' ||
    cat === 'COMISSOES' ||
    cat === 'ADIANTAMENTO_VALE' ||
    cat === 'DIARIA_VIAGEM' ||
    cat === 'VALE' ||
    cat === 'DIARIA'
  ) {
    return 'FOLHA'
  }
  if (cat === 'PNEUS') return 'PNEUS'
  if (cat === 'MANUTENCAO') return 'MANUTENÇÃO'
  if (cat === 'SEGUROS' || cat === 'IMPOSTOS' || /aet|crlv|cnh|document|seguro/i.test(det)) {
    return 'SEGURO / DOCS'
  }
  return 'OUTROS'
}

function qtdSeAplicavel(categoria: string, qtd: number | null | undefined) {
  const cat = String(categoria || '').toUpperCase()
  const n = Number(qtd)
  if (!Number.isFinite(n) || n <= 0) return null
  const comQtd = new Set(['DIESEL', 'DIESEL_S10', 'ARLA', 'PNEUS', 'MANUTENCAO', 'RODAGEM', 'MILHO'])
  if (comQtd.has(cat)) return n
  if (n !== 1) return n
  return null
}

function estiloCabecalho(row: ExcelJS.Row) {
  row.eachCell((cell) => {
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: `FF${COR_CABECALHO}` },
    }
    cell.font = { bold: true, color: { argb: 'FF1D201F' }, size: 11 }
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFB36B00' } },
      left: { style: 'thin', color: { argb: 'FFB36B00' } },
      bottom: { style: 'thin', color: { argb: 'FFB36B00' } },
      right: { style: 'thin', color: { argb: 'FFB36B00' } },
    }
  })
  row.height = 22
}

function bordaFina(cell: ExcelJS.Cell) {
  cell.border = {
    top: { style: 'thin', color: { argb: 'FFD0D0D0' } },
    left: { style: 'thin', color: { argb: 'FFD0D0D0' } },
    bottom: { style: 'thin', color: { argb: 'FFD0D0D0' } },
    right: { style: 'thin', color: { argb: 'FFD0D0D0' } },
  }
}

function autofit(ws: ExcelJS.Worksheet, min = 10, max = 42) {
  ws.columns.forEach((col) => {
    let width = min
    col.eachCell?.({ includeEmpty: true }, (cell) => {
      const v = cell.value
      let len = 0
      if (v == null) len = 0
      else if (typeof v === 'object' && 'formula' in v) len = 14
      else if (v instanceof Date) len = 12
      else len = String(typeof v === 'object' && 'text' in v ? (v as { text: string }).text : v).length
      width = Math.min(max, Math.max(width, len + 2))
    })
    col.width = width
  })
}

function estiloTotal(row: ExcelJS.Row) {
  row.eachCell((cell) => {
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: COR_TOTAL },
    }
    cell.font = { bold: true }
    bordaFina(cell)
  })
}

export async function gerarRelatorioTransportesExcel(opcoes: {
  contaId: string
  dataInicio: string
  dataFim: string
  veiculoId?: string | null
  motoristaId?: string | null
}): Promise<{ bytes: Uint8Array; filename: string }> {
  const contaId = opcoes.contaId || 'default'
  const dataInicio = String(opcoes.dataInicio || '').slice(0, 10)
  const dataFim = String(opcoes.dataFim || '').slice(0, 10)

  const relatorio = await montarRelatorioTransportes(opcoes)
  const [veiculos, motoristas] = await Promise.all([
    listarVeiculos(contaId),
    listarMotoristas(contaId),
  ])

  const veiculoId = opcoes.veiculoId?.trim() || null
  const motoristaId = opcoes.motoristaId?.trim() || null
  const veiculoSel = veiculoId ? veiculos.find((v) => v.id === veiculoId) : null
  const motoristaSel = motoristaId ? motoristas.find((m) => m.id === motoristaId) : null
  const veiculoPlaca = veiculoSel ? placaNorm(veiculoSel.placa) : null
  const motoristaNome = motoristaSel?.nome || null

  const filtroBase = {
    contaId,
    de: dataInicio,
    ate: dataFim,
    veiculoPlaca: veiculoPlaca || undefined,
    motoristaNome: motoristaNome || undefined,
    motoristaId: motoristaId || undefined,
  }

  const [receitasRaw, despesasRaw, ctes] = await Promise.all([
    listarReceitasFrete({
      contaId,
      de: dataInicio,
      ate: dataFim,
      veiculoPlaca: veiculoPlaca || undefined,
      motoristaNome: motoristaNome || undefined,
    }),
    listarDespesasTransporte(filtroBase),
    prisma.cteDocumento.findMany({
      where: {
        contaId,
        origem: 'EMITIDA',
        modelo: '57',
        viagemFreteId: null,
        dataEmissao: {
          gte: dataCalendarioOuAgora(dataInicio),
          lte: fimDoDiaCalendario(dataFim) || dataCalendarioOuAgora(dataFim),
        },
        ...(veiculoPlaca ? { placaVeiculo: { contains: veiculoPlaca } } : {}),
        ...(motoristaNome ? { motoristaNome: { contains: motoristaNome } } : {}),
        status: { not: 'CANCELADA' },
      },
      orderBy: { dataEmissao: 'asc' },
    }),
  ])

  const receitas = receitasRaw
    .filter((r) => {
      if (motoristaId && r.motoristaId && r.motoristaId !== motoristaId) return false
      if (motoristaId && !r.motoristaId && motoristaNome) {
        return String(r.motoristaNome || '')
          .toLowerCase()
          .includes(motoristaNome.toLowerCase())
      }
      if (String(r.status || '').toUpperCase() === 'CANCELADA') return false
      return true
    })
    .sort((a, b) => {
      const da = a.data instanceof Date ? a.data.getTime() : new Date(a.data).getTime()
      const db = b.data instanceof Date ? b.data.getTime() : new Date(b.data).getTime()
      return da - db
    })

  const despesas = [...despesasRaw].sort((a, b) => {
    const da = a.data instanceof Date ? a.data.getTime() : new Date(a.data).getTime()
    const db = b.data instanceof Date ? b.data.getTime() : new Date(b.data).getTime()
    return da - db
  })

  const wb = new ExcelJS.Workbook()
  wb.creator = 'Farm Pro+'
  wb.created = new Date()

  // ── Aba 1: Custos da Frota ──────────────────────────────────────────
  const wsCustos = wb.addWorksheet('Custos da Frota', {
    views: [{ state: 'frozen', ySplit: 1 }],
  })
  const colsCustos = [
    'DATA',
    'DETALHE DESPESA',
    'QTD',
    'VALOR',
    'HODOMETRO',
    'VEICULO',
    'MOTORISTA',
    'COMPROVANTE',
    'RECIBO/NF',
    'DESPESA',
    'FECHADO',
    'CÓD. VIAGEM',
  ]
  wsCustos.addRow(colsCustos)
  estiloCabecalho(wsCustos.getRow(1))

  for (const d of despesas) {
    const qtd = qtdSeAplicavel(d.categoria, d.qtd)
    const hodo = Number(d.hodometroKm)
    const row = wsCustos.addRow([
      dataPlanilha(d.data),
      d.detalheDespesa || '',
      qtd,
      Number(d.valor) || 0,
      Number.isFinite(hodo) && hodo > 0 ? hodo : null,
      placaNorm(d.veiculoPlaca),
      d.motoristaNome || '',
      nomeArquivo(d.comprovante) ||
        nomeArquivo(d.reciboArquivo) ||
        nomeArquivo(d.ordemServicoArquivo) ||
        '',
      d.reciboNf || '',
      categoriaDespesaPlanilha(d.categoria, d.detalheDespesa),
      d.fechado ? 'Sim' : 'Não',
      d.codigoViagem || '',
    ])
    row.getCell(1).numFmt = FMT_DATA
    row.getCell(3).numFmt = FMT_NUM
    row.getCell(4).numFmt = FMT_MOEDA
    row.getCell(5).numFmt = FMT_NUM
    row.eachCell((c) => bordaFina(c))
  }

  const lastCustoData = despesas.length > 0 ? 1 + despesas.length : 1
  const totalCustosRow = wsCustos.addRow([
    '',
    'TOTAIS',
    '',
    despesas.length > 0 ? { formula: `SUBTOTAL(109,D2:D${lastCustoData})` } : 0,
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
  ])
  totalCustosRow.getCell(4).numFmt = FMT_MOEDA
  estiloTotal(totalCustosRow)
  if (despesas.length > 0) {
    wsCustos.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: lastCustoData, column: colsCustos.length },
    }
  }
  autofit(wsCustos)

  // ── Aba 2: Receitas & Fretes ────────────────────────────────────────
  const wsRec = wb.addWorksheet('Receitas & Fretes', {
    views: [{ state: 'frozen', ySplit: 1 }],
  })
  const colsRec = [
    'DATA',
    'CÓD. VIAGEM',
    'DOCUMENTO / CT-E',
    'CLIENTE / TOMADOR',
    'ORIGEM',
    'DESTINO',
    'VEICULO',
    'MOTORISTA',
    'QTD / TON',
    'VALOR FRETE',
    'STATUS',
  ]
  wsRec.addRow(colsRec)
  estiloCabecalho(wsRec.getRow(1))

  type LinhaReceita = {
    data: Date | null
    codigo: string
    documento: string
    cliente: string
    origem: string
    destino: string
    veiculo: string
    motorista: string
    qtdTon: number | null
    valor: number
    status: string
  }

  const linhasReceita: LinhaReceita[] = []

  for (const r of receitas) {
    const comercial = String(r.tipoOperacao || 'COMERCIAL').toUpperCase() !== 'PROPRIO_FAZENDA'
    const valor = comercial
      ? Number(r.freteTotal) || 0
      : Number(r.custoRateioInterno) || Number(r.freteTotal) || 0
    if (!(valor > 0)) continue
    const kg = Number(r.qtdKg) || 0
    const doc =
      [r.nf, r.nfComplementar].filter(Boolean).join(' / ') ||
      (Array.isArray(r.cteArquivo) && r.cteArquivo[0] ? nomeArquivo(r.cteArquivo[0]) : '') ||
      ''
    linhasReceita.push({
      data: dataPlanilha(r.data),
      codigo: r.codigoViagem || SEM_CODIGO,
      documento: doc,
      cliente: r.produto ? `Carga: ${r.produto}` : '',
      origem: r.origem || '',
      destino: r.destino || '',
      veiculo: placaNorm(r.veiculoPlaca),
      motorista: r.motoristaNome || '',
      qtdTon: kg > 0 ? kg / 1000 : null,
      valor,
      status: r.fechado ? `${r.status || ''} · Fechado` : r.status || '',
    })
  }

  for (const cte of ctes) {
    const placa = placaNorm(cte.placaVeiculo)
    if (veiculoPlaca && placa && placa !== veiculoPlaca) continue
    if (
      motoristaNome &&
      cte.motoristaNome &&
      !String(cte.motoristaNome).toLowerCase().includes(motoristaNome.toLowerCase())
    ) {
      continue
    }
    const valor = Number(cte.valorReceber) || Number(cte.valorPrestacao) || 0
    if (!(valor > 0)) continue
    linhasReceita.push({
      data: dataPlanilha(cte.dataEmissao),
      codigo: SEM_CODIGO,
      documento: `CT-e ${cte.serie}/${cte.numero}`,
      cliente: cte.tomadorNome || cte.emitenteNome || '',
      origem: cte.municipioInicio || cte.ufInicio || '',
      destino: cte.municipioFim || cte.ufFim || '',
      veiculo: placa,
      motorista: cte.motoristaNome || '',
      qtdTon: null,
      valor,
      status: cte.status || '',
    })
  }

  linhasReceita.sort((a, b) => {
    const ta = a.data?.getTime() || 0
    const tb = b.data?.getTime() || 0
    return ta - tb
  })

  for (const l of linhasReceita) {
    const row = wsRec.addRow([
      l.data,
      l.codigo,
      l.documento,
      l.cliente,
      l.origem,
      l.destino,
      l.veiculo,
      l.motorista,
      l.qtdTon,
      l.valor,
      l.status,
    ])
    row.getCell(1).numFmt = FMT_DATA
    row.getCell(9).numFmt = FMT_NUM
    row.getCell(10).numFmt = FMT_MOEDA
    row.eachCell((c) => bordaFina(c))
  }

  const lastRecData = linhasReceita.length > 0 ? 1 + linhasReceita.length : 1
  const totalRecRow = wsRec.addRow([
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    'TOTAIS',
    '',
    linhasReceita.length > 0 ? { formula: `SUBTOTAL(109,J2:J${lastRecData})` } : 0,
    '',
  ])
  totalRecRow.getCell(10).numFmt = FMT_MOEDA
  estiloTotal(totalRecRow)
  if (linhasReceita.length > 0) {
    wsRec.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: lastRecData, column: colsRec.length },
    }
  }
  autofit(wsRec)

  // ── Aba 3: Fechamento por Viagem ────────────────────────────────────
  const wsFecha = wb.addWorksheet('Fechamento por Viagem', {
    views: [{ state: 'frozen', ySplit: 1 }],
  })
  const colsFecha = [
    'CÓD. VIAGEM',
    'DATA',
    'VEICULO',
    'MOTORISTA',
    'ROTA',
    'RECEITA FRETE',
    'CUSTO DIESEL',
    'OUTROS CUSTOS',
    'CUSTO TOTAL',
    'RESULTADO LÍQUIDO',
    'MARGEM %',
  ]
  wsFecha.addRow(colsFecha)
  estiloCabecalho(wsFecha.getRow(1))

  type AggViagem = {
    codigo: string
    data: Date | null
    veiculo: string
    motorista: string
    rota: string
    receita: number
    diesel: number
    outros: number
  }

  const porViagem = new Map<string, AggViagem>()

  function ensureViagem(codigo: string): AggViagem {
    const key = codigo || SEM_CODIGO
    let agg = porViagem.get(key)
    if (!agg) {
      agg = {
        codigo: key,
        data: null,
        veiculo: '',
        motorista: '',
        rota: '',
        receita: 0,
        diesel: 0,
        outros: 0,
      }
      porViagem.set(key, agg)
    }
    return agg
  }

  for (const l of linhasReceita) {
    const agg = ensureViagem(l.codigo)
    agg.receita += l.valor
    if (!agg.data && l.data) agg.data = l.data
    if (!agg.veiculo && l.veiculo) agg.veiculo = l.veiculo
    if (!agg.motorista && l.motorista) agg.motorista = l.motorista
    if (!agg.rota && (l.origem || l.destino)) {
      agg.rota = `${l.origem || ''} → ${l.destino || ''}`.trim()
    }
  }

  for (const d of despesas) {
    const catPlanilha = categoriaDespesaPlanilha(d.categoria, d.detalheDespesa)
    if (String(d.categoria || '').toUpperCase() === 'INVESTIMENTO') continue
    const codigo = d.codigoViagem?.trim() || SEM_CODIGO
    const agg = ensureViagem(codigo)
    const valor = Number(d.valor) || 0
    if (catPlanilha === 'DIESEL S10' || catPlanilha === 'ARLA 32') agg.diesel += valor
    else agg.outros += valor
    if (!agg.data) agg.data = dataPlanilha(d.data)
    if (!agg.veiculo && d.veiculoPlaca) agg.veiculo = placaNorm(d.veiculoPlaca)
    if (!agg.motorista && d.motoristaNome) agg.motorista = d.motoristaNome
  }

  const viagensOrdenadas = [...porViagem.values()].sort((a, b) => {
    if (a.codigo === SEM_CODIGO && b.codigo !== SEM_CODIGO) return 1
    if (b.codigo === SEM_CODIGO && a.codigo !== SEM_CODIGO) return -1
    const ta = a.data?.getTime() || 0
    const tb = b.data?.getTime() || 0
    if (ta !== tb) return ta - tb
    return a.codigo.localeCompare(b.codigo)
  })

  for (const v of viagensOrdenadas) {
    const custoTotal = v.diesel + v.outros
    const resultado = v.receita - custoTotal
    const margem = v.receita > 0 ? (resultado / v.receita) * 100 : null
    const row = wsFecha.addRow([
      v.codigo,
      v.data,
      v.veiculo,
      v.motorista,
      v.rota,
      v.receita,
      v.diesel,
      v.outros,
      custoTotal,
      resultado,
      margem,
    ])
    row.getCell(2).numFmt = FMT_DATA
    for (const i of [6, 7, 8, 9, 10]) row.getCell(i).numFmt = FMT_MOEDA
    row.getCell(11).numFmt = FMT_PCT
    row.eachCell((c) => bordaFina(c))
  }

  const lastFechaData = viagensOrdenadas.length > 0 ? 1 + viagensOrdenadas.length : 1
  const totalFechaRow = wsFecha.addRow([
    'TOTAIS',
    '',
    '',
    '',
    '',
    viagensOrdenadas.length > 0 ? { formula: `SUBTOTAL(109,F2:F${lastFechaData})` } : 0,
    viagensOrdenadas.length > 0 ? { formula: `SUBTOTAL(109,G2:G${lastFechaData})` } : 0,
    viagensOrdenadas.length > 0 ? { formula: `SUBTOTAL(109,H2:H${lastFechaData})` } : 0,
    viagensOrdenadas.length > 0 ? { formula: `SUBTOTAL(109,I2:I${lastFechaData})` } : 0,
    viagensOrdenadas.length > 0 ? { formula: `SUBTOTAL(109,J2:J${lastFechaData})` } : 0,
    '',
  ])
  for (const i of [6, 7, 8, 9, 10]) totalFechaRow.getCell(i).numFmt = FMT_MOEDA
  estiloTotal(totalFechaRow)
  if (viagensOrdenadas.length > 0) {
    wsFecha.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: lastFechaData, column: colsFecha.length },
    }
  }
  autofit(wsFecha)

  // ── Aba 4: Resumo & KPIs ────────────────────────────────────────────
  const wsResumo = wb.addWorksheet('Resumo & KPIs')
  const k = relatorio.kpis
  const periodoLabel = `${formatDataBrIso(dataInicio)} a ${formatDataBrIso(dataFim)}`
  const filtroPlaca = relatorio.veiculoPlaca || 'Todos os veículos'
  const filtroMot = relatorio.motoristaNome || 'Todos os motoristas'

  wsResumo.mergeCells('A1:D1')
  wsResumo.getCell('A1').value = 'Relatório de Receitas e Custos de Transportes'
  wsResumo.getCell('A1').font = { bold: true, size: 14 }

  wsResumo.getCell('A2').value = 'Empresa / Produtor'
  wsResumo.getCell('B2').value = relatorio.empresaNome
  wsResumo.getCell('C2').value = relatorio.empresaDocumento
    ? `CPF/CNPJ: ${relatorio.empresaDocumento}`
    : ''

  wsResumo.getCell('A3').value = 'Período'
  wsResumo.getCell('B3').value = periodoLabel
  wsResumo.getCell('A4').value = 'Veículo / Placa'
  wsResumo.getCell('B4').value = filtroPlaca
  wsResumo.getCell('A5').value = 'Motorista'
  wsResumo.getCell('B5').value = filtroMot
  wsResumo.getCell('A6').value = 'Emissão'
  wsResumo.getCell('B6').value = new Date().toLocaleString('pt-BR')

  for (let r = 2; r <= 6; r++) {
    wsResumo.getCell(`A${r}`).font = { bold: true, color: { argb: 'FF5B625F' } }
  }

  wsResumo.getCell('A8').value = 'Indicadores Gerais'
  wsResumo.getCell('A8').font = { bold: true, size: 12 }

  const hKpi = wsResumo.getRow(9)
  hKpi.values = [, 'Indicador', 'Valor']
  estiloCabecalho(hKpi)

  const kpisLinhas: [string, number | null, string?][] = [
    ['Receita Total', k.receitaTotal, FMT_MOEDA],
    ['Custo Total', k.custoTotal, FMT_MOEDA],
    ['Resultado Líquido', k.resultadoLiquido, FMT_MOEDA],
    ['Margem %', k.margemPercentual, FMT_PCT],
    ['KM Rodado', k.kmRodado, FMT_NUM],
    ['Litros Abastecidos', k.litrosAbastecidos, FMT_NUM],
    ['Média km/L', k.mediaKmPorLitro, FMT_NUM],
    ['Custo Diesel/km', k.custoDieselPorKm, FMT_MOEDA],
    ['Custo Total/km', k.custoTotalPorKm, FMT_MOEDA],
  ]

  let rowIdx = 10
  for (const [label, valor, fmt] of kpisLinhas) {
    const row = wsResumo.getRow(rowIdx)
    row.getCell(1).value = label
    row.getCell(2).value = valor == null ? '-' : valor
    if (fmt && valor != null) row.getCell(2).numFmt = fmt
    bordaFina(row.getCell(1))
    bordaFina(row.getCell(2))
    rowIdx++
  }

  rowIdx += 1
  wsResumo.getCell(`A${rowIdx}`).value = 'Custos por Categoria'
  wsResumo.getCell(`A${rowIdx}`).font = { bold: true, size: 12 }
  rowIdx++
  const hCat = wsResumo.getRow(rowIdx)
  hCat.values = [, 'Categoria', 'Valor (R$)', '% do Custo', '% da Receita']
  estiloCabecalho(hCat)
  rowIdx++
  for (const cat of relatorio.porCategoria) {
    const row = wsResumo.getRow(rowIdx)
    row.getCell(1).value = cat.label
    row.getCell(2).value = cat.valor
    row.getCell(2).numFmt = FMT_MOEDA
    row.getCell(3).value = cat.percentualCusto
    row.getCell(3).numFmt = FMT_PCT
    row.getCell(4).value = cat.percentualReceita
    row.getCell(4).numFmt = FMT_PCT
    for (let c = 1; c <= 4; c++) bordaFina(row.getCell(c))
    rowIdx++
  }

  rowIdx += 1
  wsResumo.getCell(`A${rowIdx}`).value = 'Resultado por Veículo (Placa)'
  wsResumo.getCell(`A${rowIdx}`).font = { bold: true, size: 12 }
  rowIdx++
  const hVeic = wsResumo.getRow(rowIdx)
  hVeic.values = [
    ,
    'Placa',
    'KM',
    'Receita',
    'Diesel',
    'Manutenção',
    'Motorista',
    'Outros',
    'Resultado',
    'R$/km',
  ]
  estiloCabecalho(hVeic)
  rowIdx++
  for (const v of relatorio.porVeiculo) {
    const row = wsResumo.getRow(rowIdx)
    row.getCell(1).value = v.placa
    row.getCell(2).value = v.kmRodado
    row.getCell(2).numFmt = FMT_NUM
    row.getCell(3).value = v.receita
    row.getCell(4).value = v.diesel
    row.getCell(5).value = v.manutencao
    row.getCell(6).value = v.motorista
    row.getCell(7).value = v.outros
    row.getCell(8).value = v.resultadoLiquido
    row.getCell(9).value = v.custoPorKm == null ? '-' : v.custoPorKm
    for (const i of [3, 4, 5, 6, 7, 8]) row.getCell(i).numFmt = FMT_MOEDA
    if (v.custoPorKm != null) row.getCell(9).numFmt = FMT_MOEDA
    for (let c = 1; c <= 9; c++) bordaFina(row.getCell(c))
    rowIdx++
  }

  autofit(wsResumo, 12, 36)

  const buffer = await wb.xlsx.writeBuffer()
  const bytes = buffer instanceof ArrayBuffer ? new Uint8Array(buffer) : new Uint8Array(buffer as Buffer)
  const filename = `relatorio-transportes-${dataInicio}_${dataFim}.xlsx`
  return { bytes, filename }
}
