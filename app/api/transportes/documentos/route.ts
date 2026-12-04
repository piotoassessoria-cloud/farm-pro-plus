import { exigirSessao } from '@/lib/auth'
import {
  excluirDocumentoFrota,
  listarDocumentosFrota,
  upsertDocumentoFrota,
} from '@/lib/persistencia-transportes'
import { jsonErro, respostaDeErro } from '@/lib/api-resposta'

export async function GET() {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  const documentos = await listarDocumentosFrota(gate.contaId)
  return Response.json({ documentos })
}

export async function POST(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  let dado: Record<string, unknown>
  try {
    dado = (await request.json()) as Record<string, unknown>
  } catch {
    return jsonErro(400, 'JSON inválido.')
  }
  if ((!dado?.motoristaId && !dado?.motoristaNome) || !dado?.cavaloPlaca) {
    return jsonErro(400, 'Informe motorista e placa do cavalo.')
  }
  try {
    const item = await upsertDocumentoFrota({
      ...(dado as Parameters<typeof upsertDocumentoFrota>[0]),
      contaId: gate.contaId,
    })
    return Response.json({ ok: true, item })
  } catch (error) {
    return respostaDeErro(error, 'Falha ao gravar.')
  }
}

export async function DELETE(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  const { searchParams } = new URL(request.url)
  const id = searchParams.get('id')
  if (!id) return jsonErro(400, 'Informe o id.')
  try {
    await excluirDocumentoFrota(id, gate.contaId)
    return Response.json({ ok: true })
  } catch (error) {
    return respostaDeErro(error, 'Falha ao excluir.')
  }
}
