import { criarMatriculaImovel } from '@/lib/persistencia-sqlite'
import { exigirSessao } from '@/lib/auth'

export async function POST(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  let body: {
    propriedadeId?: string
    numero?: string
    cartorio?: string
    comarca?: string
    areaHa?: number | null
  }
  try {
    body = (await request.json()) as typeof body
  } catch {
    return Response.json({ ok: false, erro: 'JSON inválido.' }, { status: 400 })
  }
  try {
    const item = await criarMatriculaImovel(
      {
        propriedadeId: String(body.propriedadeId || ''),
        numero: String(body.numero || ''),
        cartorio: body.cartorio,
        comarca: body.comarca,
        areaHa: body.areaHa,
      },
      gate.contaId,
    )
    return Response.json({ ok: true, item })
  } catch (error) {
    return Response.json(
      { ok: false, erro: error instanceof Error ? error.message : 'Falha ao cadastrar matrícula.' },
      { status: 400 },
    )
  }
}
