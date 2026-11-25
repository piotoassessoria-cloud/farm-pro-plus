import { exigirAdmin } from '@/lib/auth'
import { montarPortfolioAdmin } from '@/lib/admin-portfolio'

/** Cockpit multi-fazenda — somente ADMIN. */
export async function GET(request: Request) {
  const gate = await exigirAdmin()
  if (!gate.ok) return gate.response

  const url = new URL(request.url)
  const mes = url.searchParams.get('mes') || undefined

  try {
    const portfolio = await montarPortfolioAdmin(mes || undefined)
    return Response.json(portfolio)
  } catch (erro) {
    const mensagem = erro instanceof Error ? erro.message : 'Falha ao montar o portfólio.'
    return Response.json({ ok: false, erro: mensagem }, { status: 500 })
  }
}
