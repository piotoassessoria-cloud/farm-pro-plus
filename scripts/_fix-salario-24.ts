import { PrismaClient } from '@prisma/client'
import { upsertDespesaTransporte } from '../lib/persistencia-transportes'
import fs from 'fs'
import path from 'path'

const p = new PrismaClient()
const CONTA = '74c58ba5-7f5b-4d5e-89fd-67ee9678161c'
const MARCA = 'SEED-ANDRE-PDF-BEH'

async function main() {
  const diesel = await p.despesaTransporte.findMany({
    where: {
      contaId: CONTA,
      veiculoPlaca: 'BEH6A13',
      data: new Date('2026-10-14T12:00:00.000Z'),
    },
  })
  console.log(
    '10-14 BEH6A13',
    diesel.map((r) => ({ v: r.valor, c: r.categoria, det: r.detalheDespesa, q: r.qtd })),
  )

  const dups = await p.despesaTransporte.findMany({
    where: {
      contaId: CONTA,
      data: new Date('2026-09-24T12:00:00.000Z'),
      veiculoPlaca: 'BEH6A11',
      detalheDespesa: { contains: 'SALARIO' },
    },
  })
  console.log(
    'dup gualter',
    dups.map((r) => ({ id: r.id, v: r.valor })),
  )

  if (dups.length >= 2) {
    const marcelo = await p.motorista.findFirst({ where: { contaId: CONTA, nome: 'MARCELO' } })
    const id = dups[1].id
    const detalhe = '5 SALARIO VENCIMENTO 23/09 DESCONTADO $1000 VALE'
    await p.despesaTransporte.update({
      where: { id },
      data: {
        veiculoPlaca: 'BEH6A13',
        motoristaId: marcelo?.id || null,
        motoristaNome: 'MARCELO',
        detalheDespesa: detalhe,
      },
    })
    await p.lancamentoFinanceiro.updateMany({
      where: { origemTipo: 'DESPESA_TRANSPORTE', origemId: id },
      data: { descricao: `${detalhe} · BEH6A13` },
    })
    console.log('fixed', id, '-> MARCELO BEH6A13')
  }

  const hasDiesel = diesel.some((r) => Math.abs(r.valor - 4384.64) < 0.01)
  console.log('has diesel 4384.64', hasDiesel)
  if (!hasDiesel) {
    const marcelo = await p.motorista.findFirst({ where: { contaId: CONTA, nome: 'MARCELO' } })
    await upsertDespesaTransporte({
      contaId: CONTA,
      data: '2026-10-14',
      detalheDespesa: 'ABASTECIMENTO MARAJO PARAGOMINAS IDA',
      qtd: 645.75,
      valor: 4384.64,
      valorLitro: 4384.64 / 645.75,
      hodometroKm: 284285,
      veiculoPlaca: 'BEH6A13',
      motoristaId: marcelo?.id || null,
      motoristaNome: 'MARCELO',
      categoria: 'DIESEL',
      codigoViagem: 'A13-005',
      reciboNf: MARCA,
      fechado: true,
      tanqueCheio: true,
    })
    console.log('added diesel 4384.64')
  }

  // sync JSON: fix dups + REAL ACESSORIOS placa
  const jsonPath = path.join(__dirname, 'data-andre-despesas-print.json')
  const j = JSON.parse(fs.readFileSync(jsonPath, 'utf8'))
  let seenGualter24 = false
  for (const r of j.despesas as Array<Record<string, unknown>>) {
    if (/REAL ACESS/i.test(String(r.detalhe))) {
      r.placa = 'BEH6A11'
      r.motorista = 'GUALTER'
      r.valor = 530
    }
    if (
      r.data === '2026-09-04' &&
      /SALARIO/i.test(String(r.detalhe)) &&
      r.placa === 'BEH5A07'
    ) {
      // keep first Adalberto; second identical -> Marcelo (print)
      const key = 'sal04'
      if ((r as { _seen?: boolean })._seen) {
        /* noop */
      }
    }
    if (
      r.data === '2026-09-24' &&
      /SALARIO/i.test(String(r.detalhe)) &&
      r.placa === 'BEH6A11'
    ) {
      if (seenGualter24) {
        r.placa = 'BEH6A13'
        r.motorista = 'MARCELO'
      } else {
        seenGualter24 = true
      }
    }
  }
  // fix duplicate Adalberto 04/09 -> second becomes Marcelo
  let seenAdal04 = false
  for (const r of j.despesas as Array<Record<string, unknown>>) {
    if (r.data === '2026-09-04' && /SALARIO/i.test(String(r.detalhe)) && r.placa === 'BEH5A07') {
      if (seenAdal04) {
        r.placa = 'BEH6A13'
        r.motorista = 'MARCELO'
        r.categoria = 'INVESTIMENTO'
      } else {
        seenAdal04 = true
      }
    }
  }

  const byCat: Record<string, number> = {}
  let total = 0
  for (const r of j.despesas as Array<{ valor: number; categoria: string }>) {
    total += Number(r.valor) || 0
    byCat[r.categoria] = (byCat[r.categoria] || 0) + (Number(r.valor) || 0)
  }
  j.totais = {
    ...(j.totais || {}),
    count: j.despesas.length,
    somaValor: total,
    porCategoria: byCat,
  }
  fs.writeFileSync(jsonPath, JSON.stringify(j, null, 2))

  const agg = await p.despesaTransporte.aggregate({
    where: { contaId: CONTA },
    _sum: { valor: true },
    _count: true,
  })
  const sal24 = await p.despesaTransporte.findMany({
    where: {
      contaId: CONTA,
      data: new Date('2026-09-24T12:00:00.000Z'),
      detalheDespesa: { contains: 'SALARIO' },
    },
  })
  console.log(
    JSON.stringify(
      {
        db: agg,
        sal24: sal24.map((r) => ({ p: r.veiculoPlaca, m: r.motoristaNome, v: r.valor })),
        jsonCount: j.despesas.length,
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
