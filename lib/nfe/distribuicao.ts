import https from 'node:https'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import tls from 'node:tls'
import { gunzipSync } from 'node:zlib'
import { nomeAmbiente, tpAmbDe, type Ambiente } from '@/lib/ambiente'
import { abrirCertificado, certificadoConfere, traduzirErroCertificado } from './certificado'

const ACAO = 'http://www.portalfiscal.inf.br/nfe/wsdl/NFeDistribuicaoDFe/nfeDistDFeInteresse'
const AUTORIDADES = [...tls.rootCertificates, readFileSync(join(process.cwd(), 'lib/nfe/icp-brasil-v10.pem'), 'utf8')]
const CODIGO_UF: Record<string, string> = {
  AC: '12', AL: '27', AP: '16', AM: '13', BA: '29', CE: '23', DF: '53', ES: '32', GO: '52',
  MA: '21', MT: '51', MS: '50', MG: '31', PA: '15', PB: '25', PR: '41', PE: '26', PI: '22',
  RJ: '33', RN: '24', RS: '43', RO: '11', RR: '14', SC: '42', SP: '35', SE: '28', TO: '17',
}

export type PedidoDistribuicao = {
  certificadoPfx: string
  certificadoSenha: string
  documento: string
  uf?: string
  ultNSU?: string
  /** Quando informada (44 dígitos), consulta DistDFe por chave em vez de NSU. */
  chave?: string
  ambiente?: Ambiente
}

export type DocumentoContra = {
  nsu: string
  tipo: 'nota' | 'cancelamento'
  chave: string
  serie: string
  numero: string
  dhEmi: string
  emitente: string
  documentoEmitente: string
  ieEmitente: string
  ieDestinatario: string
  valor: number
  protocolo?: string
  cSitNFe: string
  xml?: string
  resumo: boolean
}

export type RetornoDistribuicao = {
  ok: boolean
  cStat: string
  xMotivo: string
  ultNSU: string
  maxNSU: string
  documentos: DocumentoContra[]
  /** docZip recebidos vs graváveis (eventos/não-NF-e/gzip falho não entram em documentos). */
  docsZip: number
  docsIgnorados: number
}

/** URL oficial do Ambiente Nacional — DistDFe. */
export const URL_DIST_DFE_PRODUCAO =
  'https://www1.nfe.fazenda.gov.br/NFeDistribuicaoDFe/NFeDistribuicaoDFe.asmx'
export const URL_DIST_DFE_HOMOLOGACAO =
  'https://hom1.nfe.fazenda.gov.br/NFeDistribuicaoDFe/NFeDistribuicaoDFe.asmx'

export async function consultarDistribuicao(pedido: PedidoDistribuicao): Promise<RetornoDistribuicao> {
  // Default produção (tpAmb=1): notas emitidas contra o produtor são do ambiente real.
  const ambiente: Ambiente = pedido.ambiente === 'homologacao' ? 'homologacao' : 'producao'
  const vazio = (motivo: string, cStat = ''): RetornoDistribuicao => ({
    ok: false,
    cStat,
    xMotivo: motivo,
    ultNSU: nsu(pedido.ultNSU || ''),
    maxNSU: nsu(pedido.ultNSU || ''),
    documentos: [],
    docsZip: 0,
    docsIgnorados: 0,
  })
  try {
    if (!pedido.certificadoPfx || !pedido.certificadoSenha) {
      return vazio('Cadastre o certificado A1 e a senha do produtor antes de buscar as notas.')
    }
    const documento = pedido.documento.replace(/\D/g, '')
    if (documento.length !== 11 && documento.length !== 14) return vazio('O CPF/CNPJ do produtor está incompleto.')
    const certificado = abrirCertificado(pedido.certificadoPfx, pedido.certificadoSenha)
    if (!certificadoConfere(certificado.certificadoPem, documento)) {
      return vazio('O certificado A1 não é do CPF/CNPJ do produtor.')
    }
    const tagDocumento = documento.length === 14 ? 'CNPJ' : 'CPF'
    const uf = (pedido.uf || 'PA').toUpperCase()
    const chave = (pedido.chave || '').replace(/\D/g, '')
    const consulta =
      chave.length === 44
        ? `<consChNFe><chNFe>${chave}</chNFe></consChNFe>`
        : `<distNSU><ultNSU>${nsu(pedido.ultNSU || '')}</ultNSU></distNSU>`
    const dist = `<distDFeInt xmlns="http://www.portalfiscal.inf.br/nfe" versao="1.01"><tpAmb>${tpAmbDe(ambiente)}</tpAmb><cUFAutor>${CODIGO_UF[uf] || '15'}</cUFAutor><${tagDocumento}>${documento}</${tagDocumento}>${consulta}</distDFeInt>`
    const envelope = `<?xml version="1.0" encoding="utf-8"?><soap12:Envelope xmlns:soap12="http://www.w3.org/2003/05/soap-envelope"><soap12:Body><nfeDistDFeInteresse xmlns="http://www.portalfiscal.inf.br/nfe/wsdl/NFeDistribuicaoDFe"><nfeDadosMsg>${dist}</nfeDadosMsg></nfeDistDFeInteresse></soap12:Body></soap12:Envelope>`
    const resposta = await postar(urlDistribuicao(ambiente), envelope, certificado.chavePem, certificado.cadeiaPem)
    const cStat = texto(resposta, 'cStat')
    const xMotivo = texto(resposta, 'xMotivo') || texto(resposta, 'Reason') || texto(resposta, 'faultstring') || 'A SEFAZ respondeu sem motivo.'
    const ultNSU = nsu(texto(resposta, 'ultNSU') || pedido.ultNSU || '')
    // maxNSU "000…0" da SEFAZ (ex.: em 656) não pode zerar o progresso — usa ultNSU.
    const maxLido = nsu(texto(resposta, 'maxNSU') || '')
    const maxNSU = Number(maxLido) > 0 ? maxLido : ultNSU
    const lidos = cStat === '138' ? lerDocumentos(resposta, documento) : { documentos: [], docsZip: 0, docsIgnorados: 0 }
    const ok = cStat === '138' || cStat === '137'
    return {
      ok,
      cStat,
      xMotivo,
      ultNSU,
      maxNSU,
      documentos: lidos.documentos,
      docsZip: lidos.docsZip,
      docsIgnorados: lidos.docsIgnorados,
    }
  } catch (error) {
    const traduzido = traduzirErroCertificado(error, { nomeProdutor: pedido.documento })
    if (/Senha do certificado|expirou|TLS\/SSL|Cadastre o certificado|não corresponde/i.test(traduzido)) {
      return vazio(traduzido)
    }
    return vazio(mensagemRede(error, ambiente))
  }
}

function urlDistribuicao(ambiente: Ambiente): string {
  return ambiente === 'homologacao' ? URL_DIST_DFE_HOMOLOGACAO : URL_DIST_DFE_PRODUCAO
}

function lerDocumentos(
  resposta: string,
  documentoProdutor: string,
): { documentos: DocumentoContra[]; docsZip: number; docsIgnorados: number } {
  const docs = [...resposta.matchAll(/<(?:\w+:)?docZip\b([^>]*)>([^<]*)<\/(?:\w+:)?docZip>/g)]
  const saida: DocumentoContra[] = []
  let docsIgnorados = 0
  for (const doc of docs) {
    const atributos = doc[1] || ''
    const nsuDoc = nsu(atributo(atributos, 'NSU'))
    let xml = ''
    try {
      xml = gunzipSync(Buffer.from((doc[2] || '').replace(/\s/g, ''), 'base64')).toString('utf8')
    } catch {
      docsIgnorados += 1
      continue
    }
    const lido = lerXml(xml, nsuDoc, documentoProdutor)
    if (lido) saida.push(lido)
    else docsIgnorados += 1
  }
  return { documentos: saida, docsZip: docs.length, docsIgnorados }
}

function lerXml(xml: string, nsuDoc: string, documentoProdutor: string): DocumentoContra | null {
  if (/<(?:\w+:)?resEvento\b/.test(xml) || /<(?:\w+:)?procEventoNFe\b/.test(xml)) {
    const tipo = texto(xml, 'tpEvento')
    const chave = texto(xml, 'chNFe').replace(/\D/g, '')
    if (tipo !== '110111' || chave.length !== 44) return null
    return notaVazia(nsuDoc, chave, 'cancelamento')
  }
  if (/<(?:\w+:)?resNFe\b/.test(xml)) {
    const chave = texto(xml, 'chNFe').replace(/\D/g, '')
    if (chave.length !== 44 || chave.slice(20, 22) !== '55') return null
    // No resNFe o CNPJ/CPF/IE são do emitente — não filtrar por IE do destinatário (pode vir vazia).
    const documentoEmitente = texto(xml, 'CNPJ') || texto(xml, 'CPF')
    // Só ignora emissão própria do certificado consultado.
    if (mesmoDocumento(documentoEmitente, documentoProdutor)) return null
    return {
      ...notaVazia(nsuDoc, chave, 'nota'),
      dhEmi: texto(xml, 'dhEmi'),
      emitente: texto(xml, 'xNome'),
      documentoEmitente,
      ieEmitente: texto(xml, 'IE'),
      ieDestinatario: '', // resNFe não traz IE do destinatário
      valor: Number(texto(xml, 'vNF')) || 0,
      protocolo: texto(xml, 'nProt') || undefined,
      cSitNFe: texto(xml, 'cSitNFe'),
      resumo: true,
    }
  }
  if (!/<(?:\w+:)?nfeProc\b/.test(xml) && !/<(?:\w+:)?NFe\b/.test(xml)) return null
  const chave = (xml.match(/\bId="NFe(\d{44})"/) || [])[1] || texto(xml, 'chNFe').replace(/\D/g, '')
  if (chave.length !== 44 || chave.slice(20, 22) !== '55') return null
  const emit = bloco(xml, 'emit')
  const dest = bloco(xml, 'dest')
  const documentoEmitente = texto(emit, 'CNPJ') || texto(emit, 'CPF')
  // DistDFe já veio filtrado pelo certificado — NÃO descartar por IE em branco,
  // CPF de co-proprietário ou divergência de dest. Só ignora emissão própria.
  if (mesmoDocumento(documentoEmitente, documentoProdutor)) return null
  const cStat = texto(bloco(xml, 'infProt'), 'cStat')
  return {
    ...notaVazia(nsuDoc, chave, 'nota'),
    dhEmi: texto(bloco(xml, 'ide'), 'dhEmi'),
    emitente: texto(emit, 'xNome'),
    documentoEmitente,
    ieEmitente: texto(emit, 'IE'),
    ieDestinatario: texto(dest, 'IE'),
    valor: Number(texto(bloco(xml, 'ICMSTot'), 'vNF')) || 0,
    protocolo: texto(xml, 'nProt') || undefined,
    cSitNFe: cStat === '101' || cStat === '151' ? '3' : '1',
    xml,
    resumo: false,
  }
}

function notaVazia(nsuDoc: string, chave: string, tipo: 'nota' | 'cancelamento'): DocumentoContra {
  return {
    nsu: nsuDoc,
    tipo,
    chave,
    serie: String(Number(chave.slice(22, 25))),
    numero: String(Number(chave.slice(25, 34))),
    dhEmi: '',
    emitente: '',
    documentoEmitente: '',
    ieEmitente: '',
    ieDestinatario: '',
    valor: 0,
    cSitNFe: '',
    resumo: true,
  }
}

function mesmoDocumento(a: string, b: string): boolean {
  const da = a.replace(/\D/g, '')
  const db = b.replace(/\D/g, '')
  if (!da || !db) return false
  return da.padStart(14, '0') === db.padStart(14, '0')
}

function nsu(valor: string): string {
  return valor.replace(/\D/g, '').slice(-15).padStart(15, '0')
}

function atributo(textoAtributos: string, nome: string): string {
  return textoAtributos.match(new RegExp(`${nome}="([^"]*)"`))?.[1] || ''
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
          'Content-Type': `application/soap+xml; charset=utf-8; action="${ACAO}"`,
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
  return textos(xml, nome)[0] ?? ''
}

function bloco(xml: string, nome: string): string {
  return xml.match(new RegExp(`<(?:\\w+:)?${nome}\\b[\\s\\S]*?</(?:\\w+:)?${nome}>`))?.[0] ?? ''
}

function decode(valor: string): string {
  return valor.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
}

function mensagemRede(error: unknown, ambiente: Ambiente): string {
  const lugar = nomeAmbiente(ambiente)
  const textoErro = error instanceof Error ? error.message : ''
  if (/timeout|tempo|ETIMEDOUT|ECONNRESET|ENOTFOUND|EAI_AGAIN/i.test(textoErro)) return `A SEFAZ de ${lugar} não respondeu.`
  if (textoErro.startsWith('A SEFAZ')) return textoErro
  const detalhe = textoErro.split('\n')[0]?.trim()
  return detalhe ? `Não foi possível conectar à SEFAZ de ${lugar}. ${detalhe}` : `Não foi possível conectar à SEFAZ de ${lugar}.`
}
