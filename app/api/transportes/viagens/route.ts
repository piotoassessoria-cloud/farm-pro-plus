import { listarViagens, upsertViagem } from '@/lib/persistencia-transportes'
import { jsonErro } from '@/lib/api-resposta'

export async function GET() {
  const viagens = await listarViagens()
  return Response.json({ viagens })
}

export async function POST(request: Request) {
  let dado: Record<string, unknown>
  try {
    dado = (await request.json()) as Record<string, unknown>
  } catch {
    return jsonErro(400, 'JSON inválido.')
  }
  if (!dado?.veiculoId || !dado?.origem || !dado?.destino || !dado?.tipoCarga || !dado?.dataSaida) {
    return jsonErro(400, 'Informe veículo, origem, destino, tipo de carga e data de saída.')
  }
  try {
    const item = await upsertViagem(dado as Parameters<typeof upsertViagem>[0])
    return Response.json({ ok: true, item })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao gravar.'
    return jsonErro(500, mensagem)
  }
}
