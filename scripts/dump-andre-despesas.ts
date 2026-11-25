import { PrismaClient } from '@prisma/client'
import fs from 'fs'
import path from 'path'

const p = new PrismaClient()

async function main() {
  const all = await p.despesaTransporte.findMany({
    where: { contaId: '74c58ba5-7f5b-4d5e-89fd-67ee9678161c' },
    orderBy: [{ data: 'asc' }, { detalheDespesa: 'asc' }],
  })
  const rows = all.map((d) => ({
    data: d.data.toISOString().slice(0, 10),
    detalhe: d.detalheDespesa,
    qtd: d.qtd,
    valor: d.valor,
    hodometro: d.hodometroKm,
    placa: d.veiculoPlaca,
    motorista: d.motoristaNome,
    categoria: d.categoria,
    codigoViagem: d.codigoViagem,
  }))
  const out = path.join(__dirname, '_dump-andre-despesas-db.json')
  fs.writeFileSync(out, JSON.stringify(rows, null, 2))
  const byDay: Record<string, number> = {}
  for (const r of rows) byDay[r.data] = (byDay[r.data] || 0) + 1
  console.log(JSON.stringify({ count: rows.length, byDay, out }, null, 2))
}

main()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(async () => {
    await p.$disconnect()
  })
