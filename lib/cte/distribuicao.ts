import https from 'node:https'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import tls from 'node:tls'
import { gunzipSync } from 'node:zlib'
import { nomeAmbiente, tpAmbDe, type Ambiente } from '@/lib/ambiente'
import { abrirCertificado, certificadoConfere, traduzirErroCertificado } from '@/lib/nfe/certificado'
import { CSTAT_CTE_XML_BLOQUEADO, MSG_CTE_XML_BLOQUEADO } from '@/lib/cte/constantes'
import { ehXmlCte } from '@/lib/cte/xml-leitura'
import { prisma } from '@/lib/db'

export { CSTAT_CTE_XML_BLOQUEADO, MSG_CTE_XML_BLOQUEADO }

const ACAO = 'http://www.portalfiscal.inf.br/cte/wsdl/CTeDistribuicaoDFe/cteDistDFeInteresse'
const AUTORIDADES = [...tls.rootCertificates, readFileSync(join(process.cwd(), 'lib/nfe/icp-brasil-v10.pem'), 'utf8')]
/** Lotes por chamada — evita timeout/656; usuário pode repetir. */
const MAX_LOTES = 10

const CODIGO_UF: Record<string, string> = {
  AC: '12', AL: '27', AP: '16', AM: '13', BA: '29', CE: '23', DF: '53', ES: '32', GO: '52',
  MA: '21', MT: '51', MS: '50', MG: '31', PA: '15', PB: '25', PR: '41', PE: '26', PI: '22',
  RJ: '33', RN: '24', RS: '43', RO: '11', RR: '14', SC: '42', SP: '35', SE: '28', TO: '17',
}

export const URL_CTE_DIST_PRODUCAO =
  'https://www1.cte.fazenda.gov.br/CTeDistribuicaoDFe/CTeDistribuicaoDFe.asmx'
export const URL_CTE_DIST_HOMOLOGACAO =
  'https://hom1.cte.fazenda.gov.br/CTeDistribuicaoDFe/CTeDistribuicaoDFe.asmx'

export type PedidoDistribuicaoCte = {
  certificadoPfx: string
  certificadoSenha: string
  documento: string
  uf?: string
  /** Chave 44 dígitos buscada após sync distNSU. */
  chave: string
  contaId: string
  ambiente?: Ambiente
}

export type DocumentoCteDist = {
  nsu: string
  chave: string
  xml: string
  resumo: boolean
}

export type RetornoDistribuicaoCte = {
  ok: boolean
  cStat: string
  xMotivo: string
  documentos: DocumentoCteDist[]
  /** CT-e com a chave pedida entre os docs deste sync. */
  chaveEncontrada: boolean
  /** true quando a chave não veio na DistDFe (produtor sem vínculo / autXML). */
  xmlBloqueado: boolean
  mensagemBloqueio?: string
  ultNSU?: string
  maxNSU?: string
  lotes?: number
}

export function modeloDaChave(chave: string): '55' | '57' | '58' | '' {
  const c = chave.replace(/\D/g, '')
  if (c.length !== 44) return ''
  const modelo = c.slice(20, 22)
  if (modelo === '55' || modelo === '57' || modelo === '58') return modelo
  return ''
}

/**
 * CTeDistribuicaoDFe via `<distNSU>` (schema oficial — sem consChCTe).
 * Sincroniza até 10 lotes, importa todos os procCTe e verifica se a chave pedida veio.
 */
export async function consultarCtePorChave(pedido: PedidoDistribuicaoCte): Promise<RetornoDistribuicaoCte> {
  const ambiente: Ambiente = pedido.ambiente === 'homologacao' ? 'homologacao' : 'producao'
  const vazio = (motivo: string, cStat = '', xmlBloqueado = false): RetornoDistribuicaoCte => ({
    ok: false,
    cStat,
    xMotivo: motivo,
    documentos: [],
    chaveEncontrada: false,
    xmlBloqueado,
    mensagemBloqueio: xmlBloqueado ? MSG_CTE_XML_BLOQUEADO : undefined,
  })

  try {
    if (!pedido.certificadoPfx || !pedido.certificadoSenha) {
      return vazio('Cadastre o certificado A1 e a senha do produtor antes de buscar o CT-e.')
    }
    const documentoBruto = pedido.documento.replace(/\D/g, '')
    if (documentoBruto.length !== 11 && documentoBruto.length !== 14) {
      return vazio('O CPF/CNPJ do produtor está incompleto.')
    }
    const documento =
      documentoBruto.length === 14
        ? documentoBruto.padStart(14, '0')
        : documentoBruto.padStart(11, '0')
    const chave = pedido.chave.replace(/\D/g, '')
    if (chave.length !== 44 || modeloDaChave(chave) !== '57') {
      return vazio('Informe uma chave de CT-e (modelo 57) com 44 dígitos.')
    }

    const certificado = abrirCertificado(pedido.certificadoPfx, pedido.certificadoSenha)
    if (!certificadoConfere(certificado.certificadoPem, documentoBruto)) {
      return vazio('O certificado A1 não é do CPF/CNPJ do produtor.')
    }

    const cUFAutor = codigoIbgeUf(pedido.uf)
    if (!/^\d{2}$/.test(cUFAutor)) {
      return vazio(`cUFAutor inválido para a UF do produtor (${pedido.uf || '—'}).`)
    }

    const ambienteCursor = ambienteCursorCte(ambiente)
    const cursor = await lerCursorCte(pedido.contaId, documento, ambienteCursor)
    let ultNSU = nsu(cursor?.ultNSU || '')
    let maxNSU = nsu(cursor?.maxNSU || '')
    const documentos: DocumentoCteDist[] = []
    let ultimoCStat = ''
    let ultimoMotivo = ''
    let lotes = 0

    for (let i = 0; i < MAX_LOTES; i++) {
      const { resposta, distDFeInt, envelope } = await postarDistNsu({
        ambiente,
        documento,
        cUFAutor,
        ultNSU,
        chavePem: certificado.chavePem,
        cadeiaPem: certificado.cadeiaPem,
      })

      const cStat = texto(resposta, 'cStat')
      const xMotivo =
        texto(resposta, 'xMotivo') ||
        motivoSoapFault(resposta) ||
        'A SEFAZ respondeu sem motivo.'
      ultimoCStat = cStat
      ultimoMotivo = xMotivo

      if (cStat === '215') {
        console.error('[cte/distribuicao] cStat 215 — Falha no esquema. distDFeInt:', distDFeInt)
        console.error('[cte/distribuicao] envelope:', envelope)
        return vazio(`${xMotivo} (cStat 215)`, '215')
      }

      if (cStat === '656') {
        await gravarCursorCte({
          contaId: pedido.contaId,
          documento,
          ambiente: ambienteCursor,
          ultNSU,
          maxNSU,
          cStat,
        })
        return {
          ok: false,
          cStat,
          xMotivo,
          documentos,
          chaveEncontrada: documentos.some((d) => d.chave === chave),
          xmlBloqueado: false,
          ultNSU,
          maxNSU,
          lotes,
        }
      }

      const respUlt = nsu(texto(resposta, 'ultNSU') || ultNSU)
      const respMaxLido = nsu(texto(resposta, 'maxNSU') || '')
      // maxNSU zerado (comum em 656) não pode apagar o maior NSU já conhecido.
      const respMax =
        Number(respMaxLido) > 0
          ? respMaxLido
          : nsu(String(Math.max(Number(maxNSU) || 0, Number(respUlt) || 0)))
      ultNSU = respUlt
      maxNSU = nsu(String(Math.max(Number(maxNSU) || 0, Number(respMax) || 0, Number(respUlt) || 0)))

      if (cStat === '138') {
        lotes += 1
        documentos.push(...lerDocumentosCte(resposta))
        await gravarCursorCte({
          contaId: pedido.contaId,
          documento,
          ambiente: ambienteCursor,
          ultNSU,
          maxNSU,
          cStat,
        })
        if (Number(ultNSU) >= Number(maxNSU)) break
        continue
      }

      // 137 = nenhum documento localizado neste NSU
      await gravarCursorCte({
        contaId: pedido.contaId,
        documento,
        ambiente: ambienteCursor,
        ultNSU,
        maxNSU,
        cStat,
      })
      break
    }

    const chaveEncontrada = documentos.some((d) => d.chave === chave)
    if (chaveEncontrada) {
      return {
        ok: true,
        cStat: ultimoCStat || '138',
        xMotivo: ultimoMotivo || 'Documento localizado.',
        documentos,
        chaveEncontrada: true,
        xmlBloqueado: false,
        ultNSU,
        maxNSU,
        lotes,
      }
    }

    // Sync ok, mas a chave pedida não veio — produtor sem vínculo no CT-e de terceiros
    return {
      ok: documentos.length > 0,
      cStat: ultimoCStat || '137',
      xMotivo:
        ultimoMotivo ||
        'CT-e sincronizados, mas a chave informada não está na DistDFe deste certificado.',
      documentos,
      chaveEncontrada: false,
      xmlBloqueado: true,
      mensagemBloqueio: MSG_CTE_XML_BLOQUEADO,
      ultNSU,
      maxNSU,
      lotes,
    }
  } catch (error) {
    const traduzido = traduzirErroCertificado(error, { nomeProdutor: pedido.documento })
    if (/Senha do certificado|expirou|TLS\/SSL|Cadastre o certificado|não corresponde/i.test(traduzido)) {
      return vazio(traduzido)
    }
    return vazio(mensagemRede(error, ambiente))
  }
}

/** Converte UF (PA) ou código já numérico em cUF IBGE de 2 dígitos — nunca sigla. */
export function codigoIbgeUf(ufOuCodigo?: string | null): string {
  const raw = String(ufOuCodigo || 'PA').trim().toUpperCase()
  if (/^\d{2}$/.test(raw)) return raw
  const deMapa = CODIGO_UF[raw]
  if (deMapa) return deMapa
  return '15'
}

function ambienteCursorCte(ambiente: Ambiente): string {
  return ambiente === 'homologacao' ? 'cte:homologacao' : 'cte:producao'
}

async function lerCursorCte(contaId: string, documento: string, ambiente: string) {
  return prisma.dfeNsuCursor.findUnique({
    where: { contaId_documento_ambiente: { contaId, documento, ambiente } },
  })
}

async function gravarCursorCte(dado: {
  contaId: string
  documento: string
  ambiente: string
  ultNSU: string
  maxNSU: string
  cStat: string
}) {
  return prisma.dfeNsuCursor.upsert({
    where: {
      contaId_documento_ambiente: {
        contaId: dado.contaId,
        documento: dado.documento,
        ambiente: dado.ambiente,
      },
    },
    create: {
      contaId: dado.contaId,
      documento: dado.documento,
      ambiente: dado.ambiente,
      ultNSU: nsu(dado.ultNSU),
      maxNSU: nsu(dado.maxNSU),
      cStat: dado.cStat,
      consultadoEm: new Date(),
    },
    update: {
      ultNSU: nsu(dado.ultNSU),
      maxNSU: nsu(dado.maxNSU),
      cStat: dado.cStat,
      consultadoEm: new Date(),
    },
  })
}

async function postarDistNsu(dado: {
  ambiente: Ambiente
  documento: string
  cUFAutor: string
  ultNSU: string
  chavePem: string
  cadeiaPem: string
}) {
  const tagDocumento = dado.documento.length === 14 ? 'CNPJ' : 'CPF'
  const tpAmb = tpAmbDe(dado.ambiente)
  const ult = nsu(dado.ultNSU)
  const distDFeInt =
    `<distDFeInt versao="1.00" xmlns="http://www.portalfiscal.inf.br/cte">` +
    `<tpAmb>${tpAmb}</tpAmb>` +
    `<cUFAutor>${dado.cUFAutor}</cUFAutor>` +
    `<${tagDocumento}>${dado.documento}</${tagDocumento}>` +
    `<distNSU><ultNSU>${ult}</ultNSU></distNSU>` +
    `</distDFeInt>`
  const envelope =
    `<?xml version="1.0" encoding="utf-8"?>` +
    `<soap:Envelope xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">` +
    `<soap:Body>` +
    `<cteDistDFeInteresse xmlns="http://www.portalfiscal.inf.br/cte/wsdl/CTeDistribuicaoDFe">` +
    `<cteDadosMsg>` +
    distDFeInt +
    `</cteDadosMsg>` +
    `</cteDistDFeInteresse>` +
    `</soap:Body>` +
    `</soap:Envelope>`

  const url =
    dado.ambiente === 'homologacao' ? URL_CTE_DIST_HOMOLOGACAO : URL_CTE_DIST_PRODUCAO
  const resposta = await postar(url, envelope, dado.chavePem, dado.cadeiaPem)
  return { resposta, distDFeInt, envelope }
}

function lerDocumentosCte(resposta: string): DocumentoCteDist[] {
  const docs = [...resposta.matchAll(/<(?:\w+:)?docZip\b([^>]*)>([^<]*)<\/(?:\w+:)?docZip>/g)]
  const saida: DocumentoCteDist[] = []
  for (const doc of docs) {
    const atributos = doc[1] || ''
    const nsuDoc = nsu(atributo(atributos, 'NSU'))
    let xml = ''
    try {
      xml = gunzipSync(Buffer.from((doc[2] || '').replace(/\s/g, ''), 'base64')).toString('utf8')
    } catch {
      continue
    }
    if (!ehXmlCte(xml) && !/<(?:\w+:)?cteProc\b/i.test(xml) && !/<(?:\w+:)?CTe\b/i.test(xml)) {
      continue
    }
    const chave =
      (xml.match(/\bId="CTe(\d{44})"/) || [])[1] ||
      texto(xml, 'chCTe').replace(/\D/g, '')
    if (chave.length !== 44 || chave.slice(20, 22) !== '57') continue
    if (!ehXmlCte(xml)) continue
    saida.push({ nsu: nsuDoc, chave, xml, resumo: false })
  }
  return saida
}

function nsu(valor: string): string {
  return valor.replace(/\D/g, '').slice(-15).padStart(15, '0')
}

function atributo(textoAtributos: string, nome: string): string {
  return textoAtributos.match(new RegExp(`${nome}="([^"]*)"`))?.[1] || ''
}

function motivoSoapFault(corpo: string): string {
  const faultstring = texto(corpo, 'faultstring')
  if (faultstring) return decode(faultstring)
  const textMatch = corpo.match(/<(?:\w+:)?Text\b[^>]*>([\s\S]*?)<\/(?:\w+:)?Text>/i)
  if (textMatch?.[1]?.trim()) return decode(textMatch[1].trim())
  const reason = texto(corpo, 'Reason')
  if (reason) return decode(reason)
  const faultcode = texto(corpo, 'faultcode')
  if (faultcode) return decode(faultcode)
  return ''
}

function postar(url: string, xml: string, chavePem: string, cadeiaPem: string): Promise<string> {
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
          'Content-Type': 'text/xml; charset=utf-8',
          SOAPAction: `"${ACAO}"`,
          'Content-Length': Buffer.byteLength(xml),
        },
        timeout: 60_000,
      },
      (res) => {
        const partes: Buffer[] = []
        res.on('data', (parte: Buffer) => partes.push(parte))
        res.on('end', () => {
          const rawBody = Buffer.concat(partes).toString('utf8')
          if ((res.statusCode ?? 500) >= 400) {
            const motivo = motivoSoapFault(rawBody)
            console.error(
              `[cte/distribuicao] HTTP ${res.statusCode} da SEFAZ.`,
              motivo || '(sem faultstring/Text)',
              '\nrawBody:',
              rawBody.slice(0, 4000),
            )
            reject(
              new Error(
                motivo
                  ? `A SEFAZ respondeu HTTP ${res.statusCode}: ${motivo}`
                  : `A SEFAZ respondeu HTTP ${res.statusCode}.`,
              ),
            )
            return
          }
          resolve(rawBody)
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
  return textos(xml, nome)[0] ?? ''
}

function decode(valor: string): string {
  return valor
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
}

function mensagemRede(error: unknown, ambiente: Ambiente): string {
  const lugar = nomeAmbiente(ambiente)
  const textoErro = error instanceof Error ? error.message : ''
  if (/timeout|tempo|ETIMEDOUT|ECONNRESET|ENOTFOUND|EAI_AGAIN/i.test(textoErro)) {
    return `A SEFAZ de ${lugar} não respondeu.`
  }
  if (textoErro.startsWith('A SEFAZ')) return textoErro
  const detalhe = textoErro.split('\n')[0]?.trim()
  return detalhe
    ? `Não foi possível conectar à SEFAZ de ${lugar}. ${detalhe}`
    : `Não foi possível conectar à SEFAZ de ${lugar}.`
}
