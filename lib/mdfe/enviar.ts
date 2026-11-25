import https from 'node:https'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import tls from 'node:tls'
import { gunzipSync, gzipSync, inflateSync } from 'node:zlib'
import { ambienteDoXml, urlsSefaz } from '@/lib/ambiente'
import type { RetornoSefaz } from '@/lib/nfe/tipos'

const ACAO = 'http://www.portalfiscal.inf.br/mdfe/wsdl/MDFeRecepcaoSinc/mdfeRecepcao'
const AUTORIDADES = [...tls.rootCertificates, readFileSync(join(process.cwd(), 'lib/nfe/icp-brasil-v10.pem'), 'utf8')]

export async function enviarMdfe(
  xmlAssinado: string,
  chavePem: string,
  cadeiaPem: string,
  chaveEnviada?: string,
): Promise<RetornoSefaz> {
  const envelope = `<?xml version="1.0" encoding="utf-8"?><soap12:Envelope xmlns:soap12="http://www.w3.org/2003/05/soap-envelope"><soap12:Body><mdfeDadosMsg xmlns="http://www.portalfiscal.inf.br/mdfe/wsdl/MDFeRecepcaoSinc">${compactar(xmlAssinado)}</mdfeDadosMsg></soap12:Body></soap12:Envelope>`
  let resposta: string
  try {
    resposta = await postar(urlsSefaz(ambienteDoXml(xmlAssinado)).mdfeRecepcao, envelope, chavePem, cadeiaPem)
  } catch (error) {
    return { autorizado: false, cStat: '', xMotivo: error instanceof Error ? error.message : 'Não foi possível falar com a SEFAZ.' }
  }

  const chaveEsperada = (chaveEnviada || chaveDoXmlMdfe(xmlAssinado)).replace(/\D/g, '')
  const prot = bloco(resposta, 'protMDFe')
  const infProt = bloco(prot, 'infProt') || bloco(resposta, 'infProt')
  // Só confia em cStat/nProt/dhRecbto/chMDFe de <infProt> — nunca de xMotivo de rejeição
  const cStatInf = texto(infProt, 'cStat')
  const chProt = texto(infProt, 'chMDFe').replace(/\D/g, '')
  const protocoloInf = texto(infProt, 'nProt')
  const dhInf = texto(infProt, 'dhRecbto')
  const xMotivoInf = texto(infProt, 'xMotivo')

  const lido = lerRetorno(resposta)
  const cStat = cStatInf || lido.cStat
  const xMotivo = xMotivoInf || lido.xMotivo
  const autorizado =
    cStat === '100' &&
    Boolean(infProt) &&
    chaveEsperada.length === 44 &&
    chProt === chaveEsperada

  const protocolo = autorizado ? protocoloInf : ''
  const dhRecbto = autorizado ? dhInf : ''
  const xml =
    autorizado && prot
      ? `<mdfeProc xmlns="http://www.portalfiscal.inf.br/mdfe" versao="3.00">${xmlAssinado}${prot}</mdfeProc>`
      : undefined

  if (cStat === '100' && !autorizado) {
    return {
      autorizado: false,
      cStat: '204',
      xMotivo:
        'A SEFAZ devolveu protocolo, mas a chave do <infProt> não confere com o MDF-e enviado. ' +
        'Tratado como duplicidade/inconsistência — o documento local NÃO foi autorizado.',
      protocolo: undefined,
      dhRecbto: undefined,
      xml: undefined,
    }
  }

  return {
    autorizado,
    cStat,
    xMotivo,
    protocolo: protocolo || undefined,
    dhRecbto: dhRecbto || undefined,
    xml,
  }
}

function chaveDoXmlMdfe(xml: string): string {
  const id = (xml.match(/\bId\s*=\s*["']MDFe(\d{44})["']/i) || [])[1] || ''
  if (id) return id
  return (xml.match(/<(?:\w+:)?chMDFe[^>]*>(\d{44})<\/(?:\w+:)?chMDFe>/i) || [])[1] || ''
}

function compactar(xml: string) {
  const documento = xml.startsWith('<?xml') ? xml : `<?xml version="1.0" encoding="UTF-8"?>${xml}`
  return gzipSync(Buffer.from(documento, 'utf8')).toString('base64')
}

function postar(url: string, xml: string, chavePem: string, cadeiaPem: string): Promise<string> {
  const destino = new URL(url)
  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        hostname: destino.hostname,
        path: destino.pathname,
        method: 'POST',
        key: chavePem,
        cert: cadeiaPem,
        ca: AUTORIDADES,
        minVersion: 'TLSv1.2',
        headers: {
          'Content-Type': `application/soap+xml; charset=utf-8; action="${ACAO}"`,
          'Content-Length': Buffer.byteLength(xml),
        },
        timeout: 60_000,
      },
      (res) => {
        const partes: Buffer[] = []
        res.on('data', (parte) => partes.push(parte))
        res.on('end', () => {
          const bruto = Buffer.concat(partes)
          const corpo = descompactar(bruto, res.headers['content-encoding'])
          const lido = lerRetorno(corpo)
          if ((res.statusCode ?? 500) >= 400 && !lido.cStat && !lido.xMotivo) {
            reject(new Error(lido.xMotivo || `A SEFAZ respondeu HTTP ${res.statusCode}.`))
            return
          }
          resolve(corpo)
        })
      },
    )
    req.on('timeout', () => req.destroy(new Error('A SEFAZ não respondeu a tempo.')))
    req.on('error', reject)
    req.write(xml)
    req.end()
  })
}

function lerRetorno(bruto: string) {
  const direto = extrair(bruto)
  const lido = direto.cStat || direto.xMotivo ? direto : extrair(decode(bruto))
  return {
    cStat: lido.cStat,
    xMotivo: lido.xMotivo || trecho(bruto),
    protocolo: lido.protocolo,
    dhRecbto: lido.dhRecbto,
  }
}

function extrair(xml: string) {
  return {
    cStat: texto(xml, 'cStat'),
    xMotivo: texto(xml, 'xMotivo') || texto(xml, 'Text') || texto(xml, 'faultstring'),
    protocolo: texto(xml, 'nProt'),
    dhRecbto: texto(xml, 'dhRecbto'),
  }
}

function textos(xml: string, nome: string) {
  return [...xml.matchAll(new RegExp(`<(?:\\w+:)?${nome}[^>]*>([^<]*)</(?:\\w+:)?${nome}>`, 'g'))].map((item) => decode(item[1] || '').trim())
}

function texto(xml: string, nome: string) {
  return textos(xml, nome).filter(Boolean).at(-1) || ''
}

function descompactar(dados: Buffer, encoding: string | undefined) {
  const tipo = (encoding || '').toLowerCase()
  try {
    if (tipo.includes('gzip')) return gunzipSync(dados).toString('utf8')
    if (tipo.includes('deflate')) return inflateSync(dados).toString('utf8')
  } catch {
    return dados.toString('utf8')
  }
  return dados.toString('utf8')
}

function trecho(xml: string) {
  return xml
    .replace(/<[^>]+>/g, ' ')
    .replace(/[^\x20-\x7E\u00C0-\u00FF]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 300)
}

function decode(valor: string) {
  return valor
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
}

function bloco(xml: string, tag: string) {
  const encontrado = xml.match(new RegExp(`<(?:\\w+:)?${tag}\\b[\\s\\S]*?</(?:\\w+:)?${tag}>`))
  return encontrado?.[0] || ''
}
