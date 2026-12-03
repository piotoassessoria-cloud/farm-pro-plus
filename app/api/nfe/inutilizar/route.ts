import { inutilizarNumeracao, type PedidoInutilizacao } from '@/lib/nfe/inutilizar'
import { jsonErro } from '@/lib/api-resposta'

export async function POST(request: Request) {
  let pedido: PedidoInutilizacao
  try {
    pedido = (await request.json()) as PedidoInutilizacao
  } catch {
    return jsonErro(400, 'Pedido inválido.', { autorizado: false, cStat: '', xMotivo: 'Pedido inválido.' })
  }
  const retorno = await inutilizarNumeracao(pedido)
  return Response.json(retorno)
}
