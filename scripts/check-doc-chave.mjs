import { PrismaClient } from '@prisma/client'

const p = new PrismaClient()
const notas = await p.notaFiscal.findMany({ orderBy: { updatedAt: 'desc' }, take: 5 })
for (const n of notas) {
  const prod = await p.produtor.findUnique({ where: { id: n.produtorId } })
  const ch = String(n.chaveAcesso || '').replace(/\D/g, '')
  const docProd = String(prod?.documento || '').replace(/\D/g, '')
  const docChave = ch.slice(6, 20)
  const docPad = docProd.padStart(14, '0').slice(-14)
  console.log({
    numero: n.numeroNota,
    serie: n.serie,
    docProdutor: docProd,
    lenDoc: docProd.length,
    docChave,
    docPad,
    confere: docChave === docPad,
    nome: prod?.nome,
    uf: prod?.uf,
    chave: ch,
  })
}
await p.$disconnect()
