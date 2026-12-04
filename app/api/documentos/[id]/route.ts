import { exigirSessao } from '@/lib/auth'
import { excluirDocumento } from '@/lib/documentos'
import { jsonErro, respostaDeErro } from '@/lib/api-resposta'

type Params = { params: Promise<{ id: string }> }

export async function DELETE(_request: Request, { params }: Params) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  const { id } = await params
  if (!id?.trim()) {
    return jsonErro(400, 'ID obrigatório.')
  }
  try {
    const removido = await excluirDocumento(id, { contaId: gate.contaId })
    if (!removido) {
      return jsonErro(404, 'Documento não encontrado.')
    }
    return Response.json({ ok: true, id })
  } catch (error) {
    return respostaDeErro(error, 'Falha ao excluir documento.')
  }
}
