import { listarAbastecimentos, upsertAbastecimento } from '@/lib/persistencia-transportes'
import { jsonErro } from '@/lib/api-resposta'

export async function GET() {
  const abastecimentos = await listarAbastecimentos()
  return Response.json({ abastecimentos })
}

export async function POST(request: Request) {
  let dado: Record<string, unknown>
  try {
    dado = (await request.json()) as Record<string, unknown>
  } catch {
    return jsonErro(400, 'JSON inválido.')
  }
  if (!dado?.veiculoId || !dado?.data || dado?.litros == null || dado?.hodometro == null) {
    return jsonErro(400, 'Informe veículo, data, litros e hodômetro.')
  }
  try {
    const item = await upsertAbastecimento(dado as Parameters<typeof upsertAbastecimento>[0])
    return Response.json({ ok: true, item })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao gravar.'
    return jsonErro(500, mensagem)
  }
}
