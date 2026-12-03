import {
  excluirPreventiva,
  listarPreventivas,
  upsertPreventiva,
} from '@/lib/persistencia-transportes'
import { jsonErro } from '@/lib/api-resposta'

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const preventivas = await listarPreventivas({
    placa: searchParams.get('placa'),
    sistema: searchParams.get('sistema'),
  })
  return Response.json({ preventivas })
}

export async function POST(request: Request) {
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
    const item = await upsertPreventiva(dado as Parameters<typeof upsertPreventiva>[0])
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
    await excluirPreventiva(id)
    return Response.json({ ok: true })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao excluir.'
    return jsonErro(500, mensagem)
  }
}
