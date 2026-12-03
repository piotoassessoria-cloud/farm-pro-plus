import { exigirSessao } from '@/lib/auth'
import { autorizarNota } from '@/lib/nfe/autorizar'
import type { PedidoAutorizacao } from '@/lib/nfe/tipos'
import { jsonErro } from '@/lib/api-resposta'

export async function POST(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  let pedido: PedidoAutorizacao
  try {
    pedido = (await request.json()) as PedidoAutorizacao
  } catch {
    return jsonErro(400, 'Pedido inválido.', {
      autorizado: false,
      cStat: '',
      xMotivo: 'Pedido inválido.',
    })
  }
  const retorno = await autorizarNota(pedido, gate.contaId)
  return Response.json(retorno)
}
