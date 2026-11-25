import { backfillFolhaDeDespesas, cancelarItemFolhaPorOrigem, ORIGEM_FOLHA_DESPESA } from '../lib/rh-folha-motorista'
import { PrismaClient } from '@prisma/client'

const p = new PrismaClient()
async function main() {
  await cancelarItemFolhaPorOrigem(ORIGEM_FOLHA_DESPESA, '1f468062-9fa0-4310-b902-be4c03bc6c47')
  for (const c of ['b39a658b-e605-4311-982d-0e6fbf2fa48b', '74c58ba5-7f5b-4d5e-89fd-67ee9678161c']) {
    console.log(c, await backfillFolhaDeDespesas(c))
  }
  const left = await p.itemFolhaMotorista.findMany({
    where: {
      OR: [{ descricao: { contains: 'LUIS' } }, { descricao: { contains: 'HONOR' } }],
    },
  })
  console.log('restantes na folha', left.length, left.map((x) => x.descricao))
}
main()
  .catch(console.error)
  .finally(() => p.$disconnect())
