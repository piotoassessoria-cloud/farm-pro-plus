import { exigirSessao } from '@/lib/auth'
import { listarAbastecimentos, upsertAbastecimento } from '@/lib/persistencia-transportes'

export async function GET() {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  try {
    const abastecimentos = await listarAbastecimentos(gate.contaId)
    return Response.json({ abastecimentos })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao listar abastecimentos.'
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
  if (!dado?.veiculoId || !dado?.data || dado?.litros == null || dado?.hodometro == null) {
    return Response.json({ ok: false, erro: 'Informe veículo, data, litros e hodômetro.' }, { status: 400 })
  }
  try {
    const item = await upsertAbastecimento({
      ...(dado as Parameters<typeof upsertAbastecimento>[0]),
      contaId: gate.contaId,
    })
    return Response.json({ ok: true, item })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao gravar.'
    return Response.json({ ok: false, erro: mensagem }, { status: 500 })
  }
}
