import { listarPedidosCompra, upsertPedidoCompra } from '@/lib/persistencia-modulos'
import { jsonErro } from '@/lib/api-resposta'

export async function GET() {
  const pedidos = await listarPedidosCompra()
  return Response.json({ pedidos })
}

export async function POST(request: Request) {
  let corpo: { entidade?: string; dado?: Record<string, unknown> }
  try {
    corpo = (await request.json()) as { entidade?: string; dado?: Record<string, unknown> }
  } catch {
    return jsonErro(400, 'JSON inválido.')
  }
  if (corpo.entidade && corpo.entidade !== 'pedido') {
    return jsonErro(400, 'Entidade desconhecida.')
  }
  const dado = corpo.dado ?? (corpo as unknown as Record<string, unknown>)
  if (!dado || typeof dado !== 'object') {
    return jsonErro(400, 'Informe o pedido.')
  }
  try {
    const item = await upsertPedidoCompra(dado as Parameters<typeof upsertPedidoCompra>[0])
    return Response.json({ ok: true, item })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao gravar.'
    return jsonErro(500, mensagem)
  }
}
