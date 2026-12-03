import { listarNotas, salvarNotas, upsertNota } from '@/lib/persistencia-sqlite'
import type { NotaFiscalEmitida } from '@/components/nota-fiscal/types'
import { exigirSessao } from '@/lib/auth'
import { jsonErro } from '@/lib/api-resposta'

export async function GET() {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  const itens = await listarNotas(gate.contaId)
  return Response.json(itens)
}

export async function PUT(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  let itens: NotaFiscalEmitida[]
  try {
    itens = (await request.json()) as NotaFiscalEmitida[]
  } catch {
    return jsonErro(400, 'Lista inválida.')
  }
  if (!Array.isArray(itens)) return jsonErro(400, 'Esperava um array.')
  await salvarNotas(itens, gate.contaId)
  return Response.json({ ok: true, total: itens.length })
}

export async function POST(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  let item: NotaFiscalEmitida
  try {
    item = (await request.json()) as NotaFiscalEmitida
  } catch {
    return jsonErro(400, 'Nota inválida.')
  }
  if (!item?.id) return jsonErro(400, 'A nota precisa de id.')
  await upsertNota(item, gate.contaId)
  return Response.json({ ok: true, id: item.id })
}
