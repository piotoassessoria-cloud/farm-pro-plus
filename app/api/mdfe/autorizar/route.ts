import { autorizarManifesto, type PedidoManifestoCompleto } from '@/lib/mdfe/autorizar'

export async function POST(request: Request) {
  let pedido: PedidoManifestoCompleto
  try {
    pedido = (await request.json()) as PedidoManifestoCompleto
  } catch {
    return Response.json({ autorizado: false, cStat: '', xMotivo: 'Pedido inválido.' }, { status: 400 })
  }
  const retorno = await autorizarManifesto(pedido)
  return Response.json(retorno)
}
