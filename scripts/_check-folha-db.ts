import { PrismaClient } from '@prisma/client'
const p = new PrismaClient()
async function main() {
  const rows = await p.despesaTransporte.findMany({
    where: {
      contaId: '74c58ba5-7f5b-4d5e-89fd-67ee9678161c',
      OR: [
        { detalheDespesa: { contains: 'SALARIO' } },
        { detalheDespesa: { contains: 'REAL ACESS' } },
        { AND: [{ data: new Date('2026-10-14T12:00:00.000Z') }, { veiculoPlaca: 'BEH6A13' }] },
      ],
    },
    orderBy: [{ data: 'asc' }, { detalheDespesa: 'asc' }],
  })
  console.log(
    JSON.stringify(
      rows.map((r) => ({
        d: r.data.toISOString().slice(0, 10),
        v: r.valor,
        p: r.veiculoPlaca,
        m: r.motoristaNome,
        c: r.categoria,
        det: r.detalheDespesa,
      })),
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
