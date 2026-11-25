import { exigirSessao } from '@/lib/auth'
import { listarDocumentos } from '@/lib/documentos'

export async function GET(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  try {
    const { searchParams } = new URL(request.url)
    const pediuTodas = searchParams.get('todasContas') === '1'
    const todasContas =
      gate.usuario.funcao === 'ADMIN' &&
      (pediuTodas ||
        (!searchParams.has('todasContas') &&
          (gate.contaId === 'default' || !gate.contaId)))
    const documentos = await listarDocumentos({
      contaId: gate.contaId,
      categoria: searchParams.get('categoria'),
      busca: searchParams.get('busca'),
      todasContas,
    })
    return Response.json({ ok: true, documentos, todasContas })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao listar documentos.'
    return Response.json({ ok: false, erro: mensagem, documentos: [] }, { status: 500 })
  }
}
