import { exigirSessao } from '@/lib/auth'
import { autorizarManifesto, type PedidoManifestoCompleto } from '@/lib/mdfe/autorizar'
import { jsonErro } from '@/lib/api-resposta'

export async function POST(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  let pedido: PedidoManifestoCompleto
  try {
    pedido = (await request.json()) as PedidoManifestoCompleto
  } catch {
    return jsonErro(400, 'Pedido inválido.', {
      autorizado: false,
      cStat: '',
      xMotivo: 'Pedido inválido.',
    })
  }
  const retorno = await autorizarManifesto(pedido, gate.contaId)
  return Response.json(retorno)
}
