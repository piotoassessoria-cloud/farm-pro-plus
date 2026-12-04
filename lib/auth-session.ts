/** Assinatura de sessão (Edge + Node) — cookie `farmpro_session`. */

export const SESSION_COOKIE = 'farmpro_session'
/** Cookie de sessão legado (pré-rebrand) — lido uma vez e migrado para `SESSION_COOKIE`. */
export const SESSION_COOKIE_LEGACY = 'agronota_session'
export const SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 14 // 14 dias

export type SessionPayload = {
  sub: string
  email: string
  nome: string
  funcao: string
  /** Conta “casa” do utilizador (gravação no login). */
  contaId: string
  /**
   * Override de contexto (ADMIN): fazenda/conta ativa para filtrar dados
   * sem alterar o vínculo permanente do utilizador.
   */
  contaAtivaId?: string
  exp: number
}

/** Primeiro valor de cabeçalho com lista (ex.: `https, http`). */
export function primeiroHeader(valor: string | null | undefined) {
  if (!valor) return ''
  return valor.split(',')[0]?.trim() || ''
}

/**
 * Origem pública vista pelo navegador (Cloudflare Tunnel / proxy reverso).
 * Usa `x-forwarded-proto` + `x-forwarded-host` (ou `host`).
 */
export function origemPublicaDeHeaders(
  headers: Headers,
  fallbackOrigin?: string,
): string {
  const proto = primeiroHeader(headers.get('x-forwarded-proto')).toLowerCase()
  const host =
    primeiroHeader(headers.get('x-forwarded-host')) ||
    primeiroHeader(headers.get('host'))
  if (proto && host && (proto === 'http' || proto === 'https')) {
    return `${proto}://${host}`
  }
  if (fallbackOrigin) return fallbackOrigin
  if (host) {
    const secureHint = cookieSecureDeHeaders(headers)
    return `${secureHint ? 'https' : 'http'}://${host}`
  }
  return fallbackOrigin || ''
}

/** Host local / rede privada: cookie Secure quebraria login em `npm run start` via HTTP. */
export function ehHostLocalHttp(hostBruto: string): boolean {
  const host = hostBruto.toLowerCase().split(',')[0]?.trim() || ''
  if (!host) return false
  const hostname = host.replace(/^\[|\]$/g, '').split(':')[0] || ''
  if (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '::1' ||
    hostname === '0.0.0.0'
  ) {
    return true
  }
  // RFC1918 / link-local — acesso pela URL Network do Next em HTTP
  if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(hostname)) return true
  if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(hostname)) return true
  if (/^172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}$/.test(hostname)) return true
  if (/^169\.254\.\d{1,3}\.\d{1,3}$/.test(hostname)) return true
  return false
}

/**
 * Cookie `Secure`: ativo em HTTPS público (tunnel/proxy);
 * desativado em localhost / LAN HTTP. Respeita COOKIE_SECURE=true|false.
 */
export function cookieSecureDeHeaders(headers?: Headers | null): boolean {
  const env = process.env.COOKIE_SECURE?.trim().toLowerCase()
  if (env === 'true' || env === '1') return true
  if (env === 'false' || env === '0') return false

  if (headers) {
    const host = (
      primeiroHeader(headers.get('x-forwarded-host')) ||
      primeiroHeader(headers.get('host'))
    ).toLowerCase()
    // Sempre libera HTTP local/LAN, mesmo com NODE_ENV=production (`next start`).
    if (ehHostLocalHttp(host)) return false

    const proto = primeiroHeader(headers.get('x-forwarded-proto')).toLowerCase()
    if (proto === 'https') return true
    if (proto === 'http') return false
  }

  return process.env.NODE_ENV === 'production'
}

export function opcoesCookieSessao(headers?: Headers | null, maxAge = SESSION_MAX_AGE_SEC) {
  return {
    httpOnly: true,
    secure: cookieSecureDeHeaders(headers),
    sameSite: 'lax' as const,
    path: '/',
    maxAge,
  }
}

function authSecret() {
  return process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET || 'farmpro-dev-secret-change-me'
}

function toBase64Url(bytes: ArrayBuffer | Uint8Array) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  let bin = ''
  for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]!)
  const b64 = typeof btoa === 'function' ? btoa(bin) : Buffer.from(arr).toString('base64')
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(value: string) {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/')
  const pad = padded.length % 4 === 0 ? '' : '='.repeat(4 - (padded.length % 4))
  const b64 = padded + pad
  if (typeof atob === 'function') {
    const bin = atob(b64)
    const out = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
    return out
  }
  return new Uint8Array(Buffer.from(b64, 'base64'))
}

async function hmacKey() {
  const enc = new TextEncoder()
  return crypto.subtle.importKey(
    'raw',
    enc.encode(authSecret()),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  )
}

export async function assinarSessao(payload: Omit<SessionPayload, 'exp'>, maxAgeSec = SESSION_MAX_AGE_SEC) {
  const full: SessionPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + maxAgeSec,
  }
  const corpo = toBase64Url(new TextEncoder().encode(JSON.stringify(full)))
  const key = await hmacKey()
  const sig = toBase64Url(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(corpo)))
  return `${corpo}.${sig}`
}

export async function verificarSessao(token: string | undefined | null): Promise<SessionPayload | null> {
  if (!token || !token.includes('.')) return null
  const [corpo, sig] = token.split('.')
  if (!corpo || !sig) return null
  try {
    const key = await hmacKey()
    const ok = await crypto.subtle.verify(
      'HMAC',
      key,
      fromBase64Url(sig),
      new TextEncoder().encode(corpo),
    )
    if (!ok) return null
    const json = new TextDecoder().decode(fromBase64Url(corpo))
    const payload = JSON.parse(json) as SessionPayload
    if (!payload?.sub || !payload.email || !payload.exp) return null
    if (payload.exp < Math.floor(Date.now() / 1000)) return null
    if (!payload.contaId) payload.contaId = 'default'
    return payload
  } catch {
    return null
  }
}
