import { PrismaClient } from '@prisma/client'

const p = new PrismaClient()
const CONTA = '74c58ba5-7f5b-4d5e-89fd-67ee9678161c'

async function main() {
  const all = await p.despesaTransporte.findMany({
    where: { contaId: CONTA },
    orderBy: [{ data: 'asc' }, { detalheDespesa: 'asc' }],
  })

  const sal = all.filter((r) => /SALARIO/i.test(r.detalheDespesa))
  console.log(
    'salarios',
    sal.map((r) => ({
      id: r.id,
      d: r.data.toISOString(),
      p: r.veiculoPlaca,
      m: r.motoristaNome,
      v: r.valor,
      det: r.detalheDespesa.slice(0, 50),
    })),
  )

  const d14 = all.filter(
    (r) =>
      r.veiculoPlaca === 'BEH6A13' &&
      r.data.toISOString().startsWith('2026-10-14') &&
      /PARAGOMINAS/i.test(r.detalheDespesa),
  )
  console.log(
    '14/out BEH6A13',
    d14.map((r) => ({ id: r.id, v: r.valor, c: r.categoria, q: r.qtd })),
  )

  // gualter dups on 24/09
  const g24 = sal.filter(
    (r) =>
      r.data.toISOString().startsWith('2026-09-24') &&
      r.veiculoPlaca === 'BEH6A11' &&
      Math.abs(r.valor - 6000) < 0.01,
  )
  console.log('gualter24 count', g24.length)

  if (g24.length >= 2) {
    const marcelo = await p.motorista.findFirst({ where: { contaId: CONTA, nome: 'MARCELO' } })
    const id = g24[1].id
    await p.despesaTransporte.update({
      where: { id },
      data: {
        veiculoPlaca: 'BEH6A13',
        motoristaId: marcelo?.id || null,
        motoristaNome: 'MARCELO',
      },
    })
    console.log('fixed gualter dup -> marcelo', id)
  }

  // if two diesel 4384.64, keep one
  const diesels = all.filter((r) => Math.abs(r.valor - 4384.64) < 0.01)
  console.log(
    'diesel 4384',
    diesels.map((r) => ({ id: r.id, d: r.data.toISOString().slice(0, 10), p: r.veiculoPlaca })),
  )
  if (diesels.length > 1) {
    for (const extra of diesels.slice(1)) {
      await p.abastecimento.deleteMany({ where: { despesaId: extra.id } })
      await p.lancamentoFinanceiro.deleteMany({
        where: { origemTipo: 'DESPESA_TRANSPORTE', origemId: extra.id },
      })
      await p.despesaTransporte.delete({ where: { id: extra.id } })
      console.log('removed dup diesel', extra.id)
    }
  }

  const agg = await p.despesaTransporte.aggregate({
    where: { contaId: CONTA },
    _sum: { valor: true },
    _count: true,
  })
  const byCat = await p.despesaTransporte.groupBy({
    by: ['categoria'],
    where: { contaId: CONTA },
    _sum: { valor: true },
    _count: true,
  })
  console.log(
    JSON.stringify(
      {
        agg,
        diesel: byCat.find((c) => c.categoria === 'DIESEL'),
        milho: byCat.find((c) => c.categoria === 'MILHO'),
        sal24: (
          await p.despesaTransporte.findMany({
            where: { contaId: CONTA, detalheDespesa: { contains: 'SALARIO' } },
          })
        )
          .filter((r) => r.data.toISOString().startsWith('2026-09-24'))
          .map((r) => ({ p: r.veiculoPlaca, m: r.motoristaNome })),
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
