import { exigirSessao } from '@/lib/auth'
import { apurarSafra, apurarSafrasConta } from '@/lib/persistencia-modulos'
import { jsonErro } from '@/lib/api-resposta'

export async function GET(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  const url = new URL(request.url)
  const safraId = url.searchParams.get('safraId')

  if (safraId) {
    const apuracao = await apurarSafra(safraId, gate.contaId)
    if (!apuracao) {
      return jsonErro(404, 'Safra não encontrada nesta conta.')
    }
    return Response.json({ ok: true, apuracao })
  }

  const apuracoes = await apurarSafrasConta(gate.contaId)
  return Response.json({ ok: true, apuracoes })
}
