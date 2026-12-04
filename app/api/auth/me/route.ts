import { NextResponse } from 'next/server'
import { listarContasParaAdmin, usuarioDaSessao } from '@/lib/auth'
import { jsonErro } from '@/lib/api-resposta'

export async function GET() {
  try {
    const usuario = await usuarioDaSessao()
    if (!usuario) {
      return NextResponse.json({ ok: true, usuario: null, contas: [] }, { status: 200 })
    }
    // ADMIN: lista TODAS as contas (para seletor / “Operando:”) sem filtrar pelo contaId ativo.
    // Demais perfis: não precisam da lista — isolamento operacional segue pelo contaId da sessão.
    const contas =
      usuario.funcao === 'ADMIN' ? await listarContasParaAdmin() : []
    return NextResponse.json({ ok: true, usuario, contas })
  } catch (error) {
    console.error('[auth/me]', error)
    return jsonErro(500, 'Falha ao ler sessão.', { usuario: null, contas: [] })
  }
}
