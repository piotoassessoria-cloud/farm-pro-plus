import https from 'node:https'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import tls from 'node:tls'
import { gunzipSync, inflateSync } from 'node:zlib'
import { ambienteDe, ambienteDoXml, tpAmbDe, urlsSefaz, type Ambiente } from '@/lib/ambiente'
import { assinarEvento } from '@/lib/nfe/assinar-evento'
import { abrirCertificado, certificadoConfere } from '@/lib/nfe/certificado'
import { buscarMunicipio } from '@/lib/nfe/municipios'
import type { RetornoSefaz } from '@/lib/nfe/tipos'

const ACAO = 'http://www.portalfiscal.inf.br/mdfe/wsdl/MDFeRecepcaoEvento/mdfeRecepcaoEvento'
const AUTORIDADES = [...tls.rootCertificates, readFileSync(join(process.cwd(), 'lib/nfe/icp-brasil-v10.pem'), 'utf8')]

export type PedidoEventoManifesto = {
  tipo: 'cancelar' | 'encerrar'
  certificadoPfx: string
  certificadoSenha: string
  documento: string
  chave: string
  protocolo: string
  justificativa?: string
  municipio?: string
  uf?: string
  data?: string
  ambiente?: Ambiente
}

export async function registrarEventoManifesto(pedido: PedidoEventoManifesto): Promise<RetornoSefaz> {
  try {
    if (pedido.tipo !== 'cancelar' && pedido.tipo !== 'encerrar') {
      return { autorizado: false, cStat: '', xMotivo: 'O evento do manifesto não foi reconhecido.' }
    }
    if (!pedido.certificadoPfx || !pedido.certificadoSenha) {
      return { autorizado: false, cStat: '', xMotivo: 'Cadastre o certificado A1 e a senha do produtor antes de registrar o evento.' }
    }
    const chave = pedido.chave.replace(/\D/g, '')
    const protocolo = pedido.protocolo.replace(/\D/g, '')
    if (chave.length !== 44) return { autorizado: false, cStat: '', xMotivo: 'A chave de acesso do manifesto está incompleta.' }
    if (protocolo.length !== 15) return { autorizado: false, cStat: '', xMotivo: 'O manifesto não tem o protocolo de autorização da SEFAZ.' }

    const documento = pedido.documento.replace(/\D/g, '')
    const tagDocumento = documento.length === 14 ? `<CNPJ>${documento}</CNPJ>` : documento.length === 11 ? `<CPF>${documento}</CPF>` : ''
    if (!tagDocumento) return { autorizado: false, cStat: '', xMotivo: 'O CPF/CNPJ do produtor está incompleto.' }

    const detalhe = pedido.tipo === 'cancelar' ? detalheCancelamento(protocolo, pedido.justificativa || '') : detalheEncerramento(protocolo, pedido.municipio || '', pedido.uf || '', pedido.data || '')
    if ('erro' in detalhe) return { autorizado: false, cStat: '', xMotivo: detalhe.erro }

    const certificado = abrirCertificado(pedido.certificadoPfx, pedido.certificadoSenha)
    if (!certificadoConfere(certificado.certificadoPem, documento)) {
      return { autorizado: false, cStat: '', xMotivo: 'O certificado A1 não é do CPF/CNPJ do produtor emitente.' }
    }

    const tipo = pedido.tipo === 'cancelar' ? '110111' : '110112'
    const id = `ID${tipo}${chave}01`
    const tpAmb = tpAmbDe(ambienteDe(pedido.ambiente))
    const evento = `<eventoMDFe xmlns="http://www.portalfiscal.inf.br/mdfe" versao="3.00"><infEvento Id="${id}"><cOrgao>${chave.slice(0, 2)}</cOrgao><tpAmb>${tpAmb}</tpAmb>${tagDocumento}<chMDFe>${chave}</chMDFe><dhEvento>${dataHora()}</dhEvento><tpEvento>${tipo}</tpEvento><nSeqEvento>1</nSeqEvento><detEvento versaoEvento="3.00">${detalhe.xml}</detEvento></infEvento></eventoMDFe>`
    const assinado = assinarEvento(evento, id, certificado.chavePem, certificado.certificadoPem)
    return await enviarEvento(assinado, certificado.chavePem, certificado.cadeiaPem)
  } catch (error) {
    return { autorizado: false, cStat: '', xMotivo: error instanceof Error ? error.message : 'Falha ao montar o evento do manifesto.' }
  }
}

function detalheCancelamento(protocolo: string, justificativa: string): { xml: string } | { erro: string } {
  const texto = limparJustificativa(justificativa)
  if (texto.length < 15) return { erro: 'A justificativa do cancelamento precisa ter pelo menos 15 caracteres.' }
  return { xml: `<evCancMDFe><descEvento>Cancelamento</descEvento><nProt>${protocolo}</nProt><xJust>${escapar(texto)}</xJust></evCancMDFe>` }
}

function detalheEncerramento(protocolo: string, municipio: string, uf: string, data: string): { xml: string } | { erro: string } {
  const cidade = buscarMunicipio(municipio, uf)
  if (!cidade || cidade.codigo.length !== 7) return { erro: 'Informe o município onde o manifesto foi encerrado.' }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return { erro: 'Informe a data do encerramento.' }
  if (data > hoje()) return { erro: 'A data de encerramento não pode ser futura.' }
  const cUF = cidade.codigo.slice(0, 2)
  return { xml: `<evEncMDFe><descEvento>Encerramento</descEvento><nProt>${protocolo}</nProt><dtEnc>${data}</dtEnc><cUF>${cUF}</cUF><cMun>${cidade.codigo}</cMun></evEncMDFe>` }
}

async function enviarEvento(xmlAssinado: string, chavePem: string, cadeiaPem: string): Promise<RetornoSefaz> {
  const envelope = `<?xml version="1.0" encoding="utf-8"?><soap12:Envelope xmlns:soap12="http://www.w3.org/2003/05/soap-envelope"><soap12:Body><mdfeDadosMsg xmlns="http://www.portalfiscal.inf.br/mdfe/wsdl/MDFeRecepcaoEvento">${xmlAssinado}</mdfeDadosMsg></soap12:Body></soap12:Envelope>`
  let resposta: string
  try {
    resposta = await postar(urlsSefaz(ambienteDoXml(xmlAssinado)).mdfeEvento, envelope, chavePem, cadeiaPem)
  } catch (error) {
    return { autorizado: false, cStat: '', xMotivo: error instanceof Error ? error.message : 'Não foi possível falar com a SEFAZ.' }
  }
  const lido = lerRetorno(resposta)
  const registrado = lido.cStat === '135'
  const retEvento = bloco(resposta, 'retEventoMDFe')
  const xml = registrado && retEvento
    ? `<procEventoMDFe xmlns="http://www.portalfiscal.inf.br/mdfe" versao="3.00">${xmlAssinado}${retEvento}</procEventoMDFe>`
    : undefined
  return { autorizado: registrado, cStat: lido.cStat, xMotivo: lido.xMotivo, protocolo: lido.protocolo || undefined, dhRecbto: lido.dhRecbto || undefined, xml }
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
            reject(new Error(`A SEFAZ respondeu HTTP ${res.statusCode}.`))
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
    dhRecbto: texto(xml, 'dhRegEvento') || texto(xml, 'dhRecbto'),
  }
}

function textos(xml: string, nome: string) {
  return [...xml.matchAll(new RegExp(`<(?:\\w+:)?${nome}[^>]*>([^<]*)</(?:\\w+:)?${nome}>`, 'g'))].map((item) => decode(item[1] || '').trim())
}

function texto(xml: string, nome: string) {
  return textos(xml, nome).filter(Boolean).at(-1) || ''
}

function bloco(xml: string, tag: string) {
  const encontrado = xml.match(new RegExp(`<(?:\\w+:)?${tag}\\b[\\s\\S]*?</(?:\\w+:)?${tag}>`))
  return encontrado?.[0] || ''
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
  return xml.replace(/<[^>]+>/g, ' ').replace(/[^\x20-\x7E\u00C0-\u00FF]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300)
}

function decode(valor: string) {
  return valor.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
}

function limparJustificativa(valor: string) {
  return valor.normalize('NFC').replace(/[^\u0020-\u00FF]/g, ' ').replace(/[\u0000-\u001F\u007F-\u009F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 255).trim()
}

function escapar(valor: string) {
  return valor.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function dataHora() {
  const partes = partesBelem()
  const ler = (tipo: Intl.DateTimeFormatPartTypes) => partes.find((parte) => parte.type === tipo)?.value ?? '00'
  return `${ler('year')}-${ler('month')}-${ler('day')}T${ler('hour')}:${ler('minute')}:${ler('second')}-03:00`
}

function hoje() {
  const partes = partesBelem()
  const ler = (tipo: Intl.DateTimeFormatPartTypes) => partes.find((parte) => parte.type === tipo)?.value ?? '00'
  return `${ler('year')}-${ler('month')}-${ler('day')}`
}

function partesBelem() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Belem',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date())
}
