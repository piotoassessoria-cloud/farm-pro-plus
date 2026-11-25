import { readFileSync } from 'node:fs'
import { digitoChave } from '../lib/nfe/chave.ts'

const xml = readFileSync('scripts/nfe-assinada-debug.xml', 'utf8')
const id = xml.match(/Id="NFe(\d{44})"/)[1]
const cDV = xml.match(/<cDV>(\d)<\/cDV>/)[1]
const cUF = xml.match(/<cUF>(\d+)<\/cUF>/)[1]
const cNF = xml.match(/<cNF>(\d+)<\/cNF>/)[1]
const serie = xml.match(/<serie>(\d+)<\/serie>/)[1]
const nNF = xml.match(/<nNF>(\d+)<\/nNF>/)[1]
const tpEmis = xml.match(/<tpEmis>(\d)<\/tpEmis>/)[1]
const dhEmi = xml.match(/<dhEmi>([^<]+)<\/dhEmi>/)[1]
const emit = xml.match(/<emit>[\s\S]*?<\/emit>/)[0]
const cpf = emit.match(/<CPF>(\d+)<\/CPF>/)[1]
const aamm = `${dhEmi.slice(2, 4)}${dhEmi.slice(5, 7)}`
const doc = cpf.padStart(14, '0')
const base = `${cUF}${aamm}${doc}55${serie.padStart(3, '0')}${nNF.padStart(9, '0')}${tpEmis}${cNF.padStart(8, '0')}`
const uri = xml.match(/URI="([^"]+)"/)?.[1]
console.log({
  id,
  cDV,
  cpf,
  doc,
  aamm,
  base,
  dv: digitoChave(base),
  idMatch: id === `${base}${digitoChave(base)}`,
  uri,
  idBytes: Buffer.from(id).toString('hex'),
})
