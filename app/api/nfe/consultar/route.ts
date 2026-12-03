import { consultarProtocolo, type PedidoConsultaProtocolo } from '@/lib/nfe/consultar'
import { jsonErro } from '@/lib/api-resposta'

export async function POST(request: Request) {
  let pedido: PedidoConsultaProtocolo
  try {
    pedido = (await request.json()) as PedidoConsultaProtocolo
  } catch {
    return jsonErro(400, 'Pedido inválido.', { autorizado: false, cStat: '', xMotivo: 'Pedido inválido.' })
  }
  const retorno = await consultarProtocolo(pedido)
  return Response.json(retorno)
}
