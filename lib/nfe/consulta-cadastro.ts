import https from 'node:https'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import tls from 'node:tls'
import { mensagemErroCatch } from '@/lib/api-cliente'
import { nomeAmbiente, type Ambiente } from '@/lib/ambiente'
import { abrirCertificado } from './certificado'

const AUTORIDADES = [...tls.rootCertificates, readFileSync(join(process.cwd(), 'lib/nfe/icp-brasil-v10.pem'), 'utf8')]
const ACAO = 'http://www.portalfiscal.inf.br/nfe/wsdl/CadConsultaCadastro4/consultaCadastro'

export type EnderecoSintegra = {
  nome: string
  documento: string
  inscricaoEstadual: string
  inscricoesEstaduais: string[]
  uf: string
  cep: string
  municipio: string
  bairro: string
  rua: string
  numero: string
  complemento: string
  telefone: string
  fonte: 'sefaz' | 'brasilapi' | 'viacep'
}

function urlCadastro(ambiente: Ambiente): string {
  return ambiente === 'producao'
    ? 'https://cad.svrs.rs.gov.br/ws/cadconsultacadastro/cadconsultacadastro4.asmx'
    : 'https://cad-homologacao.svrs.rs.gov.br/ws/cadconsultacadastro/cadconsultacadastro4.asmx'
}

export async function consultarCadastroSefaz(input: {
  uf: string
  documento?: string
  ie?: string
  certificadoPfx: string
  certificadoSenha: string
  ambiente?: Ambiente
}): Promise<{ ok: true; dados: EnderecoSintegra } | { ok: false; erro: string }> {
  const uf = input.uf.trim().toUpperCase()
  if (uf.length !== 2) return { ok: false, erro: 'Informe a UF para consultar o Sintegra/SEFAZ.' }

  const digitos = (input.documento || '').replace(/\D/g, '')
  const ie = (input.ie || '').replace(/\D/g, '')
  if (!ie && digitos.length !== 11 && digitos.length !== 14) {
    return { ok: false, erro: 'Informe CPF/CNPJ ou inscrição estadual para consultar.' }
  }

  let certificado
  try {
    certificado = abrirCertificado(input.certificadoPfx, input.certificadoSenha)
  } catch (error) {
    return { ok: false, erro: error instanceof Error ? error.message : 'Certificado inválido.' }
  }

  const chave =
    ie
      ? `<IE>${ie}</IE>`
      : digitos.length === 14
        ? `<CNPJ>${digitos}</CNPJ>`
        : `<CPF>${digitos}</CPF>`

  const consCad =
    `<ConsCad xmlns="http://www.portalfiscal.inf.br/nfe" versao="2.00">` +
    `<infCons><xServ>CONS-CAD</xServ><UF>${uf}</UF>${chave}</infCons></ConsCad>`

  const envelope =
    `<?xml version="1.0" encoding="utf-8"?>` +
    `<soap12:Envelope xmlns:soap12="http://www.w3.org/2003/05/soap-envelope">` +
    `<soap12:Body>` +
    `<nfeDadosMsg xmlns="http://www.portalfiscal.inf.br/nfe/wsdl/CadConsultaCadastro4">${consCad}</nfeDadosMsg>` +
    `</soap12:Body></soap12:Envelope>`

  const ambiente = input.ambiente || 'producao'
  let resposta: string
  try {
    resposta = await postar(urlCadastro(ambiente), envelope, certificado.chavePem, certificado.cadeiaPem)
  } catch (error) {
    return { ok: false, erro: mensagemRede(error, ambiente) }
  }

  const cStat = textos(resposta, 'cStat').at(-1) ?? ''
  const xMotivo = textos(resposta, 'xMotivo').at(-1) || 'A SEFAZ respondeu sem motivo.'
  if (cStat !== '111' && cStat !== '112') {
    return { ok: false, erro: `${cStat ? `${cStat} - ` : ''}${xMotivo}` }
  }

  const blocos = [...resposta.matchAll(/<(?:\w+:)?infCad\b[\s\S]*?<\/(?:\w+:)?infCad>/g)].map((m) => m[0])
  if (!blocos.length) return { ok: false, erro: 'A SEFAZ não retornou dados cadastrais.' }

  const preferido =
    blocos.find((bloco) => texto(bloco, 'cSit') === '1') ||
    blocos[0] ||
    ''

  const ender = bloco(preferido, 'ender') || preferido
  const ies = blocos.map((b) => texto(b, 'IE')).filter(Boolean)
  const iePrincipal = texto(preferido, 'IE') || ie
  const doc =
    texto(preferido, 'CNPJ') ||
    texto(preferido, 'CPF') ||
    digitos

  return {
    ok: true,
    dados: {
      nome: texto(preferido, 'xNome') || texto(preferido, 'xFant'),
      documento: formatarDocumento(doc),
      inscricaoEstadual: iePrincipal,
      inscricoesEstaduais: ies.filter((item) => item !== iePrincipal),
      uf: texto(preferido, 'UF') || uf,
      cep: formatarCep(texto(ender, 'CEP')),
      municipio: texto(ender, 'xMun'),
      bairro: texto(ender, 'xBairro'),
      rua: texto(ender, 'xLgr'),
      numero: texto(ender, 'nro') || 'SN',
      complemento: texto(ender, 'xCpl'),
      telefone: texto(preferido, 'fone') || texto(ender, 'fone'),
      fonte: 'sefaz',
    },
  }
}

export async function consultarBrasilApiCnpj(cnpj: string): Promise<{ ok: true; dados: EnderecoSintegra } | { ok: false; erro: string }> {
  const digitos = cnpj.replace(/\D/g, '')
  if (digitos.length !== 14) return { ok: false, erro: 'CNPJ inválido.' }
  try {
    const res = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${digitos}`, { cache: 'no-store' })
    if (!res.ok) return { ok: false, erro: 'Não foi possível consultar o CNPJ na base pública.' }
    const json = (await res.json()) as {
      razao_social?: string
      nome_fantasia?: string
      cep?: string
      municipio?: string
      bairro?: string
      logradouro?: string
      numero?: string
      complemento?: string
      uf?: string
      ddd_telefone_1?: string
    }
    return {
      ok: true,
      dados: {
        nome: json.razao_social || json.nome_fantasia || '',
        documento: formatarDocumento(digitos),
        inscricaoEstadual: '',
        inscricoesEstaduais: [],
        uf: (json.uf || '').toUpperCase(),
        cep: formatarCep(json.cep || ''),
        municipio: json.municipio || '',
        bairro: json.bairro || '',
        rua: json.logradouro || '',
        numero: json.numero || 'SN',
        complemento: json.complemento || '',
        telefone: json.ddd_telefone_1 || '',
        fonte: 'brasilapi',
      },
    }
  } catch (erro) {
    return { ok: false, erro: mensagemErroCatch(erro, 'Não foi possível consultar o CNPJ.') }
  }
}

export async function consultarViaCep(cep: string): Promise<{ ok: true; dados: Partial<EnderecoSintegra> } | { ok: false; erro: string }> {
  const digitos = cep.replace(/\D/g, '')
  if (digitos.length !== 8) return { ok: false, erro: 'CEP inválido.' }
  try {
    const res = await fetch(`https://viacep.com.br/ws/${digitos}/json/`, { cache: 'no-store' })
    if (!res.ok) return { ok: false, erro: 'Não foi possível consultar o CEP.' }
    const json = (await res.json()) as {
      erro?: boolean
      cep?: string
      logradouro?: string
      complemento?: string
      bairro?: string
      localidade?: string
      uf?: string
    }
    if (json.erro) return { ok: false, erro: 'CEP não encontrado.' }
    return {
      ok: true,
      dados: {
        cep: formatarCep(json.cep || digitos),
        rua: json.logradouro || '',
        complemento: json.complemento || '',
        bairro: json.bairro || '',
        municipio: json.localidade || '',
        uf: (json.uf || '').toUpperCase(),
        fonte: 'viacep',
      },
    }
  } catch (erro) {
    return { ok: false, erro: mensagemErroCatch(erro, 'Não foi possível consultar o CEP.') }
  }
}

export function formatarCep(cep: string): string {
  const d = cep.replace(/\D/g, '')
  if (d.length !== 8) return cep
  return `${d.slice(0, 5)}-${d.slice(5)}`
}

export function formatarDocumento(documento: string): string {
  const d = documento.replace(/\D/g, '')
  if (d.length === 11) return d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
  if (d.length === 14) return d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5')
  return documento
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

function textos(xml: string, nome: string): string[] {
  return [...xml.matchAll(new RegExp(`<(?:\\w+:)?${nome}[^>]*>([^<]*)</(?:\\w+:)?${nome}>`, 'g'))].map((item) =>
    item[1] ? decode(item[1].trim()) : '',
  )
}

function texto(xml: string, nome: string): string {
  return textos(xml, nome).at(-1) ?? ''
}

function bloco(xml: string, nome: string): string {
  return xml.match(new RegExp(`<(?:\\w+:)?${nome}\\b[\\s\\S]*?</(?:\\w+:)?${nome}>`))?.[0] ?? ''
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
  if (/timeout|tempo|ETIMEDOUT|ECONNRESET|ENOTFOUND/i.test(textoErro)) {
    return 'A SEFAZ não respondeu na consulta cadastral. Tente de novo.'
  }
  return textoErro || `Não foi possível consultar o cadastro na SEFAZ de ${lugar}.`
}
