import { registrarCartaCorrecao } from '@/lib/nfe/carta-correcao'
import type { PedidoCartaCorrecao } from '@/lib/nfe/tipos'
import { jsonErro } from '@/lib/api-resposta'

export async function POST(request: Request) {
  let pedido: PedidoCartaCorrecao
  try {
    pedido = (await request.json()) as PedidoCartaCorrecao
  } catch {
    return jsonErro(400, 'Pedido inválido.', { autorizado: false, cStat: '', xMotivo: 'Pedido inválido.' })
  }
  const retorno = await registrarCartaCorrecao(pedido)
  return Response.json(retorno)
}
