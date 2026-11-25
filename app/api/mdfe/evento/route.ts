import { registrarEventoManifesto, type PedidoEventoManifesto } from '@/lib/mdfe/evento'

export async function POST(request: Request) {
  let pedido: PedidoEventoManifesto
  try {
    pedido = (await request.json()) as PedidoEventoManifesto
  } catch {
    return Response.json({ autorizado: false, cStat: '', xMotivo: 'Pedido inválido.' }, { status: 400 })
  }
  const retorno = await registrarEventoManifesto(pedido)
  return Response.json(retorno)
}
