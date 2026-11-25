import { PrismaClient } from '@prisma/client'
import fs from 'fs'
import path from 'path'

const p = new PrismaClient()
const CONTA = '74c58ba5-7f5b-4d5e-89fd-67ee9678161c'

async function main() {
  const all = await p.despesaTransporte.findMany({
    where: { contaId: CONTA },
    select: {
      id: true,
      data: true,
      detalheDespesa: true,
      valor: true,
      categoria: true,
      reciboNf: true,
      codigoViagem: true,
    },
    orderBy: { data: 'asc' },
  })
  const byCat: Record<string, { n: number; v: number }> = {}
  let total = 0
  for (const d of all) {
    total += d.valor || 0
    const k = d.categoria || '?'
    byCat[k] = byCat[k] || { n: 0, v: 0 }
    byCat[k].n++
    byCat[k].v += d.valor || 0
  }

  const jsonPath = path.join(__dirname, 'data-andre-pdf-despesas.json')
  const raw = JSON.parse(fs.readFileSync(jsonPath, 'utf8'))
  const json = (raw.despesas || raw) as Array<{ valor: number }>
  const jsonTotal = json.reduce((s, x) => s + (x.valor || 0), 0)

  console.log(
    JSON.stringify(
      {
        banco: { count: all.length, total },
        jsonSeed: { count: json.length, total: jsonTotal },
        alvoPrint: { count: 206, total: 1051235 },
        diffCount: all.length - 206,
        diffTotal: total - 1051235,
        byCat,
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
