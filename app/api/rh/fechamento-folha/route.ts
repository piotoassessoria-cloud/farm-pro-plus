import { fecharFolhaClt } from '@/lib/rh-folha'
import { jsonErro } from '@/lib/api-resposta'

export async function POST(request: Request) {
  let corpo: { competencia?: string } = {}
  try {
    corpo = (await request.json()) as { competencia?: string }
  } catch {
    corpo = {}
  }
  try {
    const resultado = await fecharFolhaClt(corpo.competencia)
    return Response.json({
      ok: true,
      ...resultado,
      mensagem: `Folha ${resultado.competencia}: ${resultado.criados} criado(s), ${resultado.atualizados} atualizado(s).`,
    })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha no fechamento da folha.'
    return jsonErro(400, mensagem)
  }
}
