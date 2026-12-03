import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import {
  SESSION_COOKIE,
  SESSION_COOKIE_LEGACY,
  origemPublicaDeHeaders,
  verificarSessao,
} from '@/lib/auth-session'

const PUBLICOS = new Set(['/login', '/api/auth/login', '/api/auth/me', '/api/auth/logout'])

/** Monta URL absoluta usando a origem pública (HTTPS do tunnel/proxy). */
function urlPublica(request: NextRequest, pathname: string) {
  const origem =
    origemPublicaDeHeaders(request.headers, request.nextUrl.origin) || request.nextUrl.origin
  return new URL(pathname, origem)
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl

  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/favicon') ||
    pathname.startsWith('/uploads') ||
    /\.[a-zA-Z0-9]+$/.test(pathname)
  ) {
    return NextResponse.next()
  }

  const token =
    request.cookies.get(SESSION_COOKIE)?.value ||
    request.cookies.get(SESSION_COOKIE_LEGACY)?.value
  const sessao = await verificarSessao(token)
  const autenticado = Boolean(sessao)

  if (pathname === '/login') {
    if (autenticado) {
      return NextResponse.redirect(urlPublica(request, '/'))
    }
    return NextResponse.next()
  }

  if (PUBLICOS.has(pathname) || pathname.startsWith('/api/auth/')) {
    return NextResponse.next()
  }

  if (!autenticado) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ ok: false, erro: 'Não autenticado.' }, { status: 401 })
    }
    const login = urlPublica(request, '/login')
    login.searchParams.set('next', pathname)
    return NextResponse.redirect(login)
  }

  return NextResponse.next()
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)'],
}
