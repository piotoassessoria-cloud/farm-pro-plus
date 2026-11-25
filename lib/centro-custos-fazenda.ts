import { prisma } from '@/lib/db'
import {
  CENTROS_FAZENDA_PADRAO,
  codigoCentroPorOperacao,
  garantirCentrosPadrao,
} from '@/lib/centros-custo'
import { ORIGEM_NFE_FAZENDA, ORIGEM_NFE_FAZENDA_DIRETA } from '@/lib/compras-nfe-recebida'
import { ORIGEM_FIN_OPERACAO } from '@/lib/plantio-estoque'
import { dataCalendarioLocal, fimDoDiaCalendario } from '@/lib/plantio'

const ORIGEM_AVULSO_FAZENDA = 'COMPRA_AVULSO_FAZENDA'
const ORIGENS_COMPRA_ESTOQUE = new Set([ORIGEM_NFE_FAZENDA, ORIGEM_AVULSO_FAZENDA])
void ORIGEM_NFE_FAZENDA_DIRETA // despesas diretas entram como FINANCEIRO operacional
const SACA_KG = 60

export type ExtratoLinha = {
  id: string
  fonte: 'INSUMO_APLICADO' | 'FINANCEIRO' | 'COMPRA_ESTOQUE' | 'RECEITA' | 'FRETE_INTERNO'
  descricao: string
  valor: number
  data: string
  centroCustoId: string | null
  centroNome: string
  centroCodigo: string | null
  categoria: string
  propriedadeNome: string
  safraNome: string
  operacional: boolean
}

export type QuebraCentro = {
  centroCustoId: string | null
  codigo: string | null
  nome: string
  valor: number
  percentual: number
  custoPorHa: number | null
  qtd: number
}

export type DashboardCustosFazenda = {
  receitaTotal: number
  custoTotal: number
  resultadoLiquido: number
  areaHa: number
  volumeSacas: number
  custoPorHa: number | null
  custoPorSaca: number | null
  comprasEstoque: number
  porCentro: QuebraCentro[]
  extrato: ExtratoLinha[]
}

export type FiltroCustosFazenda = {
  contaId: string
  de?: string | null
  ate?: string | null
  propriedadeId?: string | null
  safraId?: string | null
  centroCustoId?: string | null
}

export async function consolidarCustosResultadoFazenda(
  filtro: FiltroCustosFazenda,
): Promise<DashboardCustosFazenda> {
  const contaId = filtro.contaId || 'default'
  await garantirCentrosPadrao(contaId)

  const de = filtro.de ? dataCalendarioLocal(filtro.de) : null
  const ate = filtro.ate ? fimDoDiaCalendario(filtro.ate) : null
  const propFiltro = filtro.propriedadeId || null
  const safraFiltro = filtro.safraId || null
  const centroFiltro = filtro.centroCustoId || null

  const [centros, talhoes, saidas, lancamentos, notasEmitidas, colheitas, fretesInternos, despesasRateadas, safras] =
    await Promise.all([
    prisma.centroCusto.findMany({
      where: { contaId, tipo: 'FAZENDA' },
      select: { id: true, nome: true, codigo: true, ativo: true },
      orderBy: { nome: 'asc' },
    }),
    prisma.talhao.findMany({
      where: {
        safra: { contaId },
        ...(propFiltro ? { propriedadeId: propFiltro } : {}),
        ...(safraFiltro ? { safraId: safraFiltro } : {}),
      },
      select: {
        id: true,
        areaHectares: true,
        propriedadeId: true,
        safraId: true,
      },
    }),
    prisma.movimentacaoEstoque.findMany({
      where: {
        origem: 'APLICACAO_CAMPO',
        tipo: 'SAIDA',
        OR: [{ contaId }, { item: { contaId } }],
        ...(de || ate
          ? {
              createdAt: {
                ...(de ? { gte: de } : {}),
                ...(ate ? { lte: ate } : {}),
              },
            }
          : {}),
        ...(safraFiltro ? { safraId: safraFiltro } : {}),
      },
      include: {
        item: { select: { id: true, nome: true, categoria: true } },
        registroOperacao: {
          select: {
            id: true,
            dataOperacao: true,
            tipoOperacao: true,
            safraId: true,
            talhaoId: true,
            safra: { select: { id: true, nome: true } },
            talhao: {
              select: {
                id: true,
                propriedadeId: true,
                propriedade: { select: { id: true, nome: true } },
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.lancamentoFinanceiro.findMany({
      where: {
        contaId,
        status: { in: ['PENDENTE', 'PAGO'] },
        ...(de || ate
          ? {
              dataVencimento: {
                ...(de ? { gte: de } : {}),
                ...(ate ? { lte: ate } : {}),
              },
            }
          : {}),
        OR: [
          { centroCusto: { tipo: 'FAZENDA' } },
          {
            AND: [
              { centroCustoId: null },
              {
                OR: [
                  {
                    categoria: {
                      in: [
                        'CUSTO_FAZENDA',
                        'ADUBO',
                        'DEFENSIVO',
                        'SEMENTE',
                        'INSUMO',
                        'MAO_DE_OBRA',
                        'FOLHA_PAGAMENTO',
                        'VENDA_GRAOS',
                        'RECEITA_FAZENDA',
                      ],
                    },
                  },
                  {
                    origemTipo: {
                      in: [
                        ORIGEM_FIN_OPERACAO,
                        ORIGEM_NFE_FAZENDA,
                        ORIGEM_NFE_FAZENDA_DIRETA,
                        ORIGEM_AVULSO_FAZENDA,
                        'FOLHA_CLT',
                        'APONTAMENTO_RH',
                      ],
                    },
                  },
                ],
              },
            ],
          },
        ],
        ...(centroFiltro ? { centroCustoId: centroFiltro } : {}),
      },
      include: { centroCusto: { select: { id: true, nome: true, codigo: true, tipo: true } } },
      orderBy: { dataVencimento: 'desc' },
    }),
    prisma.notaFiscal.findMany({
      where: {
        contaId,
        status: 'AUTORIZADA',
        origemNota: 'EMITIDA',
      },
      select: {
        id: true,
        numeroNota: true,
        serie: true,
        dataEmissao: true,
        total: true,
        status: true,
        payload: true,
      },
    }),
    prisma.registroOperacao.findMany({
      where: {
        tipoOperacao: 'COLHEITA',
        safra: { contaId },
        ...(safraFiltro ? { safraId: safraFiltro } : {}),
        ...(propFiltro ? { talhao: { propriedadeId: propFiltro } } : {}),
        ...(de || ate
          ? {
              dataOperacao: {
                ...(de ? { gte: de } : {}),
                ...(ate ? { lte: ate } : {}),
              },
            }
          : {}),
      },
      select: { volumeKg: true, volumeSacas: true },
    }),
    prisma.viagemFrete.findMany({
      where: {
        contaId,
        tipoOperacao: 'PROPRIO_FAZENDA',
        status: { not: 'CANCELADA' },
        ...(de || ate
          ? {
              data: {
                ...(de ? { gte: de } : {}),
                ...(ate ? { lte: ate } : {}),
              },
            }
          : {}),
        ...(safraFiltro ? { safraId: safraFiltro } : {}),
        ...(centroFiltro ? { centroCustoFazendaId: centroFiltro } : {}),
      },
      select: {
        id: true,
        data: true,
        veiculoPlaca: true,
        codigoViagem: true,
        produto: true,
        freteTotal: true,
        custoRateioInterno: true,
        centroCustoFazendaId: true,
        safraId: true,
      },
      orderBy: { data: 'desc' },
    }),
    prisma.despesaTransporte.findMany({
      where: {
        contaId,
        ratearParaFazenda: true,
        ...(de || ate
          ? {
              data: {
                ...(de ? { gte: de } : {}),
                ...(ate ? { lte: ate } : {}),
              },
            }
          : {}),
        ...(safraFiltro ? { safraId: safraFiltro } : {}),
        ...(centroFiltro ? { centroCustoFazendaId: centroFiltro } : {}),
      },
      select: {
        id: true,
        data: true,
        detalheDespesa: true,
        valor: true,
        veiculoPlaca: true,
        categoria: true,
        centroCustoFazendaId: true,
        safraId: true,
      },
      orderBy: { data: 'desc' },
    }),
    prisma.safra.findMany({
      where: { contaId },
      select: { id: true, nome: true },
    }),
  ])

  const mapaCentro = new Map(centros.map((c) => [c.id, c]))
  const mapaCodigo = new Map(centros.map((c) => [c.codigo, c]))
  const mapaSafra = new Map(safras.map((s) => [s.id, s.nome]))

  const areaHa = talhoes.reduce((s, t) => s + (t.areaHectares || 0), 0)
  const volumeSacas = colheitas.reduce((s, c) => {
    if (c.volumeSacas != null && c.volumeSacas > 0) return s + c.volumeSacas
    if (c.volumeKg != null && c.volumeKg > 0) return s + c.volumeKg / SACA_KG
    return s
  }, 0)

  const extrato: ExtratoLinha[] = []

  for (const mov of saidas) {
    const op = mov.registroOperacao
    const propId = op?.talhao?.propriedadeId || null
    const safraId = mov.safraId || op?.safraId || null
    if (propFiltro && propId !== propFiltro) continue
    if (safraFiltro && safraId !== safraFiltro) continue

    const codigo = codigoCentroPorOperacao(op?.tipoOperacao)
    const centro = mapaCodigo.get(codigo) || null
    if (centroFiltro && centro?.id !== centroFiltro) continue

    const valor = (mov.quantidade || 0) * (mov.valorUnitario || 0)
    if (valor <= 0) continue

    extrato.push({
      id: `mov-${mov.id}`,
      fonte: 'INSUMO_APLICADO',
      descricao: `${op?.tipoOperacao || 'Aplicação'} — ${mov.item.nome}`,
      valor,
      data: (op?.dataOperacao || mov.createdAt).toISOString(),
      centroCustoId: centro?.id || null,
      centroNome: centro?.nome || 'Sem centro',
      centroCodigo: centro?.codigo || codigo,
      categoria: mov.item.categoria || 'INSUMO',
      propriedadeNome: op?.talhao?.propriedade?.nome || 'Sem propriedade',
      safraNome: op?.safra?.nome || 'Sem safra',
      operacional: true,
    })
  }

  let receitaTotal = 0
  let comprasEstoque = 0
  const idsReceitaNota = new Set<string>()

  // NF-e de saída de produção autorizadas → Receitas da Fazenda
  for (const nota of notasEmitidas) {
    let tipo = ''
    let finalidade = ''
    try {
      const p = JSON.parse(nota.payload || '{}') as {
        tipo?: string
        tipoDocumento?: string
        finalidade?: string
      }
      tipo = String(p.tipo || p.tipoDocumento || '').toLowerCase()
      finalidade = String(p.finalidade || '').toLowerCase()
    } catch {
      tipo = ''
    }
    if (tipo !== 'saida' && tipo !== 'saída') continue
    if (finalidade === 'devolucao' || finalidade === 'devolução') continue
    const dataNota = dataCalendarioLocal(nota.dataEmissao.slice(0, 10)) || new Date(nota.dataEmissao)
    if (de && dataNota < de) continue
    if (ate && dataNota > ate) continue
    if (centroFiltro) continue // receitas não têm centro
    receitaTotal += nota.total || 0
    idsReceitaNota.add(nota.id)
    extrato.push({
      id: `nfe-${nota.id}`,
      fonte: 'RECEITA',
      descricao: `NF-e ${nota.numeroNota}/${nota.serie} — Venda produção`,
      valor: nota.total || 0,
      data: dataNota.toISOString(),
      centroCustoId: null,
      centroNome: 'Receitas',
      centroCodigo: null,
      categoria: 'VENDA_GRAOS',
      propriedadeNome: '—',
      safraNome: '—',
      operacional: false,
    })
  }

  for (const lan of lancamentos) {
    const origem = String(lan.origemTipo || '')
    // Espelho financeiro da aplicação — já contado nas saídas de estoque
    if (origem === ORIGEM_FIN_OPERACAO && lan.tipo === 'PAGAR') continue

    if (lan.tipo === 'RECEBER') {
      const cat = String(lan.categoria || '').toUpperCase()
      // Evita dupla contagem se já houver espelho da mesma NF-e
      if (lan.origemId && idsReceitaNota.has(lan.origemId)) continue
      if (
        cat &&
        !['VENDA_GRAOS', 'RECEITA_FAZENDA', 'OUTROS', 'FRETE'].includes(cat) &&
        lan.centroCusto?.tipo &&
        lan.centroCusto.tipo !== 'FAZENDA'
      ) {
        continue
      }
      receitaTotal += lan.valor
      extrato.push({
        id: `rec-${lan.id}`,
        fonte: 'RECEITA',
        descricao: lan.descricao,
        valor: lan.valor,
        data: lan.dataVencimento.toISOString(),
        centroCustoId: lan.centroCustoId,
        centroNome: lan.centroCusto?.nome || 'Receitas',
        centroCodigo: lan.centroCusto?.codigo || null,
        categoria: lan.categoria,
        propriedadeNome: '—',
        safraNome: '—',
        operacional: false,
      })
      continue
    }

    if (lan.tipo !== 'PAGAR') continue

    // Com filtro de propriedade/safra: despesas sem vínculo a talhão só entram no consolidado global
    // (rateio frota→fazenda com safra entra via DespesaTransporte abaixo)
    if (propFiltro || safraFiltro) continue

    const ehCompra = ORIGENS_COMPRA_ESTOQUE.has(origem)
    const centro =
      (lan.centroCustoId && mapaCentro.get(lan.centroCustoId)) ||
      (lan.centroCusto?.codigo ? mapaCodigo.get(lan.centroCusto.codigo) : null) ||
      null

    if (ehCompra) {
      comprasEstoque += lan.valor
      extrato.push({
        id: `est-${lan.id}`,
        fonte: 'COMPRA_ESTOQUE',
        descricao: lan.descricao,
        valor: lan.valor,
        data: lan.dataVencimento.toISOString(),
        centroCustoId: centro?.id || lan.centroCustoId,
        centroNome: centro?.nome || lan.centroCusto?.nome || 'Compra / Estoque',
        centroCodigo: centro?.codigo || lan.centroCusto?.codigo || null,
        categoria: lan.categoria,
        propriedadeNome: '—',
        safraNome: '—',
        operacional: false,
      })
      continue
    }

    extrato.push({
      id: `fin-${lan.id}`,
      fonte: 'FINANCEIRO',
      descricao: lan.descricao,
      valor: lan.valor,
      data: lan.dataVencimento.toISOString(),
      centroCustoId: centro?.id || lan.centroCustoId,
      centroNome: centro?.nome || lan.centroCusto?.nome || 'Sem centro',
      centroCodigo: centro?.codigo || lan.centroCusto?.codigo || null,
      categoria: lan.categoria,
      propriedadeNome: '—',
      safraNome: '—',
      operacional: true,
    })
  }

  // Fretes próprios (Frota → Fazenda): rateio gerencial, sem saída bancária extra
  if (!propFiltro) {
    for (const frete of fretesInternos) {
      const valor = Number(frete.custoRateioInterno) || frete.freteTotal || 0
      if (valor <= 0) continue
      const centro =
        (frete.centroCustoFazendaId && mapaCentro.get(frete.centroCustoFazendaId)) || null
      if (centroFiltro && centro?.id !== centroFiltro) continue
      extrato.push({
        id: `frete-int-${frete.id}`,
        fonte: 'FRETE_INTERNO',
        descricao: `Frete Interno · ${frete.veiculoPlaca}${frete.produto ? ` — ${frete.produto}` : ''}`,
        valor,
        data: frete.data.toISOString(),
        centroCustoId: centro?.id || frete.centroCustoFazendaId,
        centroNome: centro?.nome || 'Sem centro',
        centroCodigo: centro?.codigo || null,
        categoria: 'FRETE_INTERNO',
        propriedadeNome: '—',
        safraNome: (frete.safraId && mapaSafra.get(frete.safraId)) || 'Sem safra',
        operacional: true,
      })
    }

    // Com filtro de safra o financeiro é ignorado — traz rateios pelo safraId da despesa
    if (safraFiltro) {
      for (const desp of despesasRateadas) {
        if ((desp.valor || 0) <= 0) continue
        const centro =
          (desp.centroCustoFazendaId && mapaCentro.get(desp.centroCustoFazendaId)) || null
        if (centroFiltro && centro?.id !== centroFiltro) continue
        extrato.push({
          id: `frota-rateio-${desp.id}`,
          fonte: 'FINANCEIRO',
          descricao: `Frota rateada · ${desp.veiculoPlaca} — ${desp.detalheDespesa}`,
          valor: desp.valor,
          data: desp.data.toISOString(),
          centroCustoId: centro?.id || desp.centroCustoFazendaId,
          centroNome: centro?.nome || 'Sem centro',
          centroCodigo: centro?.codigo || null,
          categoria: desp.categoria || 'CUSTO_FROTA',
          propriedadeNome: '—',
          safraNome: (desp.safraId && mapaSafra.get(desp.safraId)) || 'Sem safra',
          operacional: true,
        })
      }
    }
  }

  const operacionais = extrato.filter((l) => l.operacional)
  const custoTotal = operacionais.reduce((s, l) => s + l.valor, 0)
  const resultadoLiquido = receitaTotal - custoTotal

  const porCentroMap = new Map<string, QuebraCentro>()
  // Garante todos os padrões na quebra (mesmo zerados)
  for (const padrao of CENTROS_FAZENDA_PADRAO) {
    const c = mapaCodigo.get(padrao.codigo)
    porCentroMap.set(padrao.codigo, {
      centroCustoId: c?.id || null,
      codigo: padrao.codigo,
      nome: c?.nome || padrao.nome,
      valor: 0,
      percentual: 0,
      custoPorHa: null,
      qtd: 0,
    })
  }

  for (const l of operacionais) {
    const key = l.centroCodigo || l.centroCustoId || 'SEM'
    const atual = porCentroMap.get(key) || {
      centroCustoId: l.centroCustoId,
      codigo: l.centroCodigo,
      nome: l.centroNome,
      valor: 0,
      percentual: 0,
      custoPorHa: null,
      qtd: 0,
    }
    atual.valor += l.valor
    atual.qtd += 1
    porCentroMap.set(key, atual)
  }

  const porCentro = [...porCentroMap.values()]
    .map((c) => ({
      ...c,
      percentual: custoTotal > 0 ? (c.valor / custoTotal) * 100 : 0,
      custoPorHa: areaHa > 0 ? c.valor / areaHa : null,
    }))
    .sort((a, b) => b.valor - a.valor)

  extrato.sort((a, b) => new Date(b.data).getTime() - new Date(a.data).getTime())

  return {
    receitaTotal,
    custoTotal,
    resultadoLiquido,
    areaHa,
    volumeSacas,
    custoPorHa: areaHa > 0 ? custoTotal / areaHa : null,
    custoPorSaca: volumeSacas > 0 ? custoTotal / volumeSacas : null,
    comprasEstoque,
    porCentro,
    extrato: extrato.slice(0, 200),
  }
}

/** @deprecated use consolidarCustosResultadoFazenda */
export async function consolidarCentroCustosFazenda(filtro: FiltroCustosFazenda) {
  return consolidarCustosResultadoFazenda(filtro)
}
