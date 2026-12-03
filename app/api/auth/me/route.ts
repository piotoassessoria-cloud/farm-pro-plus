import { NextResponse } from 'next/server'
import { usuarioDaSessao } from '@/lib/auth'
import { jsonErro } from '@/lib/api-resposta'

export async function GET() {
  try {
    const usuario = await usuarioDaSessao()
    if (!usuario) {
      return NextResponse.json({ ok: true, usuario: null }, { status: 200 })
    }
    return NextResponse.json({ ok: true, usuario })
  } catch (error) {
    console.error('[auth/me]', error)
    return jsonErro(500, 'Falha ao ler sessão.', { usuario: null })
  }
}
