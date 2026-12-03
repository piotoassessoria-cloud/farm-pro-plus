import { exigirSessao } from '@/lib/auth'
import { consolidarCustosResultadoFazenda } from '@/lib/centro-custos-fazenda'
import { jsonErro } from '@/lib/api-resposta'

export async function GET(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  const url = new URL(request.url)
  try {
    const dashboard = await consolidarCustosResultadoFazenda({
      contaId: gate.contaId,
      de: url.searchParams.get('de'),
      ate: url.searchParams.get('ate'),
      propriedadeId: url.searchParams.get('propriedadeId'),
      safraId: url.searchParams.get('safraId'),
      centroCustoId: url.searchParams.get('centroCustoId'),
    })
    return Response.json({ ok: true, dashboard })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao consolidar.'
    return jsonErro(500, mensagem)
  }
}
