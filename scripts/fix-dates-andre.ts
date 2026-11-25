import fs from 'fs'
import path from 'path'

const p = path.join(__dirname, 'data-andre-despesas-print.json')
const j = JSON.parse(fs.readFileSync(p, 'utf8'))
const rows = j.despesas as Array<{
  data: string
  detalhe: string
  valor: number
  placa: string
  categoria: string
  hodometro?: number | null
}>

function move(pred: (r: (typeof rows)[0]) => boolean, data: string) {
  for (const r of rows) if (pred(r)) r.data = data
}

move((r) => Math.abs(r.valor - 4343.11) < 0.01 && r.placa === 'BEH6A11', '2026-09-27')
move((r) => Math.abs(r.valor - 4384.64) < 0.01 && r.placa === 'BEH6A13', '2026-10-14')
move(
  (r) => Math.abs(r.valor - 241.18) < 0.01 && r.placa === 'BEH5A07' && r.categoria === 'ARLA',
  '2026-09-29',
)
move((r) => Math.abs(r.valor - 1814.88) < 0.01 && r.placa === 'BEH5A07', '2026-09-20')
move((r) => Math.abs(r.valor - 106.86) < 0.01 && r.placa === 'BEH6A13', '2026-09-22')
move(
  (r) => Math.abs(r.valor - 1500) < 0.01 && /QUINTA/i.test(r.detalhe),
  '2026-10-16',
)
move(
  (r) =>
    Math.abs(r.valor - 70) < 0.01 &&
    /LUBRIF/i.test(r.detalhe) &&
    r.placa === 'BEH5A07',
  '2026-10-16',
)
move((r) => Math.abs(r.valor - 2464.56) < 0.01 && r.placa === 'BEH6A13', '2026-10-20')
move((r) => Math.abs(r.valor - 4333.74) < 0.01 && r.placa === 'BEH6A13', '2026-10-01')

const byCat: Record<string, { n: number; v: number }> = {}
let total = 0
for (const r of rows) {
  total += r.valor
  byCat[r.categoria] = byCat[r.categoria] || { n: 0, v: 0 }
  byCat[r.categoria].n++
  byCat[r.categoria].v += r.valor
}
j.totais = {
  count: rows.length,
  somaValor: total,
  semInvestimento: total - (byCat.INVESTIMENTO?.v || 0),
  alvoCount: 206,
  alvoOperacional: 1051235.91,
  porCategoria: Object.fromEntries(Object.entries(byCat).map(([c, x]) => [c, x.v])),
}
fs.writeFileSync(p, JSON.stringify(j, null, 2))
console.log(JSON.stringify({ count: rows.length, total, byCat }, null, 2))
