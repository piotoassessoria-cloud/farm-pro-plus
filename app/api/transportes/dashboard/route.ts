import { exigirSessao } from '@/lib/auth'
import { dashboardTransportes } from '@/lib/persistencia-transportes'
import { jsonErro } from '@/lib/api-resposta'

export async function GET(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  const { searchParams } = new URL(request.url)
  try {
    const resumo = await dashboardTransportes({
      contaId: gate.contaId,
      de: searchParams.get('de'),
      ate: searchParams.get('ate'),
      veiculoPlaca: searchParams.get('veiculoPlaca'),
      motoristaNome: searchParams.get('motoristaNome'),
      categoria: searchParams.get('categoria'),
    })
    return Response.json({ ok: true, resumo })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao calcular dashboard.'
    return jsonErro(500, mensagem)
  }
}
