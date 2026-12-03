import { prisma } from '@/lib/db'
import { dataCalendarioOuAgora, fimDoDiaCalendario, paraInputDate } from '@/lib/plantio'
import {
  listarDespesasTransporte,
  listarMotoristas,
  listarReceitasFrete,
  listarVeiculos,
} from '@/lib/persistencia-transportes'
import { consumoEntreTanquesCheios } from '@/lib/transportes'

export type GrupoCustoTransporte =
  | 'combustivel'
  | 'manutencao'
  | 'motoristas'
  | 'pedagios'
  | 'seguros'
  | 'outros'

export const GRUPOS_CUSTO_TRANSPORTE: {
  id: GrupoCustoTransporte
  label: string
}[] = [
  { id: 'combustivel', label: 'Combustível (Diesel / Arla)' },
  { id: 'manutencao', label: 'Manutenção & Peças' },
  { id: 'motoristas', label: 'Motoristas (Salários, Comissões e Diárias)' },
  { id: 'pedagios', label: 'Pedágios & Despesas de Viagem' },
  { id: 'seguros', label: 'Seguros, AETs & Documentação' },
  { id: 'outros', label: 'Outros Custos da Frota' },
]

export type MovimentoRelatorioTransporte = {
  id: string
  data: string
  tipo: 'receita' | 'custo'
  placa: string
  motorista: string
  categoria: string
  descricao: string
  valor: number
  origem: 'frete' | 'cte' | 'despesa'
}

export type CategoriaRelatorioTransporte = {
  id: GrupoCustoTransporte
  label: string
  valor: number
  percentualCusto: number
  percentualReceita: number
}

export type VeiculoRelatorioTransporte = {
  placa: string
  kmRodado: number
  receita: number
  diesel: number
  manutencao: number
  motorista: number
  outros: number
  custoTotal: number
  resultadoLiquido: number
  custoPorKm: number | null
}

export type RelatorioTransportesDto = {
  contaId: string
  dataInicio: string
  dataFim: string
  veiculoId: string | null
  veiculoPlaca: string | null
  motoristaId: string | null
  motoristaNome: string | null
  empresaNome: string
  empresaDocumento: string
  kpis: {
    receitaTotal: number
    custoTotal: number
    resultadoLiquido: number
    margemPercentual: number | null
    kmRodado: number
    litrosAbastecidos: number
    mediaKmPorLitro: number | null
    custoDieselPorKm: number | null
    custoTotalPorKm: number | null
  }
  porCategoria: CategoriaRelatorioTransporte[]
  porVeiculo: VeiculoRelatorioTransporte[]
  movimentos: MovimentoRelatorioTransporte[]
  filtros: {
    veiculos: { id: string; placa: string; modelo: string }[]
    motoristas: { id: string; nome: string }[]
  }
}

function placaNorm(placa?: string | null) {
  return (placa || '').replace(/\s/g, '').toUpperCase()
}

function isoDia(d: Date) {
  return paraInputDate(d) || ''
}

function normCat(categoria: string) {
  const c = String(categoria || '').toUpperCase()
  return c === 'DIESEL_S10' ? 'DIESEL' : c
}

export function grupoDaCategoriaDespesa(
  categoria: string,
  detalhe?: string | null,
): GrupoCustoTransporte | 'investimento' {
  const cat = normCat(categoria)
  const det = String(detalhe || '')
  if (cat === 'INVESTIMENTO') return 'investimento'
  if (cat === 'DIESEL' || cat === 'ARLA' || /arla/i.test(det)) return 'combustivel'
  if (cat === 'MANUTENCAO' || cat === 'PNEUS' || cat === 'RODAGEM') return 'manutencao'
  if (
    cat === 'FOLHA' ||
    cat === 'COMISSOES' ||
    cat === 'ADIANTAMENTO_VALE' ||
    cat === 'DIARIA_VIAGEM' ||
    cat === 'VALE' ||
    cat === 'DIARIA'
  ) {
    return 'motoristas'
  }
  if (
    cat.includes('PEDAGIO') ||
    cat.includes('VIAGEM') ||
    /ped[aá]gio|despesa\s*de\s*viagem/i.test(det)
  ) {
    return 'pedagios'
  }
  if (cat === 'SEGUROS' || cat === 'IMPOSTOS' || /aet|crlv|cnh|document/i.test(det)) {
    return 'seguros'
  }
  return 'outros'
}

function labelGrupo(id: GrupoCustoTransporte) {
  return GRUPOS_CUSTO_TRANSPORTE.find((g) => g.id === id)?.label || id
}

export async function montarRelatorioTransportes(opcoes: {
  contaId: string
  dataInicio: string
  dataFim: string
  veiculoId?: string | null
  motoristaId?: string | null
}): Promise<RelatorioTransportesDto> {
  const contaId = opcoes.contaId || 'default'
  const dataInicio = String(opcoes.dataInicio || '').slice(0, 10)
  const dataFim = String(opcoes.dataFim || '').slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dataInicio) || !/^\d{4}-\d{2}-\d{2}$/.test(dataFim)) {
    throw new Error('Informe data inicial e final no formato aaaa-mm-dd.')
  }
  if (dataInicio > dataFim) throw new Error('A data inicial não pode ser maior que a data final.')

  const [veiculos, motoristas, conta] = await Promise.all([
    listarVeiculos(contaId),
    listarMotoristas(contaId),
    prisma.conta.findUnique({ where: { id: contaId }, select: { nome: true } }),
  ])

  const veiculoId = opcoes.veiculoId?.trim() || null
  const motoristaId = opcoes.motoristaId?.trim() || null
  const veiculoSel = veiculoId ? veiculos.find((v) => v.id === veiculoId) : null
  const motoristaSel = motoristaId ? motoristas.find((m) => m.id === motoristaId) : null
  const veiculoPlaca = veiculoSel ? placaNorm(veiculoSel.placa) : null
  const motoristaNome = motoristaSel?.nome || null

  const produtor = await prisma.produtor.findFirst({
    where: { contaId, ativo: true },
    orderBy: { nome: 'asc' },
    select: { nome: true, documento: true },
  })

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
      orderBy: { dataEmissao: 'desc' },
    }),
  ])

  const receitas = receitasRaw.filter((r) => {
    if (motoristaId && r.motoristaId && r.motoristaId !== motoristaId) return false
    if (motoristaId && !r.motoristaId && motoristaNome) {
      return String(r.motoristaNome || '')
        .toLowerCase()
        .includes(motoristaNome.toLowerCase())
    }
    if (String(r.status || '').toUpperCase() === 'CANCELADA') return false
    return true
  })

  const despesas = despesasRaw.filter((d) => {
    if (normCat(d.categoria) === 'INVESTIMENTO') return false
    return true
  })

  const movimentos: MovimentoRelatorioTransporte[] = []

  for (const r of receitas) {
    const comercial = String(r.tipoOperacao || 'COMERCIAL').toUpperCase() !== 'PROPRIO_FAZENDA'
    const valor = comercial
      ? Number(r.freteTotal) || 0
      : Number(r.custoRateioInterno) || Number(r.freteTotal) || 0
    if (!(valor > 0)) continue
    movimentos.push({
      id: `frete-${r.id}`,
      data: isoDia(r.data instanceof Date ? r.data : new Date(r.data)),
      tipo: 'receita',
      placa: placaNorm(r.veiculoPlaca),
      motorista: r.motoristaNome || '',
      categoria: comercial ? 'Frete comercial' : 'Frete interno (fazenda)',
      descricao: `${r.origem || ''} → ${r.destino || ''}${r.produto ? ` · ${r.produto}` : ''}${r.codigoViagem ? ` · ${r.codigoViagem}` : ''}`.trim(),
      valor,
      origem: 'frete',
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
    movimentos.push({
      id: `cte-${cte.id}`,
      data: isoDia(cte.dataEmissao),
      tipo: 'receita',
      placa,
      motorista: cte.motoristaNome || '',
      categoria: 'CT-e emitido',
      descricao: `CT-e ${cte.serie}/${cte.numero} · ${cte.municipioInicio || cte.ufInicio} → ${cte.municipioFim || cte.ufFim} · ${cte.tomadorNome || cte.emitenteNome || ''}`.trim(),
      valor,
      origem: 'cte',
    })
  }

  for (const d of despesas) {
    const grupo = grupoDaCategoriaDespesa(d.categoria, d.detalheDespesa)
    if (grupo === 'investimento') continue
    const valor = Number(d.valor) || 0
    if (!(valor > 0)) continue
    movimentos.push({
      id: `desp-${d.id}`,
      data: isoDia(d.data instanceof Date ? d.data : new Date(d.data)),
      tipo: 'custo',
      placa: placaNorm(d.veiculoPlaca),
      motorista: d.motoristaNome || '',
      categoria: labelGrupo(grupo),
      descricao: d.detalheDespesa || normCat(d.categoria),
      valor,
      origem: 'despesa',
    })
  }

  movimentos.sort((a, b) => {
    if (a.data !== b.data) return a.data < b.data ? 1 : -1
    return a.id.localeCompare(b.id)
  })

  const receitaTotal = movimentos.filter((m) => m.tipo === 'receita').reduce((s, m) => s + m.valor, 0)
  const custoTotal = movimentos.filter((m) => m.tipo === 'custo').reduce((s, m) => s + m.valor, 0)
  const resultadoLiquido = receitaTotal - custoTotal
  const margemPercentual = receitaTotal > 0 ? (resultadoLiquido / receitaTotal) * 100 : null

  const totaisGrupo = new Map<GrupoCustoTransporte, number>()
  for (const g of GRUPOS_CUSTO_TRANSPORTE) totaisGrupo.set(g.id, 0)
  for (const d of despesas) {
    const grupo = grupoDaCategoriaDespesa(d.categoria, d.detalheDespesa)
    if (grupo === 'investimento') continue
    totaisGrupo.set(grupo, (totaisGrupo.get(grupo) || 0) + (Number(d.valor) || 0))
  }

  const porCategoria: CategoriaRelatorioTransporte[] = GRUPOS_CUSTO_TRANSPORTE.map((g) => {
    const valor = totaisGrupo.get(g.id) || 0
    return {
      id: g.id,
      label: g.label,
      valor,
      percentualCusto: custoTotal > 0 ? (valor / custoTotal) * 100 : 0,
      percentualReceita: receitaTotal > 0 ? (valor / receitaTotal) * 100 : 0,
    }
  })

  // KPIs combustível / km (mesma lógica tanque cheio → tanque cheio do dashboard)
  const diesels = despesasRaw.filter((d) => {
    const cat = normCat(d.categoria)
    return cat === 'DIESEL' || cat === 'ARLA' || /arla/i.test(d.detalheDespesa || '')
  })
  const soDiesel = diesels.filter((d) => normCat(d.categoria) === 'DIESEL')
  const litrosAbastecidos = soDiesel.reduce((acc, d) => acc + (Number(d.qtd) || 0), 0)

  const porPlacaFills = new Map<
    string,
    { data: Date; hodometro: number; litros: number; valor: number; tanqueCheio: boolean }[]
  >()
  for (const d of soDiesel) {
    const placa = placaNorm(d.veiculoPlaca)
    const fills = porPlacaFills.get(placa) || []
    const tanqueCheio =
      'tanqueCheio' in d && typeof (d as { tanqueCheio?: boolean }).tanqueCheio === 'boolean'
        ? Boolean((d as { tanqueCheio?: boolean }).tanqueCheio)
        : true
    fills.push({
      data: d.data instanceof Date ? d.data : new Date(d.data),
      hodometro: Number(d.hodometroKm) || 0,
      litros: Number(d.qtd) || 0,
      valor: Number(d.valor) || 0,
      tanqueCheio,
    })
    porPlacaFills.set(placa, fills)
  }

  let kmRodado = 0
  let litrosConsumoKm = 0
  let valorConsumoKm = 0
  const kmPorPlaca = new Map<string, number>()
  for (const [placa, fills] of porPlacaFills) {
    const c = consumoEntreTanquesCheios(fills)
    kmRodado += c.kmPercorrido
    litrosConsumoKm += c.litrosConsumo
    valorConsumoKm += c.valorConsumo
    kmPorPlaca.set(placa, (kmPorPlaca.get(placa) || 0) + c.kmPercorrido)
  }

  // Complementa KM com fretes que tenham hodômetro, se o trecho diesel não cobrir
  for (const r of receitas) {
    const placa = placaNorm(r.veiculoPlaca)
    const ini = Number(r.kmInicial) || 0
    const fim = r.kmFinal != null ? Number(r.kmFinal) : NaN
    if (Number.isFinite(fim) && fim > ini) {
      const kmFrete = fim - ini
      if (!(kmPorPlaca.get(placa) || 0)) {
        kmPorPlaca.set(placa, kmFrete)
        kmRodado += kmFrete
      }
    }
  }

  const mediaKmPorLitro =
    litrosConsumoKm > 0 && kmRodado > 0 ? kmRodado / litrosConsumoKm : null
  const custoDieselPorKm =
    kmRodado > 0 && valorConsumoKm > 0 ? valorConsumoKm / kmRodado : null
  const custoFrotaKm = despesas
    .filter((d) => normCat(d.categoria) !== 'MILHO')
    .reduce((acc, d) => acc + (Number(d.valor) || 0), 0)
  const custoTotalPorKm = kmRodado > 0 && custoFrotaKm > 0 ? custoFrotaKm / kmRodado : null

  const placas = new Set<string>()
  for (const m of movimentos) if (m.placa) placas.add(m.placa)
  for (const p of kmPorPlaca.keys()) if (p) placas.add(p)

  const porVeiculo: VeiculoRelatorioTransporte[] = [...placas]
    .sort()
    .map((placa) => {
      const rec = movimentos
        .filter((m) => m.tipo === 'receita' && m.placa === placa)
        .reduce((s, m) => s + m.valor, 0)
      const diesel = despesas
        .filter(
          (d) =>
            placaNorm(d.veiculoPlaca) === placa &&
            grupoDaCategoriaDespesa(d.categoria, d.detalheDespesa) === 'combustivel',
        )
        .reduce((s, d) => s + (Number(d.valor) || 0), 0)
      const manutencao = despesas
        .filter(
          (d) =>
            placaNorm(d.veiculoPlaca) === placa &&
            grupoDaCategoriaDespesa(d.categoria, d.detalheDespesa) === 'manutencao',
        )
        .reduce((s, d) => s + (Number(d.valor) || 0), 0)
      const motorista = despesas
        .filter(
          (d) =>
            placaNorm(d.veiculoPlaca) === placa &&
            grupoDaCategoriaDespesa(d.categoria, d.detalheDespesa) === 'motoristas',
        )
        .reduce((s, d) => s + (Number(d.valor) || 0), 0)
      const outros = despesas
        .filter((d) => {
          if (placaNorm(d.veiculoPlaca) !== placa) return false
          const g = grupoDaCategoriaDespesa(d.categoria, d.detalheDespesa)
          return g === 'pedagios' || g === 'seguros' || g === 'outros'
        })
        .reduce((s, d) => s + (Number(d.valor) || 0), 0)
      const custo = diesel + manutencao + motorista + outros
      const km = kmPorPlaca.get(placa) || 0
      return {
        placa,
        kmRodado: km,
        receita: rec,
        diesel,
        manutencao,
        motorista,
        outros,
        custoTotal: custo,
        resultadoLiquido: rec - custo,
        custoPorKm: km > 0 && custo > 0 ? custo / km : null,
      }
    })
    .sort((a, b) => b.resultadoLiquido - a.resultadoLiquido)

  return {
    contaId,
    dataInicio,
    dataFim,
    veiculoId,
    veiculoPlaca,
    motoristaId,
    motoristaNome,
    empresaNome: produtor?.nome || conta?.nome || 'Farm Pro+',
    empresaDocumento: produtor?.documento || '',
    kpis: {
      receitaTotal,
      custoTotal,
      resultadoLiquido,
      margemPercentual,
      kmRodado,
      litrosAbastecidos,
      mediaKmPorLitro,
      custoDieselPorKm,
      custoTotalPorKm,
    },
    porCategoria,
    porVeiculo,
    movimentos,
    filtros: {
      veiculos: veiculos
        .filter((v) => v.ativo !== false)
        .map((v) => ({ id: v.id, placa: v.placa, modelo: v.modelo })),
      motoristas: motoristas
        .filter((m) => m.ativo !== false)
        .map((m) => ({ id: m.id, nome: m.nome })),
    },
  }
}
