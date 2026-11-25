import { exigirSessao } from '@/lib/auth'
import {
  criarMovimentacaoEstoque,
  excluirItemEstoque,
  listarItensEstoque,
  listarMovimentacoesEstoque,
  upsertItemEstoque,
} from '@/lib/persistencia-modulos'

export async function GET() {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  const [itens, movimentacoes] = await Promise.all([
    listarItensEstoque(gate.contaId),
    listarMovimentacoesEstoque(gate.contaId),
  ])
  return Response.json({ itens, movimentacoes })
}

export async function POST(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  let corpo: { entidade?: string; dado?: Record<string, unknown> }
  try {
    corpo = (await request.json()) as { entidade?: string; dado?: Record<string, unknown> }
  } catch {
    return Response.json({ ok: false, erro: 'JSON inválido.' }, { status: 400 })
  }
  const entidade = corpo.entidade
  const dado = corpo.dado
  if (!entidade || !dado || typeof dado !== 'object') {
    return Response.json({ ok: false, erro: 'Informe entidade e dado.' }, { status: 400 })
  }
  try {
    if (entidade === 'item') {
      const item = await upsertItemEstoque({
        ...(dado as Parameters<typeof upsertItemEstoque>[0]),
        contaId: gate.contaId,
      })
      return Response.json({ ok: true, item })
    }
    if (entidade === 'movimentacao') {
      const item = await criarMovimentacaoEstoque({
        ...(dado as Parameters<typeof criarMovimentacaoEstoque>[0]),
        contaId: gate.contaId,
      })
      return Response.json({ ok: true, item })
    }
    return Response.json({ ok: false, erro: 'Entidade desconhecida.' }, { status: 400 })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao gravar.'
    return Response.json({ ok: false, erro: mensagem }, { status: 500 })
  }
}

export async function DELETE(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  const url = new URL(request.url)
  const id = url.searchParams.get('id')
  if (!id) return Response.json({ ok: false, erro: 'Informe o id do item.' }, { status: 400 })

  const { prisma } = await import('@/lib/db')
  const item = await prisma.itemEstoque.findFirst({
    where: { id, contaId: gate.contaId },
    select: { id: true },
  })
  if (!item) return Response.json({ ok: false, erro: 'Item não encontrado nesta conta.' }, { status: 404 })

  try {
    await excluirItemEstoque(id)
    return Response.json({ ok: true })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao excluir.'
    return Response.json({ ok: false, erro: mensagem }, { status: 500 })
  }
}
