import { digitoChave } from '../lib/nfe/chave.ts'
import { readFileSync } from 'node:fs'

const xml = readFileSync('scripts/nfe-assinada-debug.xml', 'utf8')
const id = xml.match(/Id="NFe(\d{44})"/)[1]
const cUF = xml.match(/<cUF>(\d+)<\/cUF>/)[1]
const cNF = xml.match(/<cNF>(\d+)<\/cNF>/)[1]
const serie = xml.match(/<serie>(\d+)<\/serie>/)[1]
const nNF = xml.match(/<nNF>(\d+)<\/nNF>/)[1]
const tpEmis = xml.match(/<tpEmis>(\d)<\/tpEmis>/)[1]
const dhEmi = xml.match(/<dhEmi>([^<]+)<\/dhEmi>/)[1]
const emit = xml.match(/<emit>[\s\S]*?<\/emit>/)[0]
const cpf = emit.match(/<CPF>(\d+)<\/CPF>/)[1]
const dest = xml.match(/<dest>[\s\S]*?<\/dest>/)[0]
const destCnpj = dest.match(/<CNPJ>(\d+)<\/CNPJ>/)?.[1]
const xMun = emit.match(/<xMun>([^<]*)<\/xMun>/)?.[1]

function chave(doc, aamm = '2611', ser = serie, num = nNF, emis = tpEmis, nf = cNF) {
  const base = `${cUF}${aamm}${String(doc).padStart(14, '0')}55${String(ser).padStart(3, '0')}${String(num).padStart(9, '0')}${emis}${String(nf).padStart(8, '0')}`
  return { base, dv: digitoChave(base), chave: base + digitoChave(base) }
}

const hypoteses = {
  cpfPadLeft: chave(cpf),
  cpfRaw14slice: chave(cpf.padEnd(14, '0')),
  cpfNoPadWrong: (() => {
    const base = `${cUF}2611${cpf}55${serie.padStart(3, '0')}${nNF.padStart(9, '0')}${tpEmis}${cNF}`
    return { base, len: base.length, dv: base.length === 43 ? digitoChave(base) : null }
  })(),
  destCnpj: chave(destCnpj),
  aammUtc: chave(cpf, '2611'),
  serieUnpaddedConcat: (() => {
    // bug: forget to pad serie/nNF
    const base = `${cUF}2611${cpf.padStart(14, '0')}55${serie}${nNF}${tpEmis}${cNF.padStart(8, '0')}`
    return { base, len: base.length, dv: base.length === 43 ? digitoChave(base) : null }
  })(),
  cNFFromId: id.slice(35, 43),
  id,
  xMun,
  matchId: chave(cpf).chave === id,
}
console.log(JSON.stringify(hypoteses, null, 2))
