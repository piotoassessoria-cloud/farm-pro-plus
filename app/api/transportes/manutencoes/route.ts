import { exigirSessao } from '@/lib/auth'
import { excluirManutencao, listarManutencoes, upsertManutencao } from '@/lib/persistencia-transportes'
import { jsonErro, respostaDeErro } from '@/lib/api-resposta'

export async function GET() {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  const manutencoes = await listarManutencoes(gate.contaId)
  return Response.json({ manutencoes })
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
  if (!dado?.veiculoId || !dado?.tipo || !dado?.descricao || !dado?.data) {
    return jsonErro(400, 'Informe veículo, tipo, descrição e data.')
  }
  try {
    const item = await upsertManutencao({
      ...(dado as Parameters<typeof upsertManutencao>[0]),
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
  const url = new URL(request.url)
  const id = url.searchParams.get('id')
  if (!id) return jsonErro(400, 'Informe o id da manutenção.')
  try {
    await excluirManutencao(id, gate.contaId)
    return Response.json({ ok: true })
  } catch (error) {
    return respostaDeErro(error, 'Falha ao excluir.')
  }
}
