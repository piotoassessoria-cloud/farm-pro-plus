import { backfillFolhaDeDespesas } from '../lib/rh-folha-motorista'
import { PrismaClient } from '@prisma/client'

const p = new PrismaClient()
async function main() {
  const contas = await p.despesaTransporte.findMany({
    where: { categoria: 'FOLHA' },
    distinct: ['contaId'],
    select: { contaId: true },
  })
  for (const c of contas) {
    const r = await backfillFolhaDeDespesas(c.contaId)
    console.log(c.contaId, r)
  }
  console.log('itens', await p.itemFolhaMotorista.count())
}
main()
  .catch(console.error)
  .finally(() => p.$disconnect())
