import { criarMatriculaImovel } from '@/lib/persistencia-sqlite'
import { exigirSessao } from '@/lib/auth'
import { jsonErro, respostaDeErro } from '@/lib/api-resposta'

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
    return jsonErro(400, 'JSON inválido.')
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
    return respostaDeErro(error, 'Falha ao cadastrar matrícula.')
  }
}
