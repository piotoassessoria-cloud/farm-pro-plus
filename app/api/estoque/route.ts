import { exigirSessao } from '@/lib/auth'
import {
  criarMovimentacaoEstoque,
  excluirItemEstoque,
  listarItensEstoque,
  listarMovimentacoesEstoque,
  upsertItemEstoque,
} from '@/lib/persistencia-modulos'
import { jsonErro } from '@/lib/api-resposta'

export async function GET() {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  const [itens, movimentacoes] = await Promise.all([
    listarItensEstoque(gate.contaId),
    listarMovimentacoesEstoque(),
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
    return jsonErro(400, 'JSON inválido.')
  }
  const entidade = corpo.entidade
  const dado = corpo.dado
  if (!entidade || !dado || typeof dado !== 'object') {
    return jsonErro(400, 'Informe entidade e dado.')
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
      const item = await criarMovimentacaoEstoque(dado as Parameters<typeof criarMovimentacaoEstoque>[0])
      return Response.json({ ok: true, item })
    }
    return jsonErro(400, 'Entidade desconhecida.')
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao gravar.'
    return jsonErro(500, mensagem)
  }
}

export async function DELETE(request: Request) {
  const url = new URL(request.url)
  const id = url.searchParams.get('id')
  if (!id) return jsonErro(400, 'Informe o id do item.')
  try {
    await excluirItemEstoque(id)
    return Response.json({ ok: true })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao excluir.'
    return jsonErro(500, mensagem)
  }
}
