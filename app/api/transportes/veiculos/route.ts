import { exigirSessao } from '@/lib/auth'
import { excluirVeiculo, listarVeiculos, upsertVeiculo } from '@/lib/persistencia-transportes'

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
    return Response.json({ ok: false, erro: 'JSON inválido.' }, { status: 400 })
  }
  if (!dado?.placa || !dado?.tipo) {
    return Response.json({ ok: false, erro: 'Informe placa e tipo.' }, { status: 400 })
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
    return Response.json({ ok: false, erro: mensagem }, { status: 500 })
  }
}

export async function DELETE(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  const url = new URL(request.url)
  const id = url.searchParams.get('id')
  if (!id) return Response.json({ ok: false, erro: 'Informe o id do veículo.' }, { status: 400 })
  try {
    await excluirVeiculo(id, gate.contaId)
    return Response.json({ ok: true })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao excluir.'
    return Response.json({ ok: false, erro: mensagem }, { status: 500 })
  }
}
