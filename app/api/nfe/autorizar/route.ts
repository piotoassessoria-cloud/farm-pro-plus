import { autorizarNota } from '@/lib/nfe/autorizar'
import type { PedidoAutorizacao } from '@/lib/nfe/tipos'

export async function POST(request: Request) {
  let pedido: PedidoAutorizacao
  try {
    pedido = (await request.json()) as PedidoAutorizacao
  } catch {
    return Response.json({ autorizado: false, cStat: '', xMotivo: 'Pedido inválido.' }, { status: 400 })
  }
  const retorno = await autorizarNota(pedido)
  return Response.json(retorno)
}
