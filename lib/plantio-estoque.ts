import { prisma } from '@/lib/db'
import { idCentroPorOperacao } from '@/lib/centros-custo'
import { ORIGEM, deletePorOrigem, upsertPorOrigem } from '@/lib/lancamentos-sync'
import { dataCalendarioOuAgora } from '@/lib/plantio'

const SACA_KG = 60
export const ORIGEM_FIN_OPERACAO = ORIGEM.REGISTRO_OPERACAO

function idNovo() {
  return crypto.randomUUID()
}

export type InsumoOperacaoInput = {
  itemEstoqueId: string
  /** total = quantidade total; dose_ha = dose por hectare × área do talhão */
  modo: 'total' | 'dose_ha'
  quantidade?: number
  dosePorHectare?: number
}

export type InsumoResolvido = {
  itemEstoqueId: string
  nome: string
  unidadeMedida: string
  quantidade: number
  dosePorHectare: number
  custoMedio: number
  custoTotal: number
  saldoAntes: number
  saldoDepois: number
}

export class SaldoInsuficienteError extends Error {
  readonly code = 'SALDO_INSUFICIENTE'
  readonly faltas: Array<{
    itemEstoqueId: string
    nome: string
    disponivel: number
    solicitado: number
    unidadeMedida: string
  }>

  constructor(
    faltas: Array<{
      itemEstoqueId: string
      nome: string
      disponivel: number
      solicitado: number
      unidadeMedida: string
    }>,
  ) {
    const resumo = faltas
      .map((f) => `${f.nome}: pediu ${f.solicitado} ${f.unidadeMedida}, há ${f.disponivel}`)
      .join('; ')
    super(`Saldo insuficiente. ${resumo}`)
    this.faltas = faltas
  }
}

export function kgESacas(quantidade: number, unidade: string): { volumeKg: number; volumeSacas: number } {
  const u = unidade.trim().toUpperCase()
  if (u === 'SC' || u === 'SCS' || u === 'SACA' || u === 'SACAS') {
    return { volumeKg: quantidade * SACA_KG, volumeSacas: quantidade }
  }
  if (u === 'TON' || u === 'T') {
    const kg = quantidade * 1000
    return { volumeKg: kg, volumeSacas: kg / SACA_KG }
  }
  // KG (default) e demais → tratar como kg
  return { volumeKg: quantidade, volumeSacas: quantidade / SACA_KG }
}

function categoriaFinanceira(tipoOperacao: string) {
  if (tipoOperacao === 'ADUBACAO') return 'ADUBO'
  if (tipoOperacao === 'PLANTIO') return 'SEMENTE'
  if (tipoOperacao === 'PULVERIZACAO') return 'DEFENSIVO'
  return 'INSUMO'
}

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0]

async function resolverInsumos(
  tx: Tx,
  insumos: InsumoOperacaoInput[],
  areaHa: number,
  contaId: string,
  permitirSaldoNegativo: boolean,
): Promise<InsumoResolvido[]> {
  if (!insumos.length) throw new Error('Informe ao menos um insumo do estoque.')

  const resolvidos: InsumoResolvido[] = []
  const faltas: SaldoInsuficienteError['faltas'] = []
  /** Saldo corrido por item — evita sub-baixa se o mesmo produto entrar 2x na lista. */
  const saldoCorrente = new Map<string, number>()

  for (const linha of insumos) {
    const item = await tx.itemEstoque.findFirst({
      where: { id: linha.itemEstoqueId, contaId },
    })
    if (!item) throw new Error(`Insumo não encontrado no estoque da fazenda ativa.`)

    let quantidade = 0
    let dosePorHectare = 0
    if (linha.modo === 'dose_ha') {
      dosePorHectare = Number(linha.dosePorHectare)
      if (!Number.isFinite(dosePorHectare) || dosePorHectare <= 0) {
        throw new Error(`Dose/ha inválida para ${item.nome}.`)
      }
      if (!(areaHa > 0)) throw new Error('Talhão sem área para calcular dose/ha.')
      quantidade = dosePorHectare * areaHa
    } else {
      quantidade = Number(linha.quantidade)
      if (!Number.isFinite(quantidade) || quantidade <= 0) {
        throw new Error(`Quantidade inválida para ${item.nome}.`)
      }
      dosePorHectare = areaHa > 0 ? quantidade / areaHa : 0
    }

    const saldoAntes = saldoCorrente.has(item.id)
      ? (saldoCorrente.get(item.id) as number)
      : item.quantidade
    const saldoDepois = saldoAntes - quantidade
    saldoCorrente.set(item.id, saldoDepois)

    if (saldoDepois < -1e-9 && !permitirSaldoNegativo) {
      faltas.push({
        itemEstoqueId: item.id,
        nome: item.nome,
        disponivel: saldoAntes,
        solicitado: quantidade,
        unidadeMedida: item.unidadeMedida,
      })
    }

    resolvidos.push({
      itemEstoqueId: item.id,
      nome: item.nome,
      unidadeMedida: item.unidadeMedida,
      quantidade,
      dosePorHectare,
      custoMedio: item.custoMedio,
      custoTotal: quantidade * item.custoMedio,
      saldoAntes,
      saldoDepois,
    })
  }

  if (faltas.length) throw new SaldoInsuficienteError(faltas)
  return resolvidos
}

async function estornarMovimentacoesDaOperacao(tx: Tx, operacaoId: string) {
  const movs = await tx.movimentacaoEstoque.findMany({ where: { registroOperacaoId: operacaoId } })
  for (const mov of movs) {
    const item = await tx.itemEstoque.findUnique({ where: { id: mov.itemId } })
    if (!item) continue
    if (mov.tipo === 'SAIDA') {
      await tx.itemEstoque.update({
        where: { id: item.id },
        data: { quantidade: item.quantidade + mov.quantidade },
      })
    } else if (mov.tipo === 'ENTRADA') {
      const novoSaldo = Math.max(0, item.quantidade - mov.quantidade)
      await tx.itemEstoque.update({
        where: { id: item.id },
        data: { quantidade: novoSaldo },
      })
    }
  }
  await tx.movimentacaoEstoque.deleteMany({ where: { registroOperacaoId: operacaoId } })
  const op = await tx.registroOperacao.findUnique({
    where: { id: operacaoId },
    select: { safra: { select: { contaId: true } } },
  })
  const contaId = op?.safra?.contaId
  if (!contaId) {
    throw new Error('Não foi possível resolver a conta da operação para estornar o financeiro.')
  }
  await deletePorOrigem({ contaId, origemTipo: ORIGEM_FIN_OPERACAO, origemId: operacaoId }, tx)
}

async function aplicarSaidasInsumos(
  tx: Tx,
  operacaoId: string,
  contaId: string,
  safraId: string,
  talhaoId: string,
  tipoOperacao: string,
  dataOperacao: Date,
  resolvidos: InsumoResolvido[],
  centroCustoIdPre?: string | null,
) {
  let custoTotal = 0
  const movimentacoes = []
  // Preferir centro já resolvido fora da tx (SQLite: evita prisma global + write lock).
  const centroCustoId =
    centroCustoIdPre !== undefined
      ? centroCustoIdPre
      : await idCentroPorOperacao(contaId, tipoOperacao)

  for (const r of resolvidos) {
    const mov = await tx.movimentacaoEstoque.create({
      data: {
        id: idNovo(),
        itemId: r.itemEstoqueId,
        tipo: 'SAIDA',
        quantidade: r.quantidade,
        valorUnitario: r.custoMedio,
        origem: 'APLICACAO_CAMPO',
        registroOperacaoId: operacaoId,
        contaId,
        safraId,
        talhaoId,
      },
    })
    movimentacoes.push(mov)
    await tx.itemEstoque.update({
      where: { id: r.itemEstoqueId },
      data: { quantidade: r.saldoDepois },
    })
    custoTotal += r.custoTotal
  }

  let lancamentoId: string | null = null
  if (custoTotal > 0) {
    const nomes = resolvidos.map((r) => r.nome).join(', ')
    const lancamento = await upsertPorOrigem(
      {
        contaId,
        origemTipo: ORIGEM_FIN_OPERACAO,
        origemId: operacaoId,
        descricao: `${tipoOperacao} — ${nomes}`,
        tipo: 'PAGAR',
        categoria: categoriaFinanceira(tipoOperacao),
        valor: custoTotal,
        dataVencimento: dataOperacao,
        status: 'PENDENTE',
        dataPagamento: null,
        centroCustoId,
      },
      tx,
    )
    lancamentoId = lancamento.id
  }

  return { movimentacoes, custoTotal, lancamentoId }
}

export async function registrarOperacaoComBaixa(dado: {
  contaId: string
  safraId: string
  talhaoId: string
  tipoOperacao: string
  dataOperacao: string | Date
  observacao?: string | null
  insumos?: InsumoOperacaoInput[]
  /** legado: um único item */
  itemEstoqueId?: string
  quantidadeAplicada?: number
  permitirSaldoNegativo?: boolean
}) {
  const insumos: InsumoOperacaoInput[] =
    Array.isArray(dado.insumos) && dado.insumos.length > 0
      ? dado.insumos
      : dado.itemEstoqueId
        ? [
            {
              itemEstoqueId: dado.itemEstoqueId,
              modo: 'total',
              quantidade: Number(dado.quantidadeAplicada),
            },
          ]
        : []

  const centroCustoId = await idCentroPorOperacao(dado.contaId, dado.tipoOperacao)

  return prisma.$transaction(
    async (tx) => {
      const safra = await tx.safra.findFirst({
        where: { id: dado.safraId, contaId: dado.contaId },
      })
      if (!safra) throw new Error('Safra não encontrada nesta conta.')

      const talhao = await tx.talhao.findUnique({ where: { id: dado.talhaoId } })
      if (!talhao) throw new Error('Talhão não encontrado.')
      if (talhao.safraId !== dado.safraId) throw new Error('O talhão não pertence à safra selecionada.')

      const resolvidos = await resolverInsumos(
        tx,
        insumos,
        talhao.areaHectares,
        dado.contaId,
        Boolean(dado.permitirSaldoNegativo),
      )

      const operacaoId = idNovo()
      const dataOp = dataCalendarioOuAgora(dado.dataOperacao)
      const operacao = await tx.registroOperacao.create({
        data: {
          id: operacaoId,
          safraId: dado.safraId,
          talhaoId: dado.talhaoId,
          tipoOperacao: dado.tipoOperacao,
          dataOperacao: dataOp,
          observacao: dado.observacao || null,
        },
      })

      const aplicado = await aplicarSaidasInsumos(
        tx,
        operacao.id,
        dado.contaId,
        dado.safraId,
        dado.talhaoId,
        dado.tipoOperacao,
        dataOp,
        resolvidos,
        centroCustoId,
      )

      const primeiro = resolvidos[0]
      return {
        operacao,
        movimentacoes: aplicado.movimentacoes,
        movimentacao: aplicado.movimentacoes[0] || null,
        insumos: resolvidos,
        saldoRestante: primeiro?.saldoDepois ?? 0,
        dosePorHectare: primeiro?.dosePorHectare ?? 0,
        custoOperacao: aplicado.custoTotal,
        lancamentoId: aplicado.lancamentoId,
        saldoBaixo: resolvidos.some((r) => r.saldoDepois <= Math.max(r.saldoAntes * 0.1, r.quantidade)),
        saldoNegativo: resolvidos.some((r) => r.saldoDepois < -1e-9),
      }
    },
    { timeout: 20000 },
  )
}

export async function atualizarOperacaoComBaixa(dado: {
  id: string
  contaId: string
  safraId: string
  talhaoId: string
  tipoOperacao: string
  dataOperacao: string | Date
  observacao?: string | null
  insumos: InsumoOperacaoInput[]
  permitirSaldoNegativo?: boolean
}) {
  const centroCustoId = await idCentroPorOperacao(dado.contaId, dado.tipoOperacao)

  return prisma.$transaction(
    async (tx) => {
      const existente = await tx.registroOperacao.findFirst({
        where: { id: dado.id, safra: { contaId: dado.contaId } },
      })
      if (!existente) throw new Error('Operação não encontrada.')
      if (existente.tipoOperacao === 'COLHEITA') {
        throw new Error('Edite colheitas pela tela de Colheita.')
      }

      await estornarMovimentacoesDaOperacao(tx, dado.id)

      const safra = await tx.safra.findFirst({
        where: { id: dado.safraId, contaId: dado.contaId },
      })
      if (!safra) throw new Error('Safra não encontrada nesta conta.')

      const talhao = await tx.talhao.findUnique({ where: { id: dado.talhaoId } })
      if (!talhao) throw new Error('Talhão não encontrado.')
      if (talhao.safraId !== dado.safraId) throw new Error('O talhão não pertence à safra selecionada.')

      const resolvidos = await resolverInsumos(
        tx,
        dado.insumos,
        talhao.areaHectares,
        dado.contaId,
        Boolean(dado.permitirSaldoNegativo),
      )

      const dataOp = dataCalendarioOuAgora(dado.dataOperacao)
      const operacao = await tx.registroOperacao.update({
        where: { id: dado.id },
        data: {
          safraId: dado.safraId,
          talhaoId: dado.talhaoId,
          tipoOperacao: dado.tipoOperacao,
          dataOperacao: dataOp,
          observacao: dado.observacao || null,
        },
      })

      const aplicado = await aplicarSaidasInsumos(
        tx,
        operacao.id,
        dado.contaId,
        dado.safraId,
        dado.talhaoId,
        dado.tipoOperacao,
        dataOp,
        resolvidos,
        centroCustoId,
      )

      return {
        operacao,
        movimentacoes: aplicado.movimentacoes,
        insumos: resolvidos,
        custoOperacao: aplicado.custoTotal,
        lancamentoId: aplicado.lancamentoId,
        saldoNegativo: resolvidos.some((r) => r.saldoDepois < -1e-9),
      }
    },
    { timeout: 20000 },
  )
}

export async function registrarColheita(dado: {
  contaId: string
  safraId: string
  talhaoId: string
  dataOperacao: string | Date
  observacao?: string | null
  quantidadeColhida: number
  unidadeMedida?: string
  valorUnitario?: number
  itemEstoqueId?: string | null
  /** Se false, só registra a operação sem entrada no estoque */
  entradaEstoque?: boolean
}) {
  const quantidade = Number(dado.quantidadeColhida)
  if (!Number.isFinite(quantidade) || quantidade <= 0) {
    throw new Error('Informe a quantidade colhida.')
  }
  const unidade = dado.unidadeMedida || 'KG'
  const { volumeKg, volumeSacas } = kgESacas(quantidade, unidade)
  const entradaEstoque = dado.entradaEstoque !== false

  return prisma.$transaction(async (tx) => {
    const safra = await tx.safra.findFirst({
      where: { id: dado.safraId, contaId: dado.contaId },
    })
    if (!safra) throw new Error('Safra não encontrada nesta conta.')

    const talhao = await tx.talhao.findUnique({ where: { id: dado.talhaoId } })
    if (!talhao) throw new Error('Talhão não encontrado.')
    if (talhao.safraId !== dado.safraId) throw new Error('O talhão não pertence à safra selecionada.')

    const operacao = await tx.registroOperacao.create({
      data: {
        id: idNovo(),
        safraId: dado.safraId,
        talhaoId: dado.talhaoId,
        tipoOperacao: 'COLHEITA',
        dataOperacao: dataCalendarioOuAgora(dado.dataOperacao),
        observacao: dado.observacao || null,
        volumeKg,
        volumeSacas,
      },
    })

    let itemId: string | null = null
    let movimentacao = null
    let saldoGraos: number | null = null
    let lancamentoId: string | null = null
    const valorUnitario = Number(dado.valorUnitario) || 0

    if (entradaEstoque) {
      let item = dado.itemEstoqueId
        ? await tx.itemEstoque.findFirst({
            where: { id: dado.itemEstoqueId, contaId: dado.contaId },
          })
        : null

      if (!item) {
        const nomeGrao = `${safra.cultura} — ${safra.nome}`
        item = await tx.itemEstoque.findFirst({
          where: { nome: nomeGrao, categoria: 'GRAO_COLHEITA', contaId: dado.contaId },
        })
        if (!item) {
          item = await tx.itemEstoque.create({
            data: {
              id: idNovo(),
              nome: nomeGrao,
              categoria: 'GRAO_COLHEITA',
              unidadeMedida: unidade,
              quantidade: 0,
              custoMedio: valorUnitario,
              contaId: dado.contaId,
            },
          })
        }
      }

      itemId = item.id
      const vu = valorUnitario || item.custoMedio || 0
      movimentacao = await tx.movimentacaoEstoque.create({
        data: {
          id: idNovo(),
          itemId: item.id,
          tipo: 'ENTRADA',
          quantidade,
          valorUnitario: vu,
          origem: 'COLHEITA_CAMPO',
          registroOperacaoId: operacao.id,
          contaId: dado.contaId,
          safraId: dado.safraId,
          talhaoId: dado.talhaoId,
        },
      })

      const novoSaldo = item.quantidade + quantidade
      const custoMedio =
        vu > 0 && novoSaldo > 0
          ? (item.quantidade * item.custoMedio + quantidade * vu) / novoSaldo
          : item.custoMedio

      await tx.itemEstoque.update({
        where: { id: item.id },
        data: { quantidade: novoSaldo, custoMedio },
      })
      saldoGraos = novoSaldo

      const valorTotal = quantidade * vu
      if (valorTotal > 0) {
        const lancamento = await upsertPorOrigem(
          {
            contaId: dado.contaId,
            origemTipo: ORIGEM_FIN_OPERACAO,
            origemId: operacao.id,
            descricao: `Colheita ${safra.cultura} — ${safra.nome} / ${talhao.nome}`,
            tipo: 'RECEBER',
            categoria: 'VENDA_GRAOS',
            valor: valorTotal,
            dataVencimento: dataCalendarioOuAgora(dado.dataOperacao),
            status: 'PENDENTE',
            dataPagamento: null,
          },
          tx,
        )
        lancamentoId = lancamento.id
      }
    }

    return {
      operacao,
      movimentacao,
      itemEstoqueId: itemId,
      saldoGraos,
      volumeKg,
      volumeSacas,
      produtividadeHa: talhao.areaHectares > 0 ? volumeSacas / talhao.areaHectares : 0,
      produtividadeKgHa: talhao.areaHectares > 0 ? volumeKg / talhao.areaHectares : 0,
      entradaEstoque,
      lancamentoId,
    }
  })
}

export async function excluirOperacao(id: string, contaId?: string) {
  await prisma.$transaction(async (tx) => {
    const op = await tx.registroOperacao.findFirst({
      where: contaId ? { id, safra: { contaId } } : { id },
      select: { id: true },
    })
    if (!op) throw new Error('Operação não encontrada.')
    await estornarMovimentacoesDaOperacao(tx, id)
    await tx.registroOperacao.delete({ where: { id } })
  })
}

export async function excluirOperacoesComEstorno(operacaoIds: string[]) {
  if (!operacaoIds.length) return
  await prisma.$transaction(async (tx) => {
    for (const id of operacaoIds) {
      await estornarMovimentacoesDaOperacao(tx, id)
      await tx.registroOperacao.delete({ where: { id } })
    }
  })
}

export type ApuracaoTalhaoDto = {
  talhaoId: string
  nome: string
  areaHa: number
  custoInsumos: number
  custoPorHa: number | null
  volumeKg: number
  volumeSacas: number
  produtividadeScHa: number | null
  custoPorSaca: number | null
  qtdOperacoes: number
}

export type ApuracaoSafraDto = {
  safraId: string
  nome: string
  cultura: string
  status: string
  areaHa: number
  custoInsumos: number
  custoPorHa: number | null
  volumeKg: number
  volumeSacas: number
  produtividadeScHa: number | null
  custoPorSaca: number | null
  talhoes: ApuracaoTalhaoDto[]
}

function montarApuracaoTalhao(
  talhao: { id: string; nome: string; areaHectares: number },
  ops: Array<{
    tipoOperacao: string
    volumeKg: number | null
    volumeSacas: number | null
    insumosUsados: Array<{ tipo: string; origem: string; quantidade: number; valorUnitario: number }>
  }>,
): ApuracaoTalhaoDto {
  let custoInsumos = 0
  let volumeKg = 0
  let volumeSacas = 0

  for (const op of ops) {
    for (const mov of op.insumosUsados) {
      if (mov.tipo === 'SAIDA' && mov.origem === 'APLICACAO_CAMPO') {
        custoInsumos += mov.quantidade * mov.valorUnitario
      }
    }
    if (op.tipoOperacao === 'COLHEITA') {
      volumeKg += Number(op.volumeKg) || 0
      volumeSacas += Number(op.volumeSacas) || 0
      // fallback: se volumes nulos, soma entradas COLHEITA_CAMPO
      if (!(Number(op.volumeKg) > 0) && !(Number(op.volumeSacas) > 0)) {
        for (const mov of op.insumosUsados) {
          if (mov.tipo === 'ENTRADA' && mov.origem === 'COLHEITA_CAMPO') {
            const conv = kgESacas(mov.quantidade, 'KG')
            volumeKg += conv.volumeKg
            volumeSacas += conv.volumeSacas
          }
        }
      }
    }
  }

  const areaHa = talhao.areaHectares || 0
  return {
    talhaoId: talhao.id,
    nome: talhao.nome,
    areaHa,
    custoInsumos,
    custoPorHa: areaHa > 0 ? custoInsumos / areaHa : null,
    volumeKg,
    volumeSacas,
    produtividadeScHa: areaHa > 0 ? volumeSacas / areaHa : null,
    custoPorSaca: volumeSacas > 0 ? custoInsumos / volumeSacas : null,
    qtdOperacoes: ops.length,
  }
}

export async function apurarSafra(safraId: string, contaId: string): Promise<ApuracaoSafraDto | null> {
  const safra = await prisma.safra.findFirst({
    where: { id: safraId, contaId },
    include: {
      talhoes: { orderBy: { nome: 'asc' } },
      operacoes: {
        include: {
          insumosUsados: true,
        },
      },
    },
  })
  if (!safra) return null

  const talhoes = safra.talhoes.map((t) =>
    montarApuracaoTalhao(
      t,
      safra.operacoes.filter((o) => o.talhaoId === t.id),
    ),
  )

  const areaHa = talhoes.reduce((s, t) => s + t.areaHa, 0)
  const custoInsumos = talhoes.reduce((s, t) => s + t.custoInsumos, 0)
  const volumeKg = talhoes.reduce((s, t) => s + t.volumeKg, 0)
  const volumeSacas = talhoes.reduce((s, t) => s + t.volumeSacas, 0)

  return {
    safraId: safra.id,
    nome: safra.nome,
    cultura: safra.cultura,
    status: safra.status,
    areaHa,
    custoInsumos,
    custoPorHa: areaHa > 0 ? custoInsumos / areaHa : null,
    volumeKg,
    volumeSacas,
    produtividadeScHa: areaHa > 0 ? volumeSacas / areaHa : null,
    custoPorSaca: volumeSacas > 0 ? custoInsumos / volumeSacas : null,
    talhoes,
  }
}

export async function apurarSafrasConta(contaId: string): Promise<ApuracaoSafraDto[]> {
  const safras = await prisma.safra.findMany({
    where: { contaId },
    orderBy: { dataInicio: 'desc' },
    select: { id: true },
  })
  const resultado: ApuracaoSafraDto[] = []
  for (const s of safras) {
    const a = await apurarSafra(s.id, contaId)
    if (a) resultado.push(a)
  }
  return resultado
}
