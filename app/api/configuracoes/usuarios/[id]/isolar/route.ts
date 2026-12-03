import { NextResponse } from 'next/server'
import { exigirAdmin } from '@/lib/auth'
import { isolarUsuarioEmNovaConta } from '@/lib/migrar-conta'
import { jsonErro, type StatusErroHttp } from '@/lib/api-resposta'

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
    return jsonErro(400, 'Não é possível isolar a própria conta de administrador.')
  }

  try {
    const resultado = await isolarUsuarioEmNovaConta(id, { migrarDados: true })
    return NextResponse.json({ ...resultado, ok: true })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao isolar conta.'
    const status: StatusErroHttp = mensagem.includes('não encontr') ? 404 : 400
    return jsonErro(status, mensagem)
  }
}
