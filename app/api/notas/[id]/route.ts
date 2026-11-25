import { excluirNotaEmitida } from '@/lib/persistencia-sqlite'

type Params = { params: Promise<{ id: string }> }

export async function DELETE(_request: Request, { params }: Params) {
  const { id } = await params
  if (!id?.trim()) {
    return Response.json({ ok: false, erro: 'ID obrigatório.' }, { status: 400 })
  }

  const resultado = await excluirNotaEmitida(id)
  if (!resultado.ok) {
    if (resultado.motivo === 'protegida') {
      return Response.json(
        { ok: false, erro: 'Notas de Compras (RECEBIDA_CONTRA) não podem ser excluídas por esta rota.' },
        { status: 403 },
      )
    }
    return Response.json({ ok: false, erro: 'Nota não encontrada.' }, { status: 404 })
  }

  return Response.json({ ok: true, id })
}
