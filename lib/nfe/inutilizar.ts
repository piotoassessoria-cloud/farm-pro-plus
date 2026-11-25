import { ambienteDe, tpAmbDe, type Ambiente } from '@/lib/ambiente'
import { createPrivateKey, type KeyLike } from 'node:crypto'
import { SignedXml } from 'xml-crypto'
import { abrirCertificado, certificadoConfere } from './certificado'
import { enviarInutilizacao } from './sefaz'
import type { RetornoSefaz } from './tipos'

const CODIGO_UF: Record<string, string> = {
  AC: '12', AL: '27', AM: '13', AP: '16', BA: '29', CE: '23', DF: '53', ES: '32',
  GO: '52', MA: '21', MG: '31', MS: '50', MT: '51', PA: '15', PB: '25', PE: '26',
  PI: '22', PR: '41', RJ: '33', RN: '24', RO: '11', RR: '14', RS: '43', SC: '42',
  SE: '28', SP: '35', TO: '17',
}

export type PedidoInutilizacao = {
  certificadoPfx: string
  certificadoSenha: string
  documento: string
  uf?: string
  serie: number
  numeroInicial: number
  numeroFinal: number
  justificativa: string
  ano?: number
  ambiente?: Ambiente
}

export async function inutilizarNumeracao(pedido: PedidoInutilizacao): Promise<RetornoSefaz> {
  try {
    if (!pedido.certificadoPfx || !pedido.certificadoSenha) {
      return { autorizado: false, cStat: '', xMotivo: 'Cadastre o certificado A1 e a senha do produtor antes de inutilizar.' }
    }
    const documento = pedido.documento.replace(/\D/g, '')
    const serie = Math.trunc(pedido.serie)
    const nIni = Math.trunc(pedido.numeroInicial)
    const nFin = Math.trunc(pedido.numeroFinal)
    const justificativa = limpar(pedido.justificativa)
    if (documento.length !== 11 && documento.length !== 14) {
      return { autorizado: false, cStat: '', xMotivo: 'O CPF/CNPJ do produtor está incompleto.' }
    }
    if (!Number.isInteger(serie) || serie < 0 || serie > 999) {
      return { autorizado: false, cStat: '', xMotivo: 'A série da inutilização é inválida.' }
    }
    if (!Number.isInteger(nIni) || !Number.isInteger(nFin) || nIni < 1 || nFin < nIni) {
      return { autorizado: false, cStat: '', xMotivo: 'Informe a faixa de números corretamente (inicial ≤ final).' }
    }
    if (justificativa.length < 15) {
      return { autorizado: false, cStat: '', xMotivo: 'A justificativa precisa ter pelo menos 15 caracteres.' }
    }

    const certificado = abrirCertificado(pedido.certificadoPfx, pedido.certificadoSenha)
    if (!certificadoConfere(certificado.certificadoPem, documento)) {
      return { autorizado: false, cStat: '', xMotivo: 'O certificado A1 não é do CPF/CNPJ do produtor.' }
    }

    const ambiente = ambienteDe(pedido.ambiente)
    const uf = (pedido.uf || 'PA').toUpperCase()
    const cUF = CODIGO_UF[uf] || '15'
    const ano = String(pedido.ano && pedido.ano > 2000 ? pedido.ano % 100 : new Date().getFullYear() % 100).padStart(2, '0')
    const id = `ID${cUF}${ano}${documento.padStart(14, '0')}55${String(serie).padStart(3, '0')}${String(nIni).padStart(9, '0')}${String(nFin).padStart(9, '0')}`
    const tagDoc = documento.length === 14 ? `<CNPJ>${documento}</CNPJ>` : `<CPF>${documento}</CPF>`
    const xml = `<inutNFe xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00"><infInut Id="${id}"><tpAmb>${tpAmbDe(ambiente)}</tpAmb><xServ>INUTILIZAR</xServ><cUF>${cUF}</cUF><ano>${ano}</ano>${tagDoc}<mod>55</mod><serie>${serie}</serie><nNFIni>${nIni}</nNFIni><nNFFin>${nFin}</nNFFin><xJust>${escapar(justificativa)}</xJust></infInut></inutNFe>`
    const assinado = assinarInutilizacao(xml, id, certificado.chavePem, certificado.certificadoPem)
    return await enviarInutilizacao(assinado, certificado.chavePem, certificado.cadeiaPem, ambiente)
  } catch (error) {
    return { autorizado: false, cStat: '', xMotivo: error instanceof Error ? error.message : 'Falha ao montar a inutilização.' }
  }
}

function assinarInutilizacao(xml: string, id: string, chavePem: string, certificadoPem: string): string {
  const assinatura = new SignedXml({
    privateKey: createPrivateKey(chavePem),
    publicCert: certificadoPem as unknown as KeyLike,
    signatureAlgorithm: 'http://www.w3.org/2000/09/xmldsig#rsa-sha1',
    canonicalizationAlgorithm: 'http://www.w3.org/TR/2001/REC-xml-c14n-20010315',
  })
  assinatura.addReference({
    xpath: "//*[local-name(.)='infInut']",
    uri: `#${id}`,
    digestAlgorithm: 'http://www.w3.org/2000/09/xmldsig#sha1',
    transforms: [
      'http://www.w3.org/2000/09/xmldsig#enveloped-signature',
      'http://www.w3.org/TR/2001/REC-xml-c14n-20010315',
    ],
  })
  assinatura.computeSignature(xml, {
    location: { reference: "//*[local-name(.)='infInut']", action: 'after' },
  })
  return assinatura.getSignedXml().replace(/<\?xml[^>]*>\s*/g, '')
}

function limpar(valor: string): string {
  return valor
    .normalize('NFC')
    .replace(/[^\u0020-\u00FF]/g, ' ')
    .replace(/[\u0000-\u001F\u007F-\u009F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 255)
    .trim()
}

function escapar(valor: string): string {
  return valor.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}
