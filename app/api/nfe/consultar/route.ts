import { consultarProtocolo, type PedidoConsultaProtocolo } from '@/lib/nfe/consultar'

export async function POST(request: Request) {
  let pedido: PedidoConsultaProtocolo
  try {
    pedido = (await request.json()) as PedidoConsultaProtocolo
  } catch {
    return Response.json({ autorizado: false, cStat: '', xMotivo: 'Pedido inválido.' }, { status: 400 })
  }
  const retorno = await consultarProtocolo(pedido)
  return Response.json(retorno)
}
