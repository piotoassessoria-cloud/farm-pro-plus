import { excluirManutencao, listarManutencoes, upsertManutencao } from '@/lib/persistencia-transportes'
import { jsonErro } from '@/lib/api-resposta'

export async function GET() {
  const manutencoes = await listarManutencoes()
  return Response.json({ manutencoes })
}

export async function POST(request: Request) {
  let dado: Record<string, unknown>
  try {
    dado = (await request.json()) as Record<string, unknown>
  } catch {
    return jsonErro(400, 'JSON inválido.')
  }
  if (!dado?.veiculoId || !dado?.tipo || !dado?.descricao || !dado?.data) {
    return jsonErro(400, 'Informe veículo, tipo, descrição e data.')
  }
  try {
    const item = await upsertManutencao(dado as Parameters<typeof upsertManutencao>[0])
    return Response.json({ ok: true, item })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao gravar.'
    return jsonErro(500, mensagem)
  }
}

export async function DELETE(request: Request) {
  const url = new URL(request.url)
  const id = url.searchParams.get('id')
  if (!id) return jsonErro(400, 'Informe o id da manutenção.')
  try {
    await excluirManutencao(id)
    return Response.json({ ok: true })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao excluir.'
    return jsonErro(500, mensagem)
  }
}
