import https from 'node:https'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import tls from 'node:tls'
import { ambienteDoXml, nomeAmbiente, urlsSefaz, type Ambiente } from '@/lib/ambiente'
import type { RetornoConsultaProtocolo, RetornoSefaz } from './tipos'

const ACAO = 'http://www.portalfiscal.inf.br/nfe/wsdl/NFeAutorizacao4/nfeAutorizacaoLote'
const ACAO_EVENTO = 'http://www.portalfiscal.inf.br/nfe/wsdl/NFeRecepcaoEvento4/nfeRecepcaoEvento'
const ACAO_INUTILIZACAO = 'http://www.portalfiscal.inf.br/nfe/wsdl/NFeInutilizacao4/nfeInutilizacaoNF'
const ACAO_CONSULTA = 'http://www.portalfiscal.inf.br/nfe/wsdl/NFeConsultaProtocolo4/nfeConsultaNF'
const AUTORIDADES = [...tls.rootCertificates, readFileSync(join(process.cwd(), 'lib/nfe/icp-brasil-v10.pem'), 'utf8')]

export async function enviarLote(nfeAssinada: string, chavePem: string, cadeiaPem: string): Promise<RetornoSefaz> {
  const ambiente = ambienteDoXml(nfeAssinada)
  const idLote = String(Date.now()).slice(-15)
  const enviNFe = `<enviNFe xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00"><idLote>${idLote}</idLote><indSinc>1</indSinc>${nfeAssinada}</enviNFe>`
  const envelope = `<?xml version="1.0" encoding="utf-8"?><soap12:Envelope xmlns:soap12="http://www.w3.org/2003/05/soap-envelope"><soap12:Body><nfeDadosMsg xmlns="http://www.portalfiscal.inf.br/nfe/wsdl/NFeAutorizacao4">${enviNFe}</nfeDadosMsg></soap12:Body></soap12:Envelope>`

  const urls = urlsSefaz(ambiente)
  const tpEmis = (nfeAssinada.match(/<(?:\w+:)?tpEmis>\s*([0-9])\s*<\/(?:\w+:)?tpEmis>/) || [])[1] || '1'
  const urlAutorizacao = tpEmis === '6' ? urls.nfeAutorizacaoSvcAn : urls.nfeAutorizacao
  let resposta: string
  try {
    resposta = await postar(urlAutorizacao, ACAO, envelope, chavePem, cadeiaPem)
  } catch (error) {
    return { autorizado: false, cStat: '', xMotivo: mensagemRede(error, ambiente) }
  }

  const protNFe = bloco(resposta, 'protNFe')
  const infProt = bloco(protNFe, 'infProt') || bloco(resposta, 'infProt')
  // Só autoriza com cStat 100/150 e chNFe do <infProt> igual à NF-e enviada
  const cStatInf = texto(infProt, 'cStat')
  const chProt = texto(infProt, 'chNFe').replace(/\D/g, '')
  const protocoloInf = texto(infProt, 'nProt')
  const dhInf = texto(infProt, 'dhRecbto')
  const xMotivoInf = texto(infProt, 'xMotivo')
  const chaveEnviada = chaveDoXmlNfe(nfeAssinada)

  const stats = textos(resposta, 'cStat')
  const motivos = textos(resposta, 'xMotivo')
  const cStat = cStatInf || stats.at(-1) || ''
  const xMotivo =
    xMotivoInf ||
    motivos.at(-1) ||
    texto(resposta, 'Reason') ||
    texto(resposta, 'faultstring') ||
    'A SEFAZ respondeu sem motivo.'

  const autorizado =
    (cStat === '100' || cStat === '150') &&
    Boolean(infProt) &&
    chaveEnviada.length === 44 &&
    chProt === chaveEnviada

  if ((cStat === '100' || cStat === '150') && !autorizado) {
    return {
      autorizado: false,
      cStat: '204',
      xMotivo:
        'A SEFAZ devolveu protocolo, mas a chave do <infProt> não confere com a NF-e enviada. ' +
        'Tratado como duplicidade/inconsistência — o documento local NÃO foi autorizado.',
    }
  }

  const xml =
    autorizado && protNFe
      ? `<nfeProc xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00">${nfeAssinada}${protNFe}</nfeProc>`
      : undefined

  return {
    autorizado,
    cStat,
    xMotivo,
    protocolo: autorizado ? protocoloInf || undefined : undefined,
    dhRecbto: autorizado ? dhInf || undefined : undefined,
    xml,
  }
}

export async function enviarEvento(
  envEvento: string,
  eventoAssinado: string,
  chavePem: string,
  cadeiaPem: string,
  opcoes?: { ambienteNacional?: boolean },
): Promise<RetornoSefaz> {
  const ambiente = ambienteDoXml(envEvento)
  const urls = urlsSefaz(ambiente)
  const url = opcoes?.ambienteNacional ? urls.nfeEventoAn : urls.nfeEvento
  const envelope = `<?xml version="1.0" encoding="utf-8"?><soap12:Envelope xmlns:soap12="http://www.w3.org/2003/05/soap-envelope"><soap12:Body><nfeDadosMsg xmlns="http://www.portalfiscal.inf.br/nfe/wsdl/NFeRecepcaoEvento4">${envEvento}</nfeDadosMsg></soap12:Body></soap12:Envelope>`
  let resposta: string
  try {
    resposta = await postar(url, ACAO_EVENTO, envelope, chavePem, cadeiaPem)
  } catch (error) {
    return { autorizado: false, cStat: '', xMotivo: mensagemRede(error, ambiente) }
  }

  const cStat = textos(resposta, 'cStat').at(-1) ?? ''
  const xMotivo = textos(resposta, 'xMotivo').at(-1) || texto(resposta, 'Reason') || texto(resposta, 'faultstring') || 'A SEFAZ respondeu sem motivo.'
  const protocolo = texto(resposta, 'nProt')
  const dhRecbto = texto(resposta, 'dhRegEvento') || texto(resposta, 'dhRecbto')
  const registrado = cStat === '135' || cStat === '155'
  const retEvento = bloco(resposta, 'retEvento')
  const xml = registrado && retEvento
    ? `<procEventoNFe xmlns="http://www.portalfiscal.inf.br/nfe" versao="1.00">${eventoAssinado}${retEvento}</procEventoNFe>`
    : undefined
  return { autorizado: registrado, cStat, xMotivo, protocolo: protocolo || undefined, dhRecbto: dhRecbto || undefined, xml }
}

export async function enviarInutilizacao(
  inutAssinado: string,
  chavePem: string,
  cadeiaPem: string,
  ambiente: Ambiente,
): Promise<RetornoSefaz> {
  const envelope = `<?xml version="1.0" encoding="utf-8"?><soap12:Envelope xmlns:soap12="http://www.w3.org/2003/05/soap-envelope"><soap12:Body><nfeDadosMsg xmlns="http://www.portalfiscal.inf.br/nfe/wsdl/NFeInutilizacao4">${inutAssinado}</nfeDadosMsg></soap12:Body></soap12:Envelope>`
  let resposta: string
  try {
    resposta = await postar(urlsSefaz(ambiente).nfeInutilizacao, ACAO_INUTILIZACAO, envelope, chavePem, cadeiaPem)
  } catch (error) {
    return { autorizado: false, cStat: '', xMotivo: mensagemRede(error, ambiente) }
  }
  const cStat = textos(resposta, 'cStat').at(-1) ?? ''
  const xMotivo = textos(resposta, 'xMotivo').at(-1) || texto(resposta, 'Reason') || texto(resposta, 'faultstring') || 'A SEFAZ respondeu sem motivo.'
  const protocolo = texto(resposta, 'nProt')
  const dhRecbto = texto(resposta, 'dhRecbto')
  const ok = cStat === '102'
  const retInut = bloco(resposta, 'retInutNFe') || bloco(resposta, 'infInut')
  const xml = ok && retInut ? `<procInutNFe xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00">${inutAssinado}${retInut}</procInutNFe>` : undefined
  return { autorizado: ok, cStat, xMotivo, protocolo: protocolo || undefined, dhRecbto: dhRecbto || undefined, xml }
}

export async function enviarConsultaProtocolo(
  consSitNFe: string,
  chavePem: string,
  cadeiaPem: string,
  ambiente: Ambiente,
): Promise<RetornoConsultaProtocolo> {
  const envelope = `<?xml version="1.0" encoding="utf-8"?><soap12:Envelope xmlns:soap12="http://www.w3.org/2003/05/soap-envelope"><soap12:Body><nfeDadosMsg xmlns="http://www.portalfiscal.inf.br/nfe/wsdl/NFeConsultaProtocolo4">${consSitNFe}</nfeDadosMsg></soap12:Body></soap12:Envelope>`
  let resposta: string
  try {
    resposta = await postar(urlsSefaz(ambiente).nfeConsulta, ACAO_CONSULTA, envelope, chavePem, cadeiaPem)
  } catch (error) {
    return { autorizado: false, cStat: '', xMotivo: mensagemRede(error, ambiente) }
  }
  const cStat = textos(resposta, 'cStat').at(-1) ?? ''
  const xMotivo = textos(resposta, 'xMotivo').at(-1) || texto(resposta, 'Reason') || texto(resposta, 'faultstring') || 'A SEFAZ respondeu sem motivo.'
  const protocolo = texto(bloco(resposta, 'infProt'), 'nProt') || texto(resposta, 'nProt')
  const dhRecbto = texto(resposta, 'dhRecbto') || texto(resposta, 'dhRegEvento')
  const cancelada = /<(?:\w+:)?tpEvento>\s*110111\s*<\/(?:\w+:)?tpEvento>/.test(resposta) || cStat === '101'
  const situacao =
    cStat === '100' ? 'Autorizada' :
    cStat === '101' ? 'Cancelada' :
    cStat === '110' ? 'Denegada' :
    cStat === '217' ? 'Não encontrada' :
    xMotivo
  return {
    autorizado: cStat === '100',
    cStat,
    xMotivo,
    protocolo: protocolo || undefined,
    dhRecbto: dhRecbto || undefined,
    situacao,
    cancelada,
    xml: resposta.includes('protNFe') ? resposta : undefined,
  }
}

function postar(url: string, acao: string, xml: string, chavePem: string, cadeiaPem: string): Promise<string> {
  const destino = new URL(url)
  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        hostname: destino.hostname,
        path: `${destino.pathname}${destino.search}`,
        method: 'POST',
        key: chavePem,
        cert: cadeiaPem,
        ca: AUTORIDADES,
        minVersion: 'TLSv1.2',
        headers: {
          'Content-Type': `application/soap+xml; charset=utf-8; action="${acao}"`,
          'Content-Length': Buffer.byteLength(xml),
        },
        timeout: 60_000,
      },
      (res) => {
        const partes: Buffer[] = []
        res.on('data', (parte: Buffer) => partes.push(parte))
        res.on('end', () => {
          const corpo = Buffer.concat(partes).toString('utf8')
          if ((res.statusCode ?? 500) >= 400) {
            const motivo = texto(corpo, 'Reason') || texto(corpo, 'faultstring')
            reject(new Error(motivo ? `A SEFAZ respondeu HTTP ${res.statusCode}: ${motivo}` : `A SEFAZ respondeu HTTP ${res.statusCode}.`))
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

function textos(xml: string, nome: string): string[] {
  return [...xml.matchAll(new RegExp(`<(?:\\w+:)?${nome}[^>]*>([^<]*)</(?:\\w+:)?${nome}>`, 'g'))].map((item) =>
    item[1] ? decode(item[1].trim()) : '',
  )
}

function texto(xml: string, nome: string): string {
  return textos(xml, nome).at(-1) ?? ''
}

function bloco(xml: string, nome: string): string {
  const match = xml.match(new RegExp(`<(?:\\w+:)?${nome}\\b[\\s\\S]*?</(?:\\w+:)?${nome}>`))
  return match?.[0] ?? ''
}

function decode(valor: string): string {
  return valor
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
}

function chaveDoXmlNfe(xml: string): string {
  const id = (xml.match(/\bId\s*=\s*["']NFe(\d{44})["']/i) || [])[1] || ''
  if (id) return id
  return (xml.match(/<(?:\w+:)?chNFe[^>]*>(\d{44})<\/(?:\w+:)?chNFe>/i) || [])[1] || ''
}

function mensagemRede(error: unknown, ambiente: ReturnType<typeof ambienteDoXml>): string {
  const lugar = nomeAmbiente(ambiente)
  const textoErro = error instanceof Error ? error.message : ''
  if (/mac verify|password|senha/i.test(textoErro)) return 'A senha do certificado foi recusada na conexão com a SEFAZ.'
  if (/unsupported|digital envelope/i.test(textoErro)) return 'O certificado A1 usa um formato antigo. Exporte o arquivo .pfx de novo e cadastre outra vez.'
  if (/unknown ca|UNABLE_TO_GET_ISSUER_CERT/i.test(textoErro)) return 'A SEFAZ não reconheceu a cadeia do certificado A1. O arquivo precisa trazer os certificados intermediários.'
  if (/bad certificate|handshake failure|certificate required/i.test(textoErro)) return 'A SEFAZ recusou o certificado A1 na conexão. Confira se ele é o do produtor e se está dentro da validade.'
  if (/timeout|tempo|ETIMEDOUT|ECONNRESET|ENOTFOUND|EAI_AGAIN/i.test(textoErro)) return 'A SEFAZ não respondeu. Tente emitir de novo.'
  if (textoErro.startsWith('A SEFAZ')) return textoErro
  const detalhe = textoErro.split('\n')[0]?.trim()
  return detalhe
    ? `Não foi possível conectar à SEFAZ de ${lugar}. ${detalhe}`
    : `Não foi possível conectar à SEFAZ de ${lugar}. Confira a internet e o certificado A1 do produtor.`
}
