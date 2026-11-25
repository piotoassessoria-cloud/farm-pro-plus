import { NextResponse } from 'next/server'
import { limparCookieSessao } from '@/lib/auth'

export async function POST(request: Request) {
  try {
    await limparCookieSessao(request)
    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('[auth/logout]', error)
    return NextResponse.json({ ok: false, erro: 'Falha ao sair.' }, { status: 500 })
  }
}
