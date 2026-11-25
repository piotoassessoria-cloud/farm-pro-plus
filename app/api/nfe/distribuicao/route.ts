import { ambienteDe } from '@/lib/ambiente'
import { consultarDistribuicao, type PedidoDistribuicao } from '@/lib/nfe/distribuicao'

export async function POST(request: Request) {
  let pedido: PedidoDistribuicao
  try {
    pedido = (await request.json()) as PedidoDistribuicao
  } catch {
    return Response.json({ ok: false, cStat: '', xMotivo: 'Pedido inválido.', ultNSU: '000000000000000', maxNSU: '000000000000000', documentos: [] }, { status: 400 })
  }
  pedido.ambiente = ambienteDe(pedido.ambiente)
  const retorno = await consultarDistribuicao(pedido)
  return Response.json(retorno)
}
