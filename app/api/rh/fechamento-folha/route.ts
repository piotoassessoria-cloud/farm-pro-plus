import { exigirSessao } from '@/lib/auth'
import { fecharFolhaClt } from '@/lib/rh-folha'
import { respostaDeErro } from '@/lib/api-resposta'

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
    return respostaDeErro(error, 'Falha no fechamento da folha.')
  }
}
