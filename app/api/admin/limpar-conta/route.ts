import { exigirAdmin } from '@/lib/auth'
import { purgarContaPorEmailOuId } from '@/lib/limpar-conta'

/**
 * ADMIN: limpa dados de uma conta e remove utilizador + Conta (exceto default).
 * Body: { email?: string, contaId?: string, removerUsuario?: boolean }
 */
export async function POST(request: Request) {
  const gate = await exigirAdmin()
  if (!gate.ok) return gate.response

  let corpo: { email?: string; contaId?: string; removerUsuario?: boolean }
  try {
    corpo = (await request.json()) as {
      email?: string
      contaId?: string
      removerUsuario?: boolean
    }
  } catch {
    return Response.json({ ok: false, erro: 'JSON inválido.' }, { status: 400 })
  }

  if (!corpo.email && !corpo.contaId) {
    return Response.json(
      { ok: false, erro: 'Informe email ou contaId.' },
      { status: 400 },
    )
  }

  try {
    const resultado = await purgarContaPorEmailOuId({
      email: corpo.email,
      contaId: corpo.contaId,
      removerUsuario: corpo.removerUsuario !== false,
    })
    return Response.json({
      ok: true,
      mensagem: `Conta limpa${resultado.usuarioRemovido ? ' e utilizador removido' : ''}. Pode recriar do zero.`,
      ...resultado,
    })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao limpar conta.'
    const status = mensagem.includes('não encontrado') ? 404 : 500
    return Response.json({ ok: false, erro: mensagem }, { status })
  }
}
