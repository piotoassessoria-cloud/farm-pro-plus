import { PrismaClient } from '@prisma/client'

const p = new PrismaClient()
const n = await p.notaFiscal.findFirst({ where: { numeroNota: 1 }, orderBy: { updatedAt: 'desc' } })
const payload = JSON.parse(n?.payload || '{}')
console.log(JSON.stringify({
  id: n?.id,
  chaveColuna: n?.chaveAcesso,
  chavePayload: payload.chaveAcesso,
  total: n?.total,
  status: n?.status,
  cStat: payload.cStat,
  motivo: payload.motivoSefaz,
  produtosLen: Array.isArray(payload.produtos) ? payload.produtos.length : null,
  produtos: payload.produtos,
  dataEmissao: n?.dataEmissao || payload.dataEmissao,
  emitenteIe: payload.ieEmitente,
}, null, 2))
await p.$disconnect()
