import { NextResponse } from 'next/server'
import { exigirAdmin } from '@/lib/auth'
import { isolarUsuarioEmNovaConta } from '@/lib/migrar-conta'

type Ctx = { params: Promise<{ id: string }> }

/**
 * ADMIN: coloca o utilizador numa Conta isolada e migra os dados da fazenda
 * (quando ainda estava na conta default compartilhada).
 */
export async function POST(_request: Request, ctx: Ctx) {
  const gate = await exigirAdmin()
  if (!gate.ok) return gate.response

  const { id } = await ctx.params
  if (id === gate.usuario.id) {
    return NextResponse.json(
      { ok: false, erro: 'Não é possível isolar a própria conta de administrador.' },
      { status: 400 },
    )
  }

  try {
    const resultado = await isolarUsuarioEmNovaConta(id, { migrarDados: true })
    return NextResponse.json({ ...resultado, ok: true })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao isolar conta.'
    const status = mensagem.includes('não encontr') ? 404 : 400
    return NextResponse.json({ ok: false, erro: mensagem }, { status })
  }
}
