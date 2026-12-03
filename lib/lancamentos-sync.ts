import type { Prisma, PrismaClient } from '@prisma/client'
import { prisma } from '@/lib/db'

export type DbLancamento = PrismaClient | Prisma.TransactionClient

/** Origens padronizadas — espelham os writers existentes (evitar duplicidade). */
export const ORIGEM = {
  NFE_RECEBIDA_FAZENDA_DIRETA: 'NFE_RECEBIDA_FAZENDA_DIRETA',
  NFE_RECEBIDA_FAZENDA: 'NFE_RECEBIDA_FAZENDA',
  NFE_RECEBIDA_TRANSPORTE: 'NFE_RECEBIDA_TRANSPORTE',
  DESPESA_TRANSPORTE: 'DESPESA_TRANSPORTE',
  RECEITA_FRETE: 'RECEITA_FRETE',
  CTE_IMPORTADO: 'CTE_IMPORTADO',
  REGISTRO_OPERACAO: 'REGISTRO_OPERACAO',
  COMPRA_AVULSO_FAZENDA: 'COMPRA_AVULSO_FAZENDA',
  APONTAMENTO_RH: 'APONTAMENTO_RH',
  FOLHA_CLT: 'FOLHA_CLT',
  FECHAMENTO_FOLHA_MOT: 'FECHAMENTO_FOLHA_MOT',
  COMISSAO_FRETE: 'COMISSAO_FRETE',
  VALE_MOTORISTA: 'VALE_MOTORISTA',
  DIARIA_VIAGEM: 'DIARIA_VIAGEM',
  FOLHA_DESPESA: 'FOLHA_DESPESA',
  COMISSAO_DESPESA: 'COMISSAO_DESPESA',
} as const

export type OrigemLancamento = (typeof ORIGEM)[keyof typeof ORIGEM]

export type UpsertLancamentoPorOrigemInput = {
  contaId: string
  origemTipo: string
  origemId: string
  /** Se informado, usado apenas no create (ex.: fechamento de folha). */
  id?: string
  descricao: string
  tipo: string
  categoria: string
  valor: number
  dataVencimento: Date
  dataPagamento?: Date | null
  status?: string
  clienteId?: string | null
  produtorId?: string | null
  centroCustoId?: string | null
}

function exigirContaId(contaId: string | null | undefined) {
  const id = String(contaId || '').trim()
  if (!id) throw new Error('contaId obrigatório para sync de lançamento financeiro.')
  return id
}

function valorSeguro(valor: number) {
  const n = Number(valor)
  if (!Number.isFinite(n)) return 0
  return n
}

/**
 * Upsert idempotente por (contaId, origemTipo, origemId).
 */
export async function upsertPorOrigem(
  input: UpsertLancamentoPorOrigemInput,
  db: DbLancamento = prisma,
) {
  const contaId = exigirContaId(input.contaId)
  const origemTipo = String(input.origemTipo || '').trim()
  const origemId = String(input.origemId || '').trim()
  if (!origemTipo || !origemId) {
    throw new Error('origemTipo e origemId são obrigatórios.')
  }

  const status = input.status || 'PENDENTE'
  const dataPagamento =
    input.dataPagamento === undefined
      ? status === 'PAGO'
        ? input.dataVencimento
        : null
      : input.dataPagamento

  const valor = valorSeguro(input.valor)
  const descricao = String(input.descricao || '').slice(0, 180)

  return db.lancamentoFinanceiro.upsert({
    where: {
      contaId_origemTipo_origemId: { contaId, origemTipo, origemId },
    },
    create: {
      id: input.id?.trim() || crypto.randomUUID(),
      descricao,
      tipo: input.tipo,
      categoria: input.categoria,
      valor,
      dataVencimento: input.dataVencimento,
      dataPagamento,
      status,
      clienteId: input.clienteId ?? null,
      produtorId: input.produtorId ?? null,
      origemTipo,
      origemId,
      centroCustoId: input.centroCustoId ?? null,
      contaId,
    },
    update: {
      descricao,
      tipo: input.tipo,
      categoria: input.categoria,
      valor,
      dataVencimento: input.dataVencimento,
      dataPagamento,
      status,
      clienteId: input.clienteId ?? undefined,
      produtorId: input.produtorId ?? undefined,
      centroCustoId: input.centroCustoId ?? null,
    },
  })
}

export async function deletePorOrigem(
  input: { contaId: string; origemTipo: string; origemId: string },
  db: DbLancamento = prisma,
) {
  const contaId = exigirContaId(input.contaId)
  const origemTipo = String(input.origemTipo || '').trim()
  const origemId = String(input.origemId || '').trim()
  if (!origemTipo || !origemId) return { count: 0 }

  return db.lancamentoFinanceiro.deleteMany({
    where: { contaId, origemTipo, origemId },
  })
}
