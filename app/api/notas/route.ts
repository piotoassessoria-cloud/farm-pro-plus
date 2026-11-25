import { listarNotas, salvarNotas, upsertNota } from '@/lib/persistencia-sqlite'
import type { NotaFiscalEmitida } from '@/components/nota-fiscal/types'
import { exigirSessao } from '@/lib/auth'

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
    return Response.json({ erro: 'Lista inválida.' }, { status: 400 })
  }
  if (!Array.isArray(itens)) return Response.json({ erro: 'Esperava um array.' }, { status: 400 })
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
    return Response.json({ erro: 'Nota inválida.' }, { status: 400 })
  }
  if (!item?.id) return Response.json({ erro: 'A nota precisa de id.' }, { status: 400 })
  await upsertNota(item, gate.contaId)
  return Response.json({ ok: true, id: item.id })
}
