import { NextResponse } from 'next/server'
import { definirContaAtivaNaSessao } from '@/lib/auth'
import { jsonErro } from '@/lib/api-resposta'

/**
 * Alterna a conta/fazenda ativa na sessão do ADMIN.
 * Body: `{ contaId: string | null }` — null ou "default" volta à conta casa.
 */
export async function POST(request: Request) {
  let corpo: { contaId?: string | null }
  try {
    corpo = (await request.json()) as { contaId?: string | null }
  } catch {
    return jsonErro(400, 'JSON inválido.')
  }

  const resultado = await definirContaAtivaNaSessao(
    corpo.contaId == null ? null : String(corpo.contaId),
    request,
  )
  if (!resultado.ok) return resultado.response

  return NextResponse.json({
    ok: true,
    usuario: resultado.usuario,
    contaId: resultado.contaId,
    contaHomeId: resultado.contaHomeId,
  })
}
