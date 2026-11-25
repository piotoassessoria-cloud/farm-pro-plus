import { PrismaClient } from '@prisma/client'
import { abrirCertificado } from '../lib/nfe/certificado.ts'
import https from 'node:https'
import tls from 'node:tls'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { digitoChave } from '../lib/nfe/chave.ts'

const p = new PrismaClient()
const n = await p.notaFiscal.findFirst({ where: { numeroNota: 1 }, orderBy: { updatedAt: 'desc' } })
const prod = await p.produtor.findUnique({ where: { id: n.produtorId } })
const cert = abrirCertificado(prod.certificadoPfx, prod.certificadoSenha)
const ie = (prod.inscricaoEstadual || '159338646').replace(/\D/g, '')
const consCad = `<ConsCad xmlns="http://www.portalfiscal.inf.br/nfe" versao="2.00"><infCons><xServ>CONS-CAD</xServ><UF>PA</UF><IE>${ie}</IE></infCons></ConsCad>`
const envelope = `<?xml version="1.0" encoding="utf-8"?><soap12:Envelope xmlns:soap12="http://www.w3.org/2003/05/soap-envelope"><soap12:Body><nfeDadosMsg xmlns="http://www.portalfiscal.inf.br/nfe/wsdl/CadConsultaCadastro4">${consCad}</nfeDadosMsg></soap12:Body></soap12:Envelope>`
const destino = new URL('https://cad-homologacao.svrs.rs.gov.br/ws/cadconsultacadastro/cadconsultacadastro4.asmx')
const ca = [...tls.rootCertificates, readFileSync(join(process.cwd(), 'lib/nfe/icp-brasil-v10.pem'), 'utf8')]
const resposta = await new Promise((resolve, reject) => {
  const req = https.request({
    hostname: destino.hostname,
    path: destino.pathname,
    method: 'POST',
    key: cert.chavePem,
    cert: cert.cadeiaPem,
    ca,
    minVersion: 'TLSv1.2',
    headers: {
      'Content-Type': 'application/soap+xml; charset=utf-8; action="http://www.portalfiscal.inf.br/nfe/wsdl/CadConsultaCadastro4/consultaCadastro"',
      'Content-Length': Buffer.byteLength(envelope),
    },
  }, (res) => {
    const partes = []
    res.on('data', (x) => partes.push(x))
    res.on('end', () => resolve(Buffer.concat(partes).toString('utf8')))
  })
  req.on('error', reject)
  req.write(envelope)
  req.end()
})
writeFileSync('scripts/cadastro-raw.xml', resposta)
const inf = (resposta.match(/<infCad[\s\S]*?<\/infCad>/) || [])[0] || ''
console.log(inf)
const alts = [
  '00001602575142',
  '01602575142'.padStart(14, '0'),
  '00001602575140', // cnpj-corrected
]
for (const doc of alts) {
  const base = `152611${doc}55001000000001138055344`
  console.log(doc, digitoChave(base), base + digitoChave(base))
}
await p.$disconnect()
