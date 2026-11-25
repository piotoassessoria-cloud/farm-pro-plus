import { inutilizarNumeracao, type PedidoInutilizacao } from '@/lib/nfe/inutilizar'

export async function POST(request: Request) {
  let pedido: PedidoInutilizacao
  try {
    pedido = (await request.json()) as PedidoInutilizacao
  } catch {
    return Response.json({ autorizado: false, cStat: '', xMotivo: 'Pedido inválido.' }, { status: 400 })
  }
  const retorno = await inutilizarNumeracao(pedido)
  return Response.json(retorno)
}
