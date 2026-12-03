import { exigirAdmin } from '@/lib/auth'
import { purgarContaPorEmailOuId } from '@/lib/limpar-conta'
import { jsonErro, respostaDeErro } from '@/lib/api-resposta'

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
    return jsonErro(400, 'JSON inválido.')
  }

  if (!corpo.email && !corpo.contaId) {
    return jsonErro(400, 'Informe email ou contaId.')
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
    const msg = error instanceof Error ? error.message : ''
    if (msg.includes('não encontrado')) {
      return jsonErro(404, msg || 'Falha ao limpar conta.')
    }
    return respostaDeErro(error, 'Falha ao limpar conta.')
  }
}
