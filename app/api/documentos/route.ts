import { exigirSessao } from '@/lib/auth'
import { listarDocumentos } from '@/lib/documentos'
import { respostaDeErro } from '@/lib/api-resposta'

export async function GET(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  try {
    const { searchParams } = new URL(request.url)
    const documentos = await listarDocumentos({
      contaId: gate.contaId,
      categoria: searchParams.get('categoria'),
      busca: searchParams.get('busca'),
    })
    return Response.json({ ok: true, documentos })
  } catch (error) {
    return respostaDeErro(error, 'Falha ao listar documentos.', { documentos: [] })
  }
}
