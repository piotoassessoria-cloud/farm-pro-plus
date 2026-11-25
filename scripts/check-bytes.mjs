import { readFileSync } from "node:fs"
import { digitoChave } from "../lib/nfe/chave.ts"
const xml = readFileSync("scripts/nfe-left-dump.xml")
const text = xml.toString("utf8")
const id = text.match(/Id="NFe(\d{44})"/)[1]
const cDV = text.match(/<cDV>(\d)<\/cDV>/)[1]
const cNF = text.match(/<cNF>(\d+)<\/cNF>/)[1]
const cpf = text.match(/<emit>[\s\S]*?<CPF>(\d+)<\/CPF>/)[1]
console.log({
  id,
  idLen: id.length,
  cDV,
  cNF,
  cpf,
  cpfLen: cpf.length,
  dv: digitoChave(id.slice(0,43)),
  fileHasBom: xml[0]===0xEF,
  idInFile: text.includes("NFe"+id),
})
// show nearby bytes around Id=
const idx = text.indexOf("Id=\"NFe")
console.log(JSON.stringify(text.slice(idx, idx+60)))
