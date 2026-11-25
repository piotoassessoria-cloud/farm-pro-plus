import { PrismaClient } from '@prisma/client'

const p = new PrismaClient()

async function main() {
  const all = await p.despesaTransporte.findMany({
    where: { contaId: '74c58ba5-7f5b-4d5e-89fd-67ee9678161c' },
    orderBy: { data: 'asc' },
  })
  const bySeed = all.filter((d) => (d.reciboNf || '').includes('SEED'))
  const notSeed = all.filter((d) => !(d.reciboNf || '').includes('SEED'))
  console.log(
    JSON.stringify(
      {
        total: all.length,
        seed: bySeed.length,
        notSeed: notSeed.length,
        notSeedSample: notSeed.slice(0, 8).map((d) => ({
          d: d.data,
          v: d.valor,
          det: d.detalheDespesa,
          cat: d.categoria,
          recibo: d.reciboNf,
        })),
      },
      null,
      2,
    ),
  )
}

main()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(async () => {
    await p.$disconnect()
  })
