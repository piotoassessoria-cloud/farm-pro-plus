import { criarPropriedade, listarPropriedades, salvarPropriedades } from '@/lib/persistencia-sqlite'
import type { PropriedadeCadastro } from '@/components/nota-fiscal/types'
import { exigirSessao } from '@/lib/auth'

export async function GET() {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  const itens = await listarPropriedades(gate.contaId)
  return Response.json(itens)
}

export async function PUT(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  let itens: PropriedadeCadastro[]
  try {
    itens = (await request.json()) as PropriedadeCadastro[]
  } catch {
    return Response.json({ erro: 'Lista inválida.' }, { status: 400 })
  }
  if (!Array.isArray(itens)) return Response.json({ erro: 'Esperava um array.' }, { status: 400 })
  await salvarPropriedades(itens, gate.contaId)
  return Response.json({ ok: true, total: itens.length })
}

export async function POST(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  let body: { nome?: string; inscricaoEstadual?: string; municipioUf?: string; areaHa?: number }
  try {
    body = (await request.json()) as typeof body
  } catch {
    return Response.json({ ok: false, erro: 'JSON inválido.' }, { status: 400 })
  }
  try {
    const item = await criarPropriedade(
      {
        nome: String(body.nome || ''),
        inscricaoEstadual: body.inscricaoEstadual,
        municipioUf: body.municipioUf,
        areaHa: body.areaHa,
      },
      gate.contaId,
    )
    return Response.json({ ok: true, item })
  } catch (error) {
    return Response.json(
      { ok: false, erro: error instanceof Error ? error.message : 'Falha ao cadastrar propriedade.' },
      { status: 400 },
    )
  }
}
