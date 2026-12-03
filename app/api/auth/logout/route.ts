import { NextResponse } from 'next/server'
import { limparCookieSessao } from '@/lib/auth'
import { jsonErro } from '@/lib/api-resposta'

export async function POST(request: Request) {
  try {
    await limparCookieSessao(request)
    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('[auth/logout]', error)
    return jsonErro(500, 'Falha ao sair.')
  }
}
