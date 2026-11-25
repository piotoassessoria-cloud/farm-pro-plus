import { exigirSessao } from '@/lib/auth'
import { fecharFolhaClt } from '@/lib/rh-folha'

export async function POST(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  let corpo: { competencia?: string } = {}
  try {
    corpo = (await request.json()) as { competencia?: string }
  } catch {
    corpo = {}
  }
  try {
    const resultado = await fecharFolhaClt(corpo.competencia, gate.contaId)
    return Response.json({
      ok: true,
      ...resultado,
      mensagem: `Folha ${resultado.competencia}: ${resultado.criados} criado(s), ${resultado.atualizados} atualizado(s).`,
    })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha no fechamento da folha.'
    return Response.json({ ok: false, erro: mensagem }, { status: 400 })
  }
}
