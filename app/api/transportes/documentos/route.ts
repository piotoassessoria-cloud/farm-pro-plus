import {
  excluirDocumentoFrota,
  listarDocumentosFrota,
  upsertDocumentoFrota,
} from '@/lib/persistencia-transportes'
import { jsonErro } from '@/lib/api-resposta'

export async function GET() {
  const documentos = await listarDocumentosFrota()
  return Response.json({ documentos })
}

export async function POST(request: Request) {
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
    const item = await upsertDocumentoFrota(dado as Parameters<typeof upsertDocumentoFrota>[0])
    return Response.json({ ok: true, item })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao gravar.'
    return jsonErro(500, mensagem)
  }
}

export async function DELETE(request: Request) {
  const { searchParams } = new URL(request.url)
  const id = searchParams.get('id')
  if (!id) return jsonErro(400, 'Informe o id.')
  try {
    await excluirDocumentoFrota(id)
    return Response.json({ ok: true })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao excluir.'
    return jsonErro(500, mensagem)
  }
}
