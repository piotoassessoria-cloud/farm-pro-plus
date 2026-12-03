import { registrarManifestacao } from '@/lib/nfe/manifestacao'
import type { PedidoManifestacao } from '@/lib/nfe/tipos'
import { jsonErro } from '@/lib/api-resposta'

export async function POST(request: Request) {
  let pedido: PedidoManifestacao
  try {
    pedido = (await request.json()) as PedidoManifestacao
  } catch {
    return jsonErro(400, 'Pedido inválido.', { autorizado: false, cStat: '', xMotivo: 'Pedido inválido.' })
  }
  const retorno = await registrarManifestacao(pedido)
  return Response.json(retorno)
}
