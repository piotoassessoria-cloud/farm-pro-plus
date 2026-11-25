import { PrismaClient } from '@prisma/client'
import { readFileSync, writeFileSync } from 'node:fs'
import { abrirCertificado } from '../lib/nfe/certificado.ts'
import { enviarLote } from '../lib/nfe/sefaz.ts'
import https from 'node:https'
import tls from 'node:tls'
import { join } from 'node:path'
import { urlsSefaz } from '../lib/ambiente.ts'

const p = new PrismaClient()
const n = await p.notaFiscal.findFirst({ where: { numeroNota: 1 }, orderBy: { updatedAt: 'desc' } })
const prod = await p.produtor.findUnique({ where: { id: n.produtorId } })
const cert = abrirCertificado(prod.certificadoPfx, prod.certificadoSenha)
const nfeAssinada = readFileSync('scripts/nfe-assinada-debug.xml', 'utf8')

const idLote = String(Date.now()).slice(-15)
const enviNFe = `<enviNFe xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00"><idLote>${idLote}</idLote><indSinc>1</indSinc>${nfeAssinada}</enviNFe>`
const envelope = `<?xml version="1.0" encoding="utf-8"?><soap12:Envelope xmlns:soap12="http://www.w3.org/2003/05/soap-envelope"><soap12:Body><nfeDadosMsg xmlns="http://www.portalfiscal.inf.br/nfe/wsdl/NFeAutorizacao4">${enviNFe}</nfeDadosMsg></soap12:Body></soap12:Envelope>`

const destino = new URL(urlsSefaz('homologacao').nfeAutorizacao)
const ca = [...tls.rootCertificates, readFileSync(join(process.cwd(), 'lib/nfe/icp-brasil-v10.pem'), 'utf8')]
const resposta = await new Promise((resolve, reject) => {
  const req = https.request({
    hostname: destino.hostname,
    path: `${destino.pathname}${destino.search}`,
    method: 'POST',
    key: cert.chavePem,
    cert: cert.cadeiaPem,
    ca,
    minVersion: 'TLSv1.2',
    headers: {
      'Content-Type': 'application/soap+xml; charset=utf-8; action="http://www.portalfiscal.inf.br/nfe/wsdl/NFeAutorizacao4/nfeAutorizacaoLote"',
      'Content-Length': Buffer.byteLength(envelope),
    },
    timeout: 60_000,
  }, (res) => {
    const partes = []
    res.on('data', (p) => partes.push(p))
    res.on('end', () => resolve(Buffer.concat(partes).toString('utf8')))
  })
  req.on('error', reject)
  req.write(envelope)
  req.end()
})

writeFileSync('scripts/sefaz-resposta-253.xml', resposta)
console.log(resposta.slice(0, 3000))
await p.$disconnect()
