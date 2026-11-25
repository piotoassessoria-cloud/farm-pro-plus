import { listarProdutos, salvarProdutos } from '@/lib/persistencia-sqlite'
import type { Produto } from '@/components/nota-fiscal/types'
import { exigirSessao } from '@/lib/auth'

export async function GET() {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  const itens = await listarProdutos(gate.contaId)
  return Response.json(itens)
}

export async function PUT(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  let itens: Produto[]
  try {
    itens = (await request.json()) as Produto[]
  } catch {
    return Response.json({ erro: 'Lista inválida.' }, { status: 400 })
  }
  if (!Array.isArray(itens)) return Response.json({ erro: 'Esperava um array.' }, { status: 400 })
  await salvarProdutos(itens, gate.contaId)
  return Response.json({ ok: true, total: itens.length })
}
