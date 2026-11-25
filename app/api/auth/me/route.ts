import { NextResponse } from 'next/server'
import { listarContasParaAdmin, usuarioDaSessao } from '@/lib/auth'

export async function GET() {
  try {
    const usuario = await usuarioDaSessao()
    if (!usuario) {
      return NextResponse.json({ ok: true, usuario: null }, { status: 200 })
    }
    const contas =
      usuario.funcao === 'ADMIN' ? await listarContasParaAdmin() : undefined

    // Primeiro acesso autenticado do dia: dispara backup se ainda não houver snapshot hoje.
    void import('@/lib/backup/garantir-diario')
      .then(({ garantirBackupDiario }) => garantirBackupDiario())
      .catch(() => {})

    return NextResponse.json({
      ok: true,
      usuario,
      contas,
      contaId: usuario.contaId,
      contaHomeId: usuario.contaHomeId || usuario.contaId,
    })
  } catch (error) {
    console.error('[auth/me]', error)
    return NextResponse.json({ ok: false, usuario: null, erro: 'Falha ao ler sessão.' }, { status: 500 })
  }
}
