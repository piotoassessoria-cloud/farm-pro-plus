import { PrismaClient } from '@prisma/client'
import { consultarCadastroSefaz } from '../lib/nfe/consulta-cadastro.ts'

const p = new PrismaClient()
const n = await p.notaFiscal.findFirst({ where: { numeroNota: 1 }, orderBy: { updatedAt: 'desc' } })
const prod = await p.produtor.findUnique({ where: { id: n.produtorId } })
const r = await consultarCadastroSefaz({
  uf: 'PA',
  documento: prod.documento,
  ie: prod.inscricaoEstadual || '159338646',
  certificadoPfx: prod.certificadoPfx,
  certificadoSenha: prod.certificadoSenha,
  ambiente: 'homologacao',
})
console.log(JSON.stringify(r, null, 2))
await p.$disconnect()
