import { cancelarNotaFiscal } from '@/lib/nfe/cancelar'
import type { PedidoCancelamento } from '@/lib/nfe/tipos'
import { jsonErro } from '@/lib/api-resposta'

export async function POST(request: Request) {
  let pedido: PedidoCancelamento
  try {
    pedido = (await request.json()) as PedidoCancelamento
  } catch {
    return jsonErro(400, 'Pedido inválido.', { autorizado: false, cStat: '', xMotivo: 'Pedido inválido.' })
  }
  const retorno = await cancelarNotaFiscal(pedido)
  return Response.json(retorno)
}
