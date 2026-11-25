import { PrismaClient } from '@prisma/client'

const p = new PrismaClient()
await p.configuracaoEmissor.upsert({
  where: { id: 'default' },
  create: { id: 'default', serieAtual: 920 },
  update: { serieAtual: 920 },
})
const c = await p.configuracaoEmissor.findUnique({ where: { id: 'default' } })
const n = await p.notaFiscal.findFirst({ where: { numeroNota: 1 }, orderBy: { updatedAt: 'desc' } })
const payload = JSON.parse(n?.payload || '{}')
console.log({
  configSerie: c?.serieAtual,
  nota: {
    serie: n?.serie,
    chave: n?.chaveAcesso,
    status: n?.status,
    protocolo: payload.protocolo,
    cStat: payload.cStat,
  },
})
await p.$disconnect()
