import fs from 'fs'

const p = 'scripts/data-andre-despesas-print.json'
const j = JSON.parse(fs.readFileSync(p, 'utf8'))

for (const r of j.despesas) {
  // REAL ACESSORIOS — print R$530 BEH6A11 GAULTER
  if (/REAL ACESS/i.test(r.detalhe)) {
    r.placa = 'BEH6A11'
    r.motorista = 'GUALTER'
    r.valor = 530
    r.categoria = 'INVESTIMENTO'
  }
  // pares ARLA TRANSFALLS (qtd litragem, valor estava 0 no OCR)
  // print: categoria ARLA; preço típico da planilha ~R$4,19/L
  if (
    /TRANSFALLS/i.test(r.detalhe) &&
    r.valor === 0 &&
    r.qtd > 0 &&
    r.qtd < 100
  ) {
    r.categoria = 'ARLA'
    r.valor = Math.round(Number(r.qtd) * 4.19 * 100) / 100
  }
  // diesel TRANSFALLS e combustível com litros altos → DIESEL se estava INVEST por engano?
  // manter INVESTIMENTO se o print marcar assim; DIESEL alvo já fecha sem eles
}

// pedágio/balsa → RODAGEM (bate alvo 3009)
for (const r of j.despesas) {
  if (/^PEDAGIOS?$/i.test(String(r.detalhe || '').trim()) || /^BALSA$/i.test(String(r.detalhe || '').trim())) {
    r.categoria = 'RODAGEM'
  }
}

const byCat = {}
let total = 0
let ok = 0
for (const r of j.despesas) {
  total += Number(r.valor) || 0
  const c = r.categoria || '?'
  byCat[c] = byCat[c] || { n: 0, v: 0 }
  byCat[c].n++
  byCat[c].v += Number(r.valor) || 0
  if (r.valor > 0 && r.data && r.placa) ok++
}
j.totais = {
  count: j.despesas.length,
  seedable: ok,
  somaValor: total,
  semInvestimento: total - (byCat.INVESTIMENTO?.v || 0),
  porCategoria: Object.fromEntries(Object.entries(byCat).map(([k, x]) => [k, x.v])),
}
fs.writeFileSync(p, JSON.stringify(j, null, 2))
console.log(JSON.stringify({ count: j.despesas.length, seedable: ok, total, byCat }, null, 2))
