import { digitoChave } from '../lib/nfe/chave.ts'
import { PrismaClient } from '@prisma/client'
import { abrirCertificado } from '../lib/nfe/certificado.ts'
import { X509Certificate } from 'node:crypto'

const base = '1526110000160257514255001000000001138055344'
const chave = base + digitoChave(base)
console.log({ base, dv: digitoChave(base), chave, len: chave.length })

// Recompute weight by weight for audit
let soma = 0
let peso = 2
const detalhe = []
for (let i = base.length - 1; i >= 0; i -= 1) {
  const d = Number(base[i])
  detalhe.push({ i, d, peso, prod: d * peso })
  soma += d * peso
  peso = peso === 9 ? 2 : peso + 1
}
console.log({ soma, resto: soma % 11, digito: 11 - (soma % 11) >= 10 ? 0 : 11 - (soma % 11) })

const p = new PrismaClient()
const n = await p.notaFiscal.findFirst({ where: { numeroNota: 1 }, orderBy: { updatedAt: 'desc' } })
const prod = await p.produtor.findUnique({ where: { id: n.produtorId } })
const cert = abrirCertificado(prod.certificadoPfx, prod.certificadoSenha)
const x509 = new X509Certificate(cert.certificadoPem)
console.log({
  subject: x509.subject,
  docProdutor: prod.documento,
  ie: prod.inscricaoEstadual,
})
await p.$disconnect()
