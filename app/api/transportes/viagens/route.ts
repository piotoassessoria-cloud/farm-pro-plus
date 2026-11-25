import { exigirSessao } from '@/lib/auth'
import { listarViagens, upsertViagem } from '@/lib/persistencia-transportes'

export async function GET() {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  try {
    const viagens = await listarViagens(gate.contaId)
    return Response.json({ viagens })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao listar viagens.'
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
  if (!dado?.veiculoId || !dado?.origem || !dado?.destino || !dado?.tipoCarga || !dado?.dataSaida) {
    return Response.json(
      { ok: false, erro: 'Informe veículo, origem, destino, tipo de carga e data de saída.' },
      { status: 400 },
    )
  }
  try {
    const item = await upsertViagem({
      ...(dado as Parameters<typeof upsertViagem>[0]),
      contaId: gate.contaId,
    })
    return Response.json({ ok: true, item })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao gravar.'
    return Response.json({ ok: false, erro: mensagem }, { status: 500 })
  }
}
