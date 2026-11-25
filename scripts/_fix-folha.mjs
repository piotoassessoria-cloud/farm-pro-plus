import fs from 'fs'
const p = 'scripts/data-andre-despesas-print.json'
const j = JSON.parse(fs.readFileSync(p, 'utf8'))
for (const r of j.despesas) {
  if (r.data === '2026-09-04' && /SALARIO/i.test(r.detalhe)) {
    r.categoria = 'INVESTIMENTO'
  }
}
const byCat = {}
let total = 0
for (const r of j.despesas) {
  total += r.valor
  byCat[r.categoria] = byCat[r.categoria] || { n: 0, v: 0 }
  byCat[r.categoria].n++
  byCat[r.categoria].v += r.valor
}
j.totais.count = j.despesas.length
j.totais.somaValor = total
j.totais.semInvestimento = total - (byCat.INVESTIMENTO?.v || 0)
j.totais.porCategoria = Object.fromEntries(Object.entries(byCat).map(([c, x]) => [c, x.v]))
fs.writeFileSync(p, JSON.stringify(j, null, 2))
console.log(
  JSON.stringify(
    {
      count: j.despesas.length,
      total,
      semInvest: j.totais.semInvestimento,
      FOLHA: byCat.FOLHA,
      DIESEL: byCat.DIESEL,
      RODAGEM: byCat.RODAGEM,
      INVESTIMENTO: byCat.INVESTIMENTO,
      diffOp: j.totais.semInvestimento - 1051235.91,
      diffDiesel: (byCat.DIESEL?.v || 0) - 144719.44,
      diffFolha: (byCat.FOLHA?.v || 0) - 37500,
    },
    null,
    2,
  ),
)
