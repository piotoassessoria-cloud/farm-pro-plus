import fs from 'fs'
import path from 'path'

const p = path.join(__dirname, 'data-andre-despesas-print.json')
const j = JSON.parse(fs.readFileSync(p, 'utf8'))
const rows = j.despesas as Array<{
  data: string
  detalhe: string
  qtd: number | null
  valor: number
  hodometro: number | null
  placa: string
  motorista: string
  categoria: string
  codigoViagem: string | null
  fechado?: boolean
}>

for (const r of rows) {
  // pedágio/balsa → RODAGEM
  if (/^PEDAGIOS?$/i.test(r.detalhe.trim()) || /^BALSA$/i.test(r.detalhe.trim())) {
    r.categoria = 'RODAGEM'
  }
  // salário Adalberto 04/09 estava como INVESTIMENTO
  if (
    r.data === '2026-09-04' &&
    /SALARIO/i.test(r.detalhe) &&
    r.placa === 'BEH5A07'
  ) {
    r.categoria = 'FOLHA'
    r.motorista = 'ADALBERTO'
  }
  // 24/09: print é GUALTER (A11) + MARCELO (A13), não Adalberto
  if (
    r.data === '2026-09-24' &&
    /SALARIO/i.test(r.detalhe) &&
    r.placa === 'BEH5A07'
  ) {
    r.placa = 'BEH6A13'
    r.motorista = 'MARCELO'
    r.categoria = 'FOLHA'
  }
  // 09/out: lançamento cheio R$6.000 (vale é observação)
  if (r.data === '2026-10-09' && r.categoria === 'FOLHA' && Math.abs(r.valor - 5000) < 0.01) {
    r.valor = 6000
  }
  // diesel print 14/out 4141,90
  if (
    r.data === '2026-10-14' &&
    r.placa === 'BEH5A07' &&
    r.categoria === 'DIESEL' &&
    Math.abs(r.valor - 4141) < 0.01
  ) {
    r.valor = 4141.9
  }
}

function soft(r: (typeof rows)[0]) {
  return `${r.data}|${r.placa}|${Number(r.valor).toFixed(2)}`
}
const seen = new Set(rows.map(soft))

const extras = [
  {
    data: '2026-09-01',
    detalhe: 'ABASTECIMENTO STI',
    qtd: 55.15,
    valor: 169.92,
    hodometro: 292905,
    placa: 'BEH6A11',
    motorista: 'GUALTER',
    categoria: 'INVESTIMENTO',
    codigoViagem: null,
    fechado: true,
  },
  // se já existir, soft key evita duplicar
]

// Conferir se STI 169,92 já está
const hasSti = rows.some(
  (r) => r.data === '2026-09-01' && Math.abs(r.valor - 169.92) < 0.01,
)
if (!hasSti) {
  rows.push(extras[0] as (typeof rows)[0])
}

// Gualter salário 24/09 — garantir (se só Marcelo ficou após correção)
const sal24 = rows.filter((r) => r.data === '2026-09-24' && /SALARIO/i.test(r.detalhe))
const hasGualter24 = sal24.some((r) => r.placa === 'BEH6A11')
const hasMarcelo24 = sal24.some((r) => r.placa === 'BEH6A13')
if (!hasGualter24) {
  const row = {
    data: '2026-09-24',
    detalhe: '5 SALARIO VENCIMENTO 23/09 DESCONTADO $1000 VALE',
    qtd: 1,
    valor: 6000,
    hodometro: null,
    placa: 'BEH6A11',
    motorista: 'GUALTER',
    categoria: 'FOLHA',
    codigoViagem: null,
    fechado: true,
  }
  if (!seen.has(soft(row))) rows.push(row)
}
if (!hasMarcelo24) {
  const row = {
    data: '2026-09-24',
    detalhe: '5 SALARIO VENCIMENTO 23/09 DESCONTADO $1000 VALE',
    qtd: 1,
    valor: 6000,
    hodometro: null,
    placa: 'BEH6A13',
    motorista: 'MARCELO',
    categoria: 'FOLHA',
    codigoViagem: null,
    fechado: true,
  }
  if (!seen.has(soft(row))) rows.push(row)
}

rows.sort((a, b) => a.data.localeCompare(b.data) || a.placa.localeCompare(b.placa) || a.valor - b.valor)

const byCat: Record<string, { n: number; v: number }> = {}
let total = 0
for (const r of rows) {
  total += r.valor
  byCat[r.categoria] = byCat[r.categoria] || { n: 0, v: 0 }
  byCat[r.categoria].n++
  byCat[r.categoria].v += r.valor
}

j.despesas = rows
j.totais = {
  count: rows.length,
  somaValor: total,
  semInvestimento: total - (byCat.INVESTIMENTO?.v || 0),
  alvoCount: 206,
  alvoOperacional: 1051235.91,
  porCategoria: Object.fromEntries(Object.entries(byCat).map(([c, x]) => [c, x.v])),
  alvos: {
    DIESEL: 144719.44,
    MILHO: 824525.85,
    FOLHA: 37500,
    SEGUROS: 18852.87,
    PNEUS: 240,
    MANUTENCAO: 14991,
    RODAGEM: 3009,
  },
}
fs.writeFileSync(p, JSON.stringify(j, null, 2))

const diffs: Record<string, number> = {}
for (const [k, t] of Object.entries(j.totais.alvos)) {
  diffs[k] = (byCat[k]?.v || 0) - (t as number)
}
console.log(
  JSON.stringify(
    {
      count: rows.length,
      total,
      semInvest: j.totais.semInvestimento,
      byCat,
      diffs,
      folhaRows: rows
        .filter((r) => r.categoria === 'FOLHA')
        .map((r) => `${r.data} ${r.placa} ${r.valor}`),
    },
    null,
    2,
  ),
)
