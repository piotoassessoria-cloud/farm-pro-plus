import { excluirDocumento } from '@/lib/documentos'
import { jsonErro } from '@/lib/api-resposta'

type Params = { params: Promise<{ id: string }> }

export async function DELETE(_request: Request, { params }: Params) {
  const { id } = await params
  if (!id?.trim()) {
    return jsonErro(400, 'ID obrigatório.')
  }
  try {
    const removido = await excluirDocumento(id)
    if (!removido) {
      return jsonErro(404, 'Documento não encontrado.')
    }
    return Response.json({ ok: true, id })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao excluir documento.'
    return jsonErro(500, mensagem)
  }
}
