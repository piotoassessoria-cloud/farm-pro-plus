import { PrismaClient } from '@prisma/client'

function digitoChave(base) {
  let soma = 0
  let peso = 2
  for (let i = base.length - 1; i >= 0; i -= 1) {
    soma += Number(base[i]) * peso
    peso = peso === 9 ? 2 : peso + 1
  }
  const digito = 11 - (soma % 11)
  return digito >= 10 ? 0 : digito
}

const p = new PrismaClient()
const notas = await p.notaFiscal.findMany({ orderBy: { updatedAt: 'desc' }, take: 8 })
for (const n of notas) {
  const ch = String(n.chaveAcesso || '').replace(/\D/g, '')
  const base = ch.slice(0, 43)
  const dv = ch.length >= 43 ? digitoChave(base) : null
  console.log({
    numero: n.numeroNota,
    serie: n.serie,
    status: n.status,
    cStat: n.cStat,
    motivo: n.motivoSefaz,
    chave: ch,
    len: ch.length,
    dvChave: ch.slice(43),
    dvCalc: dv == null ? null : String(dv),
    ok: ch.length === 44 && ch.slice(43) === String(dv),
    partes: ch.length >= 43
      ? {
          cUF: ch.slice(0, 2),
          AAMM: ch.slice(2, 6),
          doc: ch.slice(6, 20),
          mod: ch.slice(20, 22),
          serieCh: ch.slice(22, 25),
          nNF: ch.slice(25, 34),
          tpEmis: ch.slice(34, 35),
          cNF: ch.slice(35, 43),
        }
      : null,
  })
}
await p.$disconnect()
