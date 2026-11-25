import { registrarCartaCorrecao } from '@/lib/nfe/carta-correcao'
import type { PedidoCartaCorrecao } from '@/lib/nfe/tipos'

export async function POST(request: Request) {
  let pedido: PedidoCartaCorrecao
  try {
    pedido = (await request.json()) as PedidoCartaCorrecao
  } catch {
    return Response.json({ autorizado: false, cStat: '', xMotivo: 'Pedido inválido.' }, { status: 400 })
  }
  const retorno = await registrarCartaCorrecao(pedido)
  return Response.json(retorno)
}
