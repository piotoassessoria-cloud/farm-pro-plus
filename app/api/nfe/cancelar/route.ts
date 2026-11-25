import { cancelarNotaFiscal } from '@/lib/nfe/cancelar'
import type { PedidoCancelamento } from '@/lib/nfe/tipos'

export async function POST(request: Request) {
  let pedido: PedidoCancelamento
  try {
    pedido = (await request.json()) as PedidoCancelamento
  } catch {
    return Response.json({ autorizado: false, cStat: '', xMotivo: 'Pedido inválido.' }, { status: 400 })
  }
  const retorno = await cancelarNotaFiscal(pedido)
  return Response.json(retorno)
}
