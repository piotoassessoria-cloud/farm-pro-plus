import { exigirSessao } from '@/lib/auth'
import {
  excluirDocumentoFrota,
  listarDocumentosFrota,
  upsertDocumentoFrota,
} from '@/lib/persistencia-transportes'

export async function GET() {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  try {
    const documentos = await listarDocumentosFrota(gate.contaId)
    return Response.json({ documentos })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao listar documentos.'
    return Response.json({ ok: false, erro: mensagem }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  let dado: Record<string, unknown>
  try {
    dado = (await request.json()) as Record<string, unknown>
  } catch {
    return Response.json({ ok: false, erro: 'JSON inválido.' }, { status: 400 })
  }
  if ((!dado?.motoristaId && !dado?.motoristaNome) || !dado?.cavaloPlaca) {
    return Response.json({ ok: false, erro: 'Informe motorista e placa do cavalo.' }, { status: 400 })
  }
  try {
    const item = await upsertDocumentoFrota({
      ...(dado as Parameters<typeof upsertDocumentoFrota>[0]),
      contaId: gate.contaId,
    })
    return Response.json({ ok: true, item })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao gravar.'
    return Response.json({ ok: false, erro: mensagem }, { status: 500 })
  }
}

export async function DELETE(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  const { searchParams } = new URL(request.url)
  const id = searchParams.get('id')
  if (!id) return Response.json({ ok: false, erro: 'Informe o id.' }, { status: 400 })
  try {
    await excluirDocumentoFrota(id, gate.contaId)
    return Response.json({ ok: true })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao excluir.'
    return Response.json({ ok: false, erro: mensagem }, { status: 500 })
  }
}
