import { registrarEventoManifesto, type PedidoEventoManifesto } from '@/lib/mdfe/evento'
import { jsonErro } from '@/lib/api-resposta'

export async function POST(request: Request) {
  let pedido: PedidoEventoManifesto
  try {
    pedido = (await request.json()) as PedidoEventoManifesto
  } catch {
    return jsonErro(400, 'Pedido inválido.', { autorizado: false, cStat: '', xMotivo: 'Pedido inválido.' })
  }
  const retorno = await registrarEventoManifesto(pedido)
  return Response.json(retorno)
}
