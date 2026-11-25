import { exigirSessao } from '@/lib/auth'
import { listarPedidosCompra, upsertPedidoCompra } from '@/lib/persistencia-modulos'

export async function GET() {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  const pedidos = await listarPedidosCompra(gate.contaId)
  return Response.json({ pedidos })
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
  if (corpo.entidade && corpo.entidade !== 'pedido') {
    return Response.json({ ok: false, erro: 'Entidade desconhecida.' }, { status: 400 })
  }
  const dado = corpo.dado ?? (corpo as unknown as Record<string, unknown>)
  if (!dado || typeof dado !== 'object') {
    return Response.json({ ok: false, erro: 'Informe o pedido.' }, { status: 400 })
  }
  try {
    const item = await upsertPedidoCompra({
      ...(dado as Parameters<typeof upsertPedidoCompra>[0]),
      contaId: gate.contaId,
    })
    return Response.json({ ok: true, item })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao gravar.'
    return Response.json({ ok: false, erro: mensagem }, { status: 500 })
  }
}
