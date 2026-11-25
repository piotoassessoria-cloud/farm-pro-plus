import { registrarManifestacao } from '@/lib/nfe/manifestacao'
import type { PedidoManifestacao } from '@/lib/nfe/tipos'

export async function POST(request: Request) {
  let pedido: PedidoManifestacao
  try {
    pedido = (await request.json()) as PedidoManifestacao
  } catch {
    return Response.json({ autorizado: false, cStat: '', xMotivo: 'Pedido inválido.' }, { status: 400 })
  }
  const retorno = await registrarManifestacao(pedido)
  return Response.json(retorno)
}
