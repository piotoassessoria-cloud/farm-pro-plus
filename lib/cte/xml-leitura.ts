/** Leitura de XML de CT-e (cteProc / CTe) v3.00 e v4.00. */

export type DadosCteXml = {
  modelo: '57'
  chaveAcesso: string
  numero: number
  serie: number
  dataEmissao: string
  naturezaOperacao: string
  cfop: string
  valorPrestacao: number
  valorReceber: number
  ufInicio: string
  ufFim: string
  municipioInicio: string
  municipioFim: string
  emitenteCnpjCpf: string
  emitenteNome: string
  tomadorCnpjCpf: string
  tomadorNome: string
  placaVeiculo: string
  motoristaCpf: string
  motoristaNome: string
  chavesNfeVinculadas: string[]
  protocolo: string
  dhAutorizacao: string
  xmlOriginal: string
}

export function ehXmlCte(xml: string): boolean {
  if (/<(?:\w+:)?infCte\b/i.test(xml)) return true
  const chave = extrairChaveCte(xml)
  return chave.length === 44 && chave.slice(20, 22) === '57'
}

export function ehXmlNfe(xml: string): boolean {
  if (/<(?:\w+:)?infNFe\b/i.test(xml)) return true
  const chave = (tag(xml, 'chNFe') || idChave(xml, 'NFe')).replace(/\D/g, '')
  return chave.length === 44 && chave.slice(20, 22) === '55'
}

export function lerDadosXmlCte(xmlBruto: string): DadosCteXml {
  const xml = xmlBruto.replace(/^\uFEFF/, '').trim()
  if (!ehXmlCte(xml)) throw new Error('O arquivo não parece um XML de CT-e (modelo 57).')

  const chaveAcesso = extrairChaveCte(xml)
  if (chaveAcesso.length !== 44) throw new Error('Chave de acesso do CT-e incompleta.')

  const ide = bloco(xml, 'ide') || xml
  const emit = bloco(xml, 'emit') || ''
  const rem = bloco(xml, 'rem') || ''
  const dest = bloco(xml, 'dest') || ''
  const toma4 = bloco(xml, 'toma4') || bloco(xml, 'toma3') || ''
  const vPrest = bloco(xml, 'vPrest') || ''
  const rodo = bloco(xml, 'rodo') || ''
  const prot = bloco(xml, 'infProt') || bloco(xml, 'protCTe') || ''

  const tomadorBloco = toma4 || (tag(ide, 'toma') === '0' ? rem : dest) || dest || rem
  const placa =
    tag(rodo, 'placa') ||
    primeira(tags(rodo, 'placa')) ||
    ''
  const moto = bloco(rodo, 'moto') || ''

  const chavesNfe = [
    ...tags(xml, 'chNFe'),
    ...[...xml.matchAll(/<(?:\w+:)?infNFe\b[^>]*>[\s\S]*?<(?:\w+:)?chNFe>([^<]+)/gi)].map((m) =>
      (m[1] || '').replace(/\D/g, ''),
    ),
  ]
    .map((c) => c.replace(/\D/g, ''))
    .filter((c) => c.length === 44)

  const dataEmissao =
    tag(ide, 'dhEmi') || tag(ide, 'dEmi') || tag(prot, 'dhRecbto') || new Date().toISOString()

  return {
    modelo: '57',
    chaveAcesso,
    numero: Number(tag(ide, 'nCT') || chaveAcesso.slice(25, 34) || 0),
    serie: Number(tag(ide, 'serie') || chaveAcesso.slice(22, 25) || 0),
    dataEmissao,
    naturezaOperacao: decode(tag(ide, 'natOp') || ''),
    cfop: (tag(ide, 'CFOP') || '').replace(/\D/g, '').slice(0, 4),
    valorPrestacao: numero(tag(vPrest, 'vTPrest') || tag(vPrest, 'vTPrest') || '0'),
    valorReceber: numero(tag(vPrest, 'vRec') || tag(vPrest, 'vTPrest') || '0'),
    ufInicio: (tag(ide, 'UFIni') || '').toUpperCase().slice(0, 2),
    ufFim: (tag(ide, 'UFFim') || '').toUpperCase().slice(0, 2),
    municipioInicio: decode(tag(ide, 'xMunIni') || tag(ide, 'cMunIni') || ''),
    municipioFim: decode(tag(ide, 'xMunFim') || tag(ide, 'cMunFim') || ''),
    emitenteCnpjCpf: doc(emit),
    emitenteNome: decode(tag(emit, 'xNome') || ''),
    tomadorCnpjCpf: doc(tomadorBloco) || doc(dest) || doc(rem),
    tomadorNome: decode(tag(tomadorBloco, 'xNome') || tag(dest, 'xNome') || tag(rem, 'xNome') || ''),
    placaVeiculo: placa.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 7),
    motoristaCpf: (tag(moto, 'CPF') || '').replace(/\D/g, '').slice(0, 11),
    motoristaNome: decode(tag(moto, 'xNome') || ''),
    chavesNfeVinculadas: [...new Set(chavesNfe)],
    protocolo: tag(prot, 'nProt') || '',
    dhAutorizacao: tag(prot, 'dhRecbto') || '',
    xmlOriginal: xml,
  }
}

function extrairChaveCte(xml: string) {
  const doId = idChave(xml, 'CTe')
  if (doId.length === 44) return doId
  const chCTe = tag(xml, 'chCTe').replace(/\D/g, '')
  if (chCTe.length === 44) return chCTe
  return (tag(xml, 'chNFe') || '').replace(/\D/g, '')
}

function idChave(xml: string, tipo: 'CTe' | 'NFe') {
  const re = new RegExp(`<(?:\\w+:)?inf${tipo}\\b[^>]*\\bId\\s*=\\s*["'](?:${tipo})?([0-9]{44})["']`, 'i')
  const m = xml.match(re)
  return (m?.[1] || '').replace(/\D/g, '')
}

function bloco(xml: string, nome: string) {
  const m = xml.match(new RegExp(`<(?:\\w+:)?${nome}\\b[^>]*>([\\s\\S]*?)<\\/(?:\\w+:)?${nome}>`, 'i'))
  return m?.[1] || ''
}

function tag(xml: string, nome: string) {
  const m = xml.match(new RegExp(`<(?:\\w+:)?${nome}\\b[^>]*>([^<]*)<\\/(?:\\w+:)?${nome}>`, 'i'))
  return (m?.[1] || '').trim()
}

function tags(xml: string, nome: string) {
  return [...xml.matchAll(new RegExp(`<(?:\\w+:)?${nome}\\b[^>]*>([^<]*)<\\/(?:\\w+:)?${nome}>`, 'gi'))].map(
    (m) => (m[1] || '').trim(),
  )
}

function primeira(lista: string[]) {
  return lista.find(Boolean) || ''
}

function doc(xml: string) {
  return (tag(xml, 'CNPJ') || tag(xml, 'CPF') || '').replace(/\D/g, '')
}

function numero(valor: string) {
  const n = Number(String(valor).replace(',', '.'))
  return Number.isFinite(n) ? n : 0
}

function decode(valor: string) {
  return valor
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim()
}
