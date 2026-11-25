/**
 * Une _part-despesas-1-5.json + _part-despesas-6-10.json (extração visual dos prints),
 * deduplica e grava data-andre-despesas-print.json.
 */
import fs from 'fs'
import path from 'path'

type Row = {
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
}

function loadPart(name: string): Row[] {
  const raw = JSON.parse(fs.readFileSync(path.join(__dirname, name), 'utf8'))
  return (Array.isArray(raw) ? raw : raw.despesas || []) as Row[]
}

function normCat(c: string) {
  const u = String(c || '')
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
  if (u.startsWith('DIESEL')) return 'DIESEL'
  if (u.startsWith('ARLA')) return 'ARLA'
  if (u.startsWith('MANUT')) return 'MANUTENCAO'
  if (u.startsWith('PNEU')) return 'PNEUS'
  if (u.startsWith('SEGURO')) return 'SEGUROS'
  if (u.startsWith('FOLHA') || u.startsWith('SALARIO')) return 'FOLHA'
  if (u.startsWith('COMISS')) return 'COMISSOES'
  if (u.startsWith('INVEST')) return 'INVESTIMENTO'
  if (u.startsWith('MILHO')) return 'MILHO'
  if (u.startsWith('RODAG') || u === 'PEDAGIO' || u === 'BALSA') return 'RODAGEM'
  return u || 'RODAGEM'
}

function normMot(m: string) {
  const u = String(m || '').toUpperCase()
  if (/GUAL|GAUL|GAUT/.test(u)) return 'GUALTER'
  if (/MARC/.test(u)) return 'MARCELO'
  if (/ADAL/.test(u)) return 'ADALBERTO'
  return u
}

function softKey(r: Row) {
  return `${r.data}|${r.placa}|${Number(r.valor).toFixed(2)}`
}

const parts = [...loadPart('_part-despesas-1-5.json'), ...loadPart('_part-despesas-6-10.json')]

const rows: Row[] = []
const seen = new Set<string>()
for (const raw of parts) {
  if (!raw || !(Number(raw.valor) > 0)) continue
  let placa = String(raw.placa || '')
    .replace(/\s/g, '')
    .toUpperCase()
  if (!/^BEH/.test(placa)) continue
  const r: Row = {
    data: raw.data,
    detalhe: String(raw.detalhe || '').trim(),
    qtd: raw.qtd == null || Number.isNaN(Number(raw.qtd)) ? null : Number(raw.qtd),
    valor: Number(raw.valor),
    hodometro:
      raw.hodometro == null || Number.isNaN(Number(raw.hodometro)) ? null : Number(raw.hodometro),
    placa,
    motorista: normMot(raw.motorista),
    categoria: normCat(raw.categoria),
    codigoViagem: raw.codigoViagem || null,
    fechado: raw.fechado !== false,
  }
  // correções pontuais dos prints
  if (/REAL ACESS/i.test(r.detalhe)) {
    r.placa = 'BEH6A11'
    r.motorista = 'GUALTER'
    r.valor = 530
  }
  if (r.data === '2026-09-10' && /MANGUEIRA/i.test(r.detalhe) && r.placa === 'BEH5A07') {
    r.data = '2026-09-11'
  }
  // ARLA 47,18 L no print 07/set (não R$4,19)
  if (
    r.placa === 'BEH6A11' &&
    Math.abs((r.qtd || 0) - 47.18) < 0.01 &&
    r.valor < 10
  ) {
    r.data = '2026-09-07'
    r.valor = Math.round(47.18 * 4.19 * 100) / 100
    r.categoria = 'ARLA'
  }
  // salários 09/out com vale: print R$5.000
  if (
    r.data === '2026-10-09' &&
    r.categoria === 'FOLHA' &&
    Math.abs(r.valor - 6000) < 0.01
  ) {
    r.valor = 5000
  }
  if (r.categoria === 'FOLHA' && /descontado|vale/i.test(r.detalhe) && r.data === '2026-10-09') {
    r.valor = 5000
  }

  const k = softKey(r)
  if (seen.has(k)) continue
  seen.add(k)
  rows.push(r)
}

// garantir extras confirmados nos prints se a extração parcial perdeu
const extras: Row[] = [
  {
    data: '2026-09-04',
    detalhe: 'SALARIO',
    qtd: 1,
    valor: 6000,
    hodometro: null,
    placa: 'BEH6A13',
    motorista: 'MARCELO',
    categoria: 'FOLHA',
    codigoViagem: null,
    fechado: true,
  },
  {
    data: '2026-09-04',
    detalhe: 'FRETE TAMBOR DE FREIO',
    qtd: 1,
    valor: 100,
    hodometro: null,
    placa: 'BEH6A13',
    motorista: 'MARCELO',
    categoria: 'INVESTIMENTO',
    codigoViagem: null,
    fechado: true,
  },
]
for (const e of extras) {
  const k = softKey(e)
  if (!seen.has(k)) {
    rows.push(e)
    seen.add(k)
  }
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

const payload = {
  despesas: rows,
  totais: {
    count: rows.length,
    somaValor: total,
    semInvestimento: total - (byCat.INVESTIMENTO?.v || 0),
    alvoCount: 206,
    alvoOperacional: 1051235.91,
    porCategoria: Object.fromEntries(Object.entries(byCat).map(([c, x]) => [c, x.v])),
  },
}

fs.writeFileSync(path.join(__dirname, 'data-andre-despesas-print.json'), JSON.stringify(payload, null, 2))
console.log(JSON.stringify({ count: rows.length, total, byCat, semInvest: payload.totais.semInvestimento }, null, 2))
