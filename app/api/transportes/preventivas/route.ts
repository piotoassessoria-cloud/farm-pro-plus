import { exigirSessao } from '@/lib/auth'
import {
  excluirPreventiva,
  listarPreventivas,
  upsertPreventiva,
} from '@/lib/persistencia-transportes'

export async function GET(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  const { searchParams } = new URL(request.url)
  const soAlertas =
    searchParams.get('alerta') === '1' ||
    searchParams.get('soAlertas') === '1' ||
    searchParams.get('soAlertas') === 'true'
  const preventivas = await listarPreventivas({
    contaId: gate.contaId,
    placa: searchParams.get('placa'),
    sistema: searchParams.get('sistema'),
    soAlertas,
  })
  return Response.json({ preventivas })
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
  if (!dado?.data || dado?.hodometro == null || !dado?.placa || !dado?.sistema || !dado?.itemServico) {
    return Response.json(
      { ok: false, erro: 'Informe data, hodômetro, placa, sistema e item/serviço.' },
      { status: 400 },
    )
  }
  try {
    const item = await upsertPreventiva({
      ...(dado as Parameters<typeof upsertPreventiva>[0]),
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
    await excluirPreventiva(id, gate.contaId)
    return Response.json({ ok: true })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao excluir.'
    return Response.json({ ok: false, erro: mensagem }, { status: 500 })
  }
}
