import { prisma } from '@/lib/db'

function idNovo() {
  return crypto.randomUUID()
}

/**
 * Estorna baixas de estoque feitas por NF-e de venda (cancelamento / exclusão).
 * Idempotente: se não houver movimentações VENDA_NFE, não faz nada.
 */
export async function estornarEstoqueVendaNfe(input: {
  contaId?: string
  notaFiscalId: string
}) {
  const notaId = input.notaFiscalId
  if (!notaId) return { estornados: 0 }
  return prisma.$transaction(async (tx) => {
    const movs = await tx.movimentacaoEstoque.findMany({
      where: {
        origem: 'VENDA_NFE',
        notaFiscalId: notaId,
        ...(input.contaId ? { contaId: input.contaId } : {}),
      },
    })
    if (!movs.length) return { estornados: 0 }
    for (const mov of movs) {
      const item = await tx.itemEstoque.findUnique({ where: { id: mov.itemId } })
      if (item && mov.tipo === 'SAIDA') {
        await tx.itemEstoque.update({
          where: { id: item.id },
          data: { quantidade: item.quantidade + mov.quantidade },
        })
      }
      await tx.movimentacaoEstoque.delete({ where: { id: mov.id } })
    }
    return { estornados: movs.length }
  })
}

export type ItemVendaEstoque = {
  itemEstoqueId: string
  quantidade: number
  valorUnitario?: number
}

/**
 * Baixa estoque de grãos/insumos ao autorizar NF-e de saída de produção.
 * Idempotente por notaFiscalId (origem VENDA_NFE).
 */
export async function baixarEstoqueVendaNfe(input: {
  contaId: string
  notaFiscalId: string
  itens: ItemVendaEstoque[]
}) {
  const contaId = input.contaId || 'default'
  const notaId = input.notaFiscalId
  if (!notaId) throw new Error('notaFiscalId obrigatório.')
  const itens = (input.itens || []).filter((i) => i.itemEstoqueId && Number(i.quantidade) > 0)
  if (!itens.length) return { baixados: 0 }

  const ja = await prisma.movimentacaoEstoque.count({
    where: { origem: 'VENDA_NFE', notaFiscalId: notaId },
  })
  if (ja > 0) return { baixados: 0, jaProcessado: true as const }

  return prisma.$transaction(async (tx) => {
    let baixados = 0
    for (const linha of itens) {
      const item = await tx.itemEstoque.findFirst({
        where: { id: linha.itemEstoqueId, contaId },
      })
      if (!item) throw new Error(`Item de estoque não encontrado: ${linha.itemEstoqueId}`)
      const qtd = Number(linha.quantidade) || 0
      if (qtd <= 0) continue
      if (item.quantidade + 1e-9 < qtd) {
        throw new Error(
          `Saldo insuficiente de ${item.nome}: ${item.quantidade} disponível, ${qtd} na NF-e.`,
        )
      }
      await tx.movimentacaoEstoque.create({
        data: {
          id: idNovo(),
          itemId: item.id,
          tipo: 'SAIDA',
          quantidade: qtd,
          valorUnitario: linha.valorUnitario ?? item.custoMedio,
          origem: 'VENDA_NFE',
          notaFiscalId: notaId,
          contaId,
        },
      })
      await tx.itemEstoque.update({
        where: { id: item.id },
        data: { quantidade: Math.max(0, item.quantidade - qtd) },
      })
      baixados += 1
    }
    return { baixados }
  })
}
