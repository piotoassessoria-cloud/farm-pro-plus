import { exigirSessao } from '@/lib/auth'
import { apurarSafra, apurarSafrasConta } from '@/lib/persistencia-modulos'

export async function GET(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  const url = new URL(request.url)
  const safraId = url.searchParams.get('safraId')

  if (safraId) {
    const apuracao = await apurarSafra(safraId, gate.contaId)
    if (!apuracao) {
      return Response.json({ ok: false, erro: 'Safra não encontrada nesta conta.' }, { status: 404 })
    }
    return Response.json({ ok: true, apuracao })
  }

  const apuracoes = await apurarSafrasConta(gate.contaId)
  return Response.json({ ok: true, apuracoes })
}
