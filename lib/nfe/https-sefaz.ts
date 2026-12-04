import https from 'node:https'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import tls from 'node:tls'

/**
 * Trust store para HTTPS da SEFAZ.
 * Inclui Mozilla + ICP-Brasil v10 + cadeia atual do Ambiente Nacional
 * (AC SERPRO AR46 / GlobalSign Root R46 — fora do bundle Mozilla).
 */
function carregarPem(nome: string): string {
  try {
    return readFileSync(join(process.cwd(), 'lib', 'nfe', nome), 'utf8')
  } catch {
    return ''
  }
}

export const AUTORIDADES_SEFAZ: string[] = [
  ...tls.rootCertificates,
  carregarPem('icp-brasil-v10.pem'),
  carregarPem('ca-sefaz-extras.pem'),
].filter(Boolean)

export type PostSefazOpts = {
  url: string
  /** SOAP Action (SOAP 1.2: Content-Type action=...). */
  acao: string
  xml: string
  /**
   * Chave + cadeia em PEM (extraídas do A1 via node-forge).
   * Evita OpenSSL 3 rejeitar .pfx com cifragem legada (RC2/3DES).
   */
  chavePem: string
  cadeiaPem: string
  timeoutMs?: number
  /**
   * Headers extras/substituídos (ex.: CT-e SOAP 1.1 com SOAPAction).
   * Sempre inclui Content-Length do XML.
   */
  headers?: Record<string, string>
  /** Se false, devolve o corpo mesmo com HTTP >= 400 (caller trata fault). */
  rejeitarHttpErro?: boolean
}

function tlsCliente(opcoes: PostSefazOpts) {
  return {
    key: opcoes.chavePem,
    cert: opcoes.cadeiaPem,
    ca: AUTORIDADES_SEFAZ,
    minVersion: 'TLSv1.2' as const,
  }
}

/**
 * POST SOAP com mTLS (A1) para webservices da SEFAZ.
 * mTLS via PEM (forge) + trust store atualizado (GlobalSign R46 / SERPRO).
 */
export function postarSefaz(opcoes: PostSefazOpts): Promise<string> {
  const destino = new URL(opcoes.url)
  const timeoutMs = opcoes.timeoutMs ?? 60_000
  const rejeitarHttpErro = opcoes.rejeitarHttpErro !== false
  const headersBase: Record<string, string> = {
    'Content-Type': `application/soap+xml; charset=utf-8; action="${opcoes.acao}"`,
    ...(opcoes.headers || {}),
    'Content-Length': String(Buffer.byteLength(opcoes.xml)),
  }
  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        hostname: destino.hostname,
        path: `${destino.pathname}${destino.search}`,
        method: 'POST',
        ...tlsCliente(opcoes),
        headers: headersBase,
        timeout: timeoutMs,
      },
      (res) => {
        const partes: Buffer[] = []
        res.on('data', (parte: Buffer) => partes.push(parte))
        res.on('end', () => {
          const bruto = Buffer.concat(partes)
          const corpo = bruto.toString('utf8')
          if (rejeitarHttpErro && (res.statusCode ?? 500) >= 400) {
            const motivo =
              corpo.match(/<(?:\w+:)?Reason[^>]*>([^<]*)<\/(?:\w+:)?Reason>/)?.[1] ||
              corpo.match(/<(?:\w+:)?faultstring[^>]*>([^<]*)<\/(?:\w+:)?faultstring>/)?.[1]
            reject(
              new Error(
                motivo
                  ? `A SEFAZ respondeu HTTP ${res.statusCode}: ${motivo}`
                  : `A SEFAZ respondeu HTTP ${res.statusCode}.`,
              ),
            )
            return
          }
          resolve(corpo)
        })
      },
    )
    req.on('timeout', () => req.destroy(new Error('A SEFAZ não respondeu a tempo.')))
    req.on('error', reject)
    req.write(opcoes.xml)
    req.end()
  })
}

/** Variante que devolve Buffer (MDF-e pode vir gzip). */
export function postarSefazBuffer(
  opcoes: PostSefazOpts,
): Promise<{ status: number; body: Buffer; encoding?: string }> {
  const destino = new URL(opcoes.url)
  const timeoutMs = opcoes.timeoutMs ?? 60_000
  const headersBase: Record<string, string> = {
    'Content-Type': `application/soap+xml; charset=utf-8; action="${opcoes.acao}"`,
    ...(opcoes.headers || {}),
    'Content-Length': String(Buffer.byteLength(opcoes.xml)),
  }
  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        hostname: destino.hostname,
        path: `${destino.pathname}${destino.search}`,
        method: 'POST',
        ...tlsCliente(opcoes),
        headers: headersBase,
        timeout: timeoutMs,
      },
      (res) => {
        const partes: Buffer[] = []
        res.on('data', (parte: Buffer) => partes.push(parte))
        res.on('end', () => {
          resolve({
            status: res.statusCode ?? 500,
            body: Buffer.concat(partes),
            encoding:
              typeof res.headers['content-encoding'] === 'string'
                ? res.headers['content-encoding']
                : undefined,
          })
        })
      },
    )
    req.on('timeout', () => req.destroy(new Error('A SEFAZ não respondeu a tempo.')))
    req.on('error', reject)
    req.write(opcoes.xml)
    req.end()
  })
}

/** Mensagem amigável para falhas de TLS/rede com a SEFAZ. */
export function mensagemRedeSefaz(error: unknown, lugar: string): string {
  const textoErro = error instanceof Error ? error.message : String(error || '')
  if (/mac verify|password|senha/i.test(textoErro)) {
    return 'A senha do certificado foi recusada na conexão com a SEFAZ.'
  }
  if (/unsupported|digital envelope/i.test(textoErro)) {
    return (
      'Falha ao abrir o A1 neste servidor (algoritmo legado do .pfx). ' +
      'Reinicie o Farm Pro+; se persistir, reexporte o .pfx e cadastre de novo.'
    )
  }
  if (/unable to get local issuer|UNABLE_TO_GET_ISSUER_CERT/i.test(textoErro)) {
    return (
      `Não foi possível validar o certificado SSL da SEFAZ de ${lugar} ` +
      '(cadeia incompleta). Reinicie o servidor após atualizar o Farm Pro+.'
    )
  }
  if (/unknown ca|UNABLE_TO_VERIFY/i.test(textoErro)) {
    return 'A SEFAZ não reconheceu a cadeia do certificado A1. O arquivo .pfx precisa trazer os certificados intermediários.'
  }
  if (/bad certificate|handshake failure|certificate required/i.test(textoErro)) {
    return 'A SEFAZ recusou o certificado A1 na conexão. Confira se ele é do produtor e se está dentro da validade.'
  }
  if (/timeout|tempo|ETIMEDOUT|ECONNRESET|ENOTFOUND|EAI_AGAIN/i.test(textoErro)) {
    return `A SEFAZ de ${lugar} não respondeu.`
  }
  if (textoErro.startsWith('A SEFAZ')) return textoErro
  const detalhe = textoErro.split('\n')[0]?.trim()
  return detalhe
    ? `Não foi possível conectar à SEFAZ de ${lugar}. ${detalhe}`
    : `Não foi possível conectar à SEFAZ de ${lugar}. Confira a internet e o certificado A1 do produtor.`
}
