import { exigirSessao } from '@/lib/auth'
import { excluirVeiculo, listarVeiculos, upsertVeiculo } from '@/lib/persistencia-transportes'
import { jsonErro } from '@/lib/api-resposta'

export async function GET() {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  const veiculos = await listarVeiculos(gate.contaId)
  return Response.json({ veiculos })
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
  if (!dado?.placa || !dado?.tipo) {
    return jsonErro(400, 'Informe placa e tipo.')
  }
  try {
    const item = await upsertVeiculo({
      ...(dado as Parameters<typeof upsertVeiculo>[0]),
      contaId: gate.contaId,
      modelo: String(dado.modelo || 'Veículo'),
      marca: String(dado.marca || 'Frota'),
      mdfeJson:
        dado.mdfeJson == null
          ? dado.mdfeJson
          : typeof dado.mdfeJson === 'string'
            ? dado.mdfeJson
            : JSON.stringify(dado.mdfeJson),
    })
    return Response.json({ ok: true, item })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao gravar.'
    return jsonErro(500, mensagem)
  }
}

export async function DELETE(request: Request) {
  const url = new URL(request.url)
  const id = url.searchParams.get('id')
  if (!id) return jsonErro(400, 'Informe o id do veículo.')
  try {
    await excluirVeiculo(id)
    return Response.json({ ok: true })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao excluir.'
    return jsonErro(500, mensagem)
  }
}
