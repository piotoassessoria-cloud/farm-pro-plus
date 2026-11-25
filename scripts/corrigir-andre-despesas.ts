/**
 * Reconstrói despesas Andre a partir do dump atual + correções dos prints
 * (206 lançamentos; total operacional ~R$1.051.235 sem INVESTIMENTO).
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

const dumpPath = path.join(__dirname, '_dump-andre-despesas-db.json')
const outPath = path.join(__dirname, 'data-andre-despesas-print.json')

const rows: Row[] = JSON.parse(fs.readFileSync(dumpPath, 'utf8'))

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
  if (u.startsWith('RODAG') || u === 'PEDAGIO' || u === 'BALSA' || u === 'LAVADOR') return 'RODAGEM'
  return u || 'RODAGEM'
}

// --- correções de valor / placa / categoria / data ---
for (const r of rows) {
  r.categoria = normCat(r.categoria)
  r.motorista = r.motorista === 'GAULTER' ? 'GUALTER' : r.motorista

  // diesel truncado 2.01 → 2019.01 (print)
  if (
    r.data === '2026-10-15' &&
    r.placa === 'BEH6A13' &&
    /PARAGOMINAS VOLTA/i.test(r.detalhe) &&
    r.valor < 10
  ) {
    r.valor = 2019.01
    r.categoria = 'DIESEL'
  }

  // comissão truncada 4 → 484.33 (print 08/out)
  if (
    r.data === '2026-10-08' &&
    r.placa === 'BEH6A13' &&
    /COMISSAO.*MARCELO/i.test(r.detalhe) &&
    r.valor < 10
  ) {
    r.valor = 484.33
  }

  // ARLA 07/set (print): 47,18 L × ~4,19 → R$197,68; estava R$4,19 em 04/set como INVESTIMENTO
  if (
    r.placa === 'BEH6A11' &&
    /MARAJO SANTANA/i.test(r.detalhe) &&
    Math.abs((r.qtd || 0) - 47.18) < 0.01 &&
    r.valor < 10
  ) {
    r.data = '2026-09-07'
    r.valor = Math.round(47.18 * 4.19 * 100) / 100
    r.categoria = 'ARLA'
    r.codigoViagem = r.codigoViagem || 'A11-013'
  }

  // diesel Marajó Santana 07/set (print) — estava em 04/set como INVESTIMENTO
  if (
    r.placa === 'BEH6A11' &&
    /MARAJO SANTANA/i.test(r.detalhe) &&
    Math.abs(r.valor - 3860.2) < 0.01
  ) {
    r.data = '2026-09-07'
    r.categoria = 'DIESEL'
    r.codigoViagem = r.codigoViagem || 'A11-013'
  }

  // REAL ACESSORIOS print: R$530 BEH6A11 GAULTER
  if (/REAL ACESS/i.test(r.detalhe)) {
    r.valor = 530
    r.placa = 'BEH6A11'
    r.motorista = 'GUALTER'
    r.categoria = 'INVESTIMENTO'
  }

  // abastecimento STI print R$4.920,08 (OCR 4928.08)
  if (
    r.data === '2026-09-01' &&
    r.placa === 'BEH6A11' &&
    Math.abs((r.qtd || 0) - 714.1) < 0.01 &&
    Math.abs(r.valor - 4928.08) < 0.01
  ) {
    r.valor = 4920.08
  }

  // milho centavos
  if (r.data === '2026-10-13' && r.placa === 'BEH5A07' && Math.abs(r.valor - 53881) < 0.01) {
    r.valor = 53881.85
  }

  // comissão Adalberto centavos
  if (r.data === '2026-09-20' && /COMIS/i.test(r.detalhe) && Math.abs(r.valor - 481) < 0.01) {
    r.valor = 481.83
  }

  // pneus 03/set (print) — OCR colocou em 04/set
  if (
    r.data === '2026-09-04' &&
    ((Math.abs(r.valor - 26160) < 0.01 && /PNEUS|TRAC/i.test(r.detalhe)) ||
      (Math.abs(r.valor - 4960) < 0.01 && /DIANTEIRA|R289/i.test(r.detalhe)) ||
      (Math.abs(r.valor - 1000) < 0.01 && /ALINHAMENTO/i.test(r.detalhe)))
  ) {
    r.data = '2026-09-03'
  }

  // TRANSFALLS + FS440Z Marcelo: print 12/set
  if (
    r.data === '2026-09-11' &&
    (/TRANSFALLS/i.test(r.detalhe) || (Math.abs(r.valor - 54000) < 0.01 && /FS440Z/i.test(r.detalhe)))
  ) {
    r.data = '2026-09-12'
    if (/ABASTECIMENTO|TRANSFALLS/i.test(r.detalhe) && r.valor > 1000 && r.valor < 10000) {
      r.categoria = 'DIESEL'
    }
  }

  // 18 viagem + Santana volta: print 22/set (estavam em 21)
  if (
    r.data === '2026-09-21' &&
    (/18 VIAGEM/i.test(r.detalhe) || /SANTANA \(VOLTA\)/i.test(r.detalhe))
  ) {
    r.data = '2026-09-22'
  }

  // volta 31/out (print) — estava em 29/out
  if (
    r.data === '2026-10-29' &&
    /PARAGOMINAS VOLTA/i.test(r.detalhe) &&
    r.placa === 'BEH5A07'
  ) {
    r.data = '2026-10-31'
  }

  // Gaulter IDA Paragominas: print 01/out (OCR 30/set)
  if (
    r.placa === 'BEH6A11' &&
    Math.abs(r.valor - 4616.3) < 0.01 &&
    /PARAGOMINAS IDA/i.test(r.detalhe)
  ) {
    r.data = '2026-10-01'
  }

  // voltas Adalberto/Marcelo: print 02/out (OCR 01/out)
  if (
    r.data === '2026-10-01' &&
    /PARAGOMINAS VOLTA/i.test(r.detalhe) &&
    (r.placa === 'BEH5A07' || r.placa === 'BEH6A13')
  ) {
    r.data = '2026-10-02'
  }

  // reparo quinta Marcelo: print 03/out
  if (
    r.placa === 'BEH6A13' &&
    Math.abs(r.valor - 450) < 0.01 &&
    /QUINTA/i.test(r.detalhe) &&
    r.data === '2026-10-01'
  ) {
    r.data = '2026-10-03'
  }

  // ARLA Gaulter volta centavos
  if (
    r.placa === 'BEH6A11' &&
    r.data === '2026-10-01' &&
    /PARAGOMINAS VOLTA/i.test(r.detalhe) &&
    r.categoria === 'ARLA' &&
    Math.abs(r.valor - 251) < 0.01
  ) {
    r.valor = 251.4
  }

  // pedagio/balsa → RODAGEM (print operacional)
  if (/^PEDAGIOS?$/i.test(r.detalhe.trim()) || /^BALSA$/i.test(r.detalhe.trim())) {
    r.categoria = 'RODAGEM'
  }
}

// salário GUALTER duplicado em 24/09 → um vira MARCELO/BEH6A13 (print)
{
  const sal = rows.filter(
    (r) =>
      r.data === '2026-09-24' &&
      Math.abs(r.valor - 6000) < 0.01 &&
      r.placa === 'BEH6A11' &&
      /SALARIO/i.test(r.detalhe),
  )
  if (sal.length >= 2) {
    sal[1].placa = 'BEH6A13'
    sal[1].motorista = 'MARCELO'
    sal[1].detalhe = '5 SALARIO VENCIMENTO 23/09 DESCONTADO $1000 VALE'
    sal[1].categoria = 'FOLHA'
  }
}

const adds: Row[] = [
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
  {
    data: '2026-10-16',
    detalhe: 'LUBRIFICACAO CARRETA',
    qtd: 1,
    valor: 70,
    hodometro: null,
    placa: 'BEH6A13',
    motorista: 'MARCELO',
    categoria: 'MANUTENCAO',
    codigoViagem: null,
    fechado: true,
  },
  // print 29/set — diesel Marcelo Santana IDA (faltava no OCR)
  {
    data: '2026-09-29',
    detalhe: 'ABASTECIMENTO MARAJO SANTANA IDA',
    qtd: 702.01,
    valor: 4808.75,
    hodometro: 277623,
    placa: 'BEH6A13',
    motorista: 'MARCELO',
    categoria: 'DIESEL',
    codigoViagem: 'A13-002',
    fechado: true,
  },
]

// evitar duplicar adds já existentes
function k(r: Row) {
  return `${r.data}|${r.placa}|${r.valor.toFixed(2)}|${r.detalhe.slice(0, 30).toUpperCase()}`
}
const have = new Set(rows.map(k))
for (const a of adds) {
  if (!have.has(k(a))) {
    rows.push(a)
    have.add(k(a))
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
const semInvest = total - (byCat.INVESTIMENTO?.v || 0)

const payload = {
  despesas: rows.map((r) => ({
    data: r.data,
    detalhe: r.detalhe,
    qtd: r.qtd,
    valor: r.valor,
    hodometro: r.hodometro,
    placa: r.placa,
    motorista: r.motorista,
    categoria: r.categoria,
    fechado: r.fechado !== false,
    codigoViagem: r.codigoViagem,
  })),
  totais: {
    count: rows.length,
    somaValor: total,
    semInvestimento: semInvest,
    alvoCount: 206,
    alvoOperacional: 1051235.91,
    porCategoria: Object.fromEntries(Object.entries(byCat).map(([c, x]) => [c, x.v])),
  },
}

fs.writeFileSync(outPath, JSON.stringify(payload, null, 2))
console.log(
  JSON.stringify(
    {
      out: outPath,
      count: rows.length,
      total,
      semInvestimento: semInvest,
      diffOperacional: semInvest - 1051235.91,
      byCat,
    },
    null,
    2,
  ),
)
