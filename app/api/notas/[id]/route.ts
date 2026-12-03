import { excluirNotaEmitida } from '@/lib/persistencia-sqlite'
import { jsonErro } from '@/lib/api-resposta'

type Params = { params: Promise<{ id: string }> }

export async function DELETE(_request: Request, { params }: Params) {
  const { id } = await params
  if (!id?.trim()) {
    return jsonErro(400, 'ID obrigatório.')
  }

  const resultado = await excluirNotaEmitida(id)
  if (!resultado.ok) {
    if (resultado.motivo === 'protegida') {
      return jsonErro(403, 'Notas de Compras (RECEBIDA_CONTRA) não podem ser excluídas por esta rota.')
    }
    return jsonErro(404, 'Nota não encontrada.')
  }

  return Response.json({ ok: true, id })
}
