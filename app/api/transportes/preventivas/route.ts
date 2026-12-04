import { exigirSessao } from '@/lib/auth'
import {
  excluirPreventiva,
  listarPreventivas,
  upsertPreventiva,
} from '@/lib/persistencia-transportes'
import { jsonErro, respostaDeErro } from '@/lib/api-resposta'

export async function GET(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  const { searchParams } = new URL(request.url)
  const preventivas = await listarPreventivas({
    contaId: gate.contaId,
    placa: searchParams.get('placa'),
    sistema: searchParams.get('sistema'),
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
    return jsonErro(400, 'JSON inválido.')
  }
  if (!dado?.data || dado?.hodometro == null || !dado?.placa || !dado?.sistema || !dado?.itemServico) {
    return jsonErro(400, 'Informe data, hodômetro, placa, sistema e item/serviço.')
  }
  try {
    const item = await upsertPreventiva({
      ...(dado as Parameters<typeof upsertPreventiva>[0]),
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
    await excluirPreventiva(id, gate.contaId)
    return Response.json({ ok: true })
  } catch (error) {
    return respostaDeErro(error, 'Falha ao excluir.')
  }
}
