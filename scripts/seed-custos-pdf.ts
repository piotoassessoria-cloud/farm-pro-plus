/**
 * Seed de custos a partir de RELAÇÃO DE LANÇAMENTOS.pdf (JULIO).
 * Reexecutável: remove lançamentos com reciboNf = SEED-PDF-LANCAMENTOS.
 */
import { PrismaClient } from '@prisma/client'
import {
  upsertDespesaTransporte,
  upsertMotorista,
  upsertVeiculo,
} from '../lib/persistencia-transportes'

const p = new PrismaClient()
const MARCA = 'SEED-PDF-LANCAMENTOS'

type Linha = {
  data: string
  detalhe: string
  qtd?: number
  valor: number
  hodometro?: number
  placa: string
  motorista: string
  categoria: string
  tipoManutencao?: string
  codigoViagem?: string
  valorLitro?: number
  tanqueCheio?: boolean
}

const LINHAS: Linha[] = [
  // —— I87-001 ——
  {
    data: '2026-09-19',
    detalhe: 'ABASTECIMENTO VILA MANDI',
    qtd: 0,
    valor: 0,
    hodometro: 1413009.4,
    placa: 'MEV4I87',
    motorista: 'LUCIANO',
    categoria: 'DIESEL',
    codigoViagem: 'I87-001',
    tanqueCheio: false,
  },
  {
    data: '2026-09-19',
    detalhe: 'COMPRA DE MILHO A R$ 51,00',
    qtd: 774.17,
    valor: 39482.67,
    hodometro: 1413009.4,
    placa: 'MEV4I87',
    motorista: 'LUCIANO',
    categoria: 'MILHO',
    codigoViagem: 'I87-001',
  },
  {
    data: '2026-09-22',
    detalhe: 'ABASTECIMENTO VILA MANDI',
    qtd: 386.97,
    valor: 2747.49,
    hodometro: 1413727.6,
    placa: 'MEV4I87',
    motorista: 'LUCIANO',
    categoria: 'DIESEL',
    codigoViagem: 'I87-001',
    valorLitro: 2747.49 / 386.97,
  },
  {
    data: '2026-09-23',
    detalhe: 'ABASTECIMENTO POSTO CURVA',
    qtd: 330.03,
    valor: 2273.89,
    hodometro: 1414257.2,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'DIESEL',
    codigoViagem: 'I87-001',
    valorLitro: 6.89,
  },
  {
    data: '2026-09-25',
    detalhe: 'ABASTECIMENTO IRITUIA-PA',
    qtd: 470.78,
    valor: 3173.06,
    hodometro: 1414910.05,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'DIESEL',
    codigoViagem: 'I87-001',
  },
  // —— I87-002 ——
  {
    data: '2026-09-26',
    detalhe: 'DESPESA CARREGAMENTO CALCARIO',
    valor: 120,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'RODAGEM',
    codigoViagem: 'I87-002',
  },
  {
    data: '2026-09-27',
    detalhe: 'ADIANTAMENTO DE SALARIO',
    valor: 500,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'FOLHA',
  },
  {
    data: '2026-09-27',
    detalhe: 'ABASTECIMENTO J&Y GOIANESIA',
    qtd: 476.05,
    valor: 3280,
    hodometro: 1415941.2,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'DIESEL',
    codigoViagem: 'I87-002',
    valorLitro: 6.89,
  },
  {
    data: '2026-09-27',
    detalhe: 'PEDAGIOS',
    valor: 420,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'RODAGEM',
    codigoViagem: 'I87-002',
  },
  {
    data: '2026-09-27',
    detalhe: 'BORRACHARIA',
    valor: 40,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'PNEUS',
    codigoViagem: 'I87-002',
  },
  // —— I87-003 ——
  {
    data: '2026-09-29',
    detalhe: 'ABASTECIMENTO',
    qtd: 329.01,
    valor: 2365,
    hodometro: 1416700.8,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'DIESEL',
    codigoViagem: 'I87-003',
    valorLitro: 7.18,
  },
  {
    data: '2026-09-30',
    detalhe: 'DESPESA CARREGAMENTO CALCARIO',
    valor: 120,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'RODAGEM',
    codigoViagem: 'I87-003',
  },
  {
    data: '2026-09-30',
    detalhe: 'CONSERTO PNEU',
    valor: 100,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'PNEUS',
    codigoViagem: 'I87-003',
  },
  {
    data: '2026-09-30',
    detalhe: 'PEDAGIOS',
    valor: 680,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'RODAGEM',
    codigoViagem: 'I87-003',
  },
  {
    data: '2026-09-30',
    detalhe: 'ABASTECIMENTO',
    qtd: 272.46,
    valor: 2068,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'DIESEL',
    codigoViagem: 'I87-003',
    valorLitro: 7.59,
  },
  // —— I87-004 ——
  {
    data: '2026-10-02',
    detalhe: 'INTERRUPTOR VIDRO',
    valor: 210.72,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'MANUTENCAO',
    tipoManutencao: 'CORRETIVA',
    codigoViagem: 'I87-004',
  },
  {
    data: '2026-10-02',
    detalhe: 'SERVICO DE RODA',
    valor: 560,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'MANUTENCAO',
    tipoManutencao: 'CORRETIVA',
    codigoViagem: 'I87-004',
  },
  {
    data: '2026-10-03',
    detalhe: '4 PNEUS TRUCK',
    qtd: 4,
    valor: 4550,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'PNEUS',
    codigoViagem: 'I87-004',
  },
  {
    data: '2026-10-03',
    detalhe: 'MONTAGEM 4 PNEUS TRUCK',
    qtd: 4,
    valor: 200,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'PNEUS',
    codigoViagem: 'I87-004',
  },
  {
    data: '2026-10-03',
    detalhe: 'ADIANTAMENTO DE SALARIO',
    valor: 500,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'FOLHA',
  },
  {
    data: '2026-10-03',
    detalhe: 'DESPESA CARREGAMENTO CALCARIO',
    valor: 120,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'RODAGEM',
    codigoViagem: 'I87-004',
  },
  {
    data: '2026-10-04',
    detalhe: 'PEDAGIOS',
    valor: 720,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'RODAGEM',
    codigoViagem: 'I87-004',
  },
  {
    data: '2026-10-04',
    detalhe: 'ABASTECIMENTO',
    qtd: 444.57,
    valor: 2125.15,
    hodometro: 1418158.7,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'DIESEL',
    codigoViagem: 'I87-004',
    valorLitro: 7.39,
  },
  // —— I87-005 ——
  {
    data: '2026-10-05',
    detalhe: 'ABASTECIMENTO J&Y GOIANESIA',
    qtd: 200,
    valor: 1368,
    hodometro: 1418922.1,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'DIESEL',
    codigoViagem: 'I87-005',
    valorLitro: 6.84,
  },
  {
    data: '2026-10-06',
    detalhe: 'DESPESA CARREGAMENTO CALCARIO',
    valor: 120,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'RODAGEM',
    codigoViagem: 'I87-005',
  },
  {
    data: '2026-10-06',
    detalhe: 'PNEU CARRETA',
    valor: 1100,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'PNEUS',
    codigoViagem: 'I87-005',
  },
  {
    data: '2026-10-07',
    detalhe: 'ABASTECIMENTO',
    qtd: 278.23,
    valor: 2111.74,
    hodometro: 1419377.7,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'DIESEL',
    codigoViagem: 'I87-005',
    valorLitro: 7.59,
  },
  {
    data: '2026-10-07',
    detalhe: 'ABASTECIMENTO J&Y GOIANESIA',
    qtd: 100.01,
    valor: 684.04,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'DIESEL',
    codigoViagem: 'I87-005',
    valorLitro: 6.84,
  },
  {
    data: '2026-10-07',
    detalhe: 'PEDAGIOS',
    valor: 720,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'RODAGEM',
    codigoViagem: 'I87-005',
  },
  // —— I87-006 ——
  {
    data: '2026-10-08',
    detalhe: 'ABASTECIMENTO J&Y GOIANESIA',
    qtd: 305.84,
    valor: 2000,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'DIESEL',
    codigoViagem: 'I87-006',
    valorLitro: 6.54,
  },
  {
    data: '2026-10-09',
    detalhe: 'PAGAMENTO',
    valor: 20,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'FOLHA',
  },
  {
    data: '2026-10-13',
    detalhe: 'PAGAMENTO',
    valor: 301,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'FOLHA',
  },
  {
    data: '2026-10-13',
    detalhe: 'PAGAMENTO',
    valor: 34,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'FOLHA',
  },
  {
    data: '2026-10-13',
    detalhe: 'DESPESA CARREGAMENTO CALCARIO',
    valor: 70,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'RODAGEM',
    codigoViagem: 'I87-006',
  },
  {
    data: '2026-10-14',
    detalhe: 'PAGAMENTO',
    valor: 500,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'FOLHA',
  },
  {
    data: '2026-10-14',
    detalhe: 'PEDAGIOS',
    valor: 720,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'RODAGEM',
    codigoViagem: 'I87-006',
  },
  {
    data: '2026-10-14',
    detalhe: 'ABASTECIMENTO POSTO MADRY',
    qtd: 283.84,
    valor: 2094,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'DIESEL',
    codigoViagem: 'I87-006',
    valorLitro: 7.38,
  },
  {
    data: '2026-10-14',
    detalhe: 'ABASTECIMENTO J&Y GOIANESIA',
    qtd: 100,
    valor: 648,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'DIESEL',
    codigoViagem: 'I87-006',
    valorLitro: 6.48,
  },
  // —— I87-007 ——
  {
    data: '2026-10-17',
    detalhe: 'DESPESA CARREGAMENTO CALCARIO',
    valor: 70,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'RODAGEM',
    codigoViagem: 'I87-007',
  },
  {
    data: '2026-10-17',
    detalhe: 'BORRACHARIA',
    valor: 400,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'PNEUS',
    codigoViagem: 'I87-007',
  },
  {
    data: '2026-10-17',
    detalhe: 'PEDAGIOS',
    valor: 720,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'RODAGEM',
    codigoViagem: 'I87-007',
  },
  {
    data: '2026-10-17',
    detalhe: 'PAGAMENTO',
    valor: 2395,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'FOLHA',
  },
  {
    data: '2026-10-17',
    detalhe: 'ABASTECIMENTO',
    qtd: 73.64,
    valor: 500,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'DIESEL',
    codigoViagem: 'I87-007',
    valorLitro: 6.79,
  },
  {
    data: '2026-10-17',
    detalhe: 'ABASTECIMENTO',
    qtd: 577.32,
    valor: 3920,
    hodometro: 1421544.6,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'DIESEL',
    codigoViagem: 'I87-007',
    valorLitro: 6.79,
  },
  // —— I87-008 + finais ——
  {
    data: '2026-10-19',
    detalhe: 'FAROL',
    valor: 300,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'MANUTENCAO',
    tipoManutencao: 'CORRETIVA',
  },
  {
    data: '2026-10-23',
    detalhe: 'REEMBOLSO',
    valor: 174,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'RODAGEM',
  },
  {
    data: '2026-10-23',
    detalhe: 'PAGAMENTO',
    valor: 50,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'FOLHA',
  },
  {
    data: '2026-10-23',
    detalhe: 'ABASTECIMENTO',
    qtd: 527,
    valor: 3578.33,
    hodometro: 1422527.1,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'DIESEL',
    codigoViagem: 'I87-008',
  },
  {
    data: '2026-10-23',
    detalhe: 'PAGAMENTO',
    valor: 900,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'FOLHA',
  },
  {
    data: '2026-10-23',
    detalhe: 'PEDAGIOS',
    valor: 614,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'RODAGEM',
    codigoViagem: 'I87-008',
  },
  {
    data: '2026-10-26',
    detalhe: 'BOLSA SUSPENSAO',
    valor: 620,
    placa: 'BAN7G66',
    motorista: 'LUCIANO',
    categoria: 'MANUTENCAO',
    tipoManutencao: 'CORRETIVA',
  },
  {
    data: '2026-10-26',
    detalhe: 'VALVULAS DE FREIO',
    valor: 511,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'MANUTENCAO',
    tipoManutencao: 'CORRETIVA',
  },
  {
    data: '2026-10-27',
    detalhe: 'PAGAMENTO',
    valor: 300,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'FOLHA',
  },
  {
    data: '2026-10-27',
    detalhe: 'SERVICO TROCAR BOLSA',
    valor: 150,
    placa: 'BAN7G66',
    motorista: 'LUCIANO',
    categoria: 'MANUTENCAO',
    tipoManutencao: 'CORRETIVA',
  },
  {
    data: '2026-10-27',
    detalhe: 'HONORARIOS LUIS',
    valor: 500,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'FOLHA',
  },
  {
    data: '2026-10-27',
    detalhe: 'ABASTECIMENTO',
    qtd: 264,
    valor: 1792.58,
    hodometro: 1423245.8,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'DIESEL',
  },
  {
    data: '2026-10-28',
    detalhe: 'POSTO DE MOLAS',
    valor: 1500,
    placa: 'BAN7G66',
    motorista: 'LUCIANO',
    categoria: 'MANUTENCAO',
    tipoManutencao: 'CORRETIVA',
  },
  {
    data: '2026-10-28',
    detalhe: 'BORRACHARIA',
    valor: 90,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'PNEUS',
  },
  {
    data: '2026-10-29',
    detalhe: 'PNEU USADO',
    valor: 800,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'PNEUS',
  },
  {
    data: '2026-10-29',
    detalhe: 'UM PNEU USADO + DOIS CONSERTOS',
    valor: 830,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'PNEUS',
  },
  {
    data: '2026-10-29',
    detalhe: 'ABASTECIMENTO',
    qtd: 100,
    valor: 689,
    hodometro: 1424065,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'DIESEL',
  },
  {
    data: '2026-10-30',
    detalhe: 'ABASTECIMENTO',
    qtd: 100,
    valor: 709,
    placa: 'BAN7G66',
    motorista: 'LUCIANO',
    categoria: 'DIESEL',
  },
  {
    data: '2026-10-31',
    detalhe: 'PAGAMENTO',
    valor: 200,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'FOLHA',
  },
  {
    data: '2026-11-01',
    detalhe: 'ABASTECIMENTO',
    qtd: 150,
    valor: 1033.5,
    hodometro: 1424593,
    placa: 'MEV4I87',
    motorista: 'GERALDO',
    categoria: 'DIESEL',
  },
  {
    data: '2026-11-03',
    detalhe: 'ABASTECIMENTO',
    qtd: 0,
    valor: 3454,
    placa: 'BAN7G66',
    motorista: 'LUCIANO',
    categoria: 'DIESEL',
    tanqueCheio: false,
  },
]

async function garantirCadastros() {
  const placas = [
    { placa: 'MEV4I87', modelo: 'FH 540', marca: 'Volvo', tipo: 'CAMINHAO', km: 1424593 },
    { placa: 'BAN7G66', modelo: 'Actros 2651', marca: 'Mercedes-Benz', tipo: 'CAMINHAO', km: 0 },
  ]
  for (const v of placas) {
    const ex = await p.veiculo.findFirst({ where: { placa: v.placa } })
    await upsertVeiculo({
      id: ex?.id,
      placa: v.placa,
      modelo: v.modelo,
      marca: v.marca,
      tipo: v.tipo,
      hodometroAtual: Math.max(ex?.hodometroAtual || 0, v.km),
      ativo: true,
    })
  }
  const motoristas = [
    { nome: 'GERALDO', cpf: '00000000087' },
    { nome: 'LUCIANO', cpf: '00000000066' },
  ]
  const mapa = new Map<string, string>()
  for (const m of motoristas) {
    const ex =
      (await p.motorista.findFirst({ where: { nome: m.nome } })) ||
      (await p.motorista.findFirst({ where: { cpf: m.cpf } }))
    const item = await upsertMotorista({
      id: ex?.id,
      nome: m.nome,
      cpf: ex?.cpf || m.cpf,
      cnh: ex?.cnh || '',
      categoriaCnh: 'E',
      ativo: true,
    })
    mapa.set(m.nome, item.id)
  }
  return mapa
}

async function limparSeedAnterior() {
  const antigas = await p.despesaTransporte.findMany({ where: { reciboNf: MARCA }, select: { id: true } })
  for (const d of antigas) {
    await p.abastecimento.deleteMany({ where: { despesaId: d.id } })
    await p.manutencaoVeiculo.deleteMany({ where: { despesaId: d.id } })
    await p.manutencaoPreventiva.deleteMany({ where: { despesaId: d.id } })
    await p.lancamentoFinanceiro.deleteMany({
      where: { origemTipo: 'DESPESA_TRANSPORTE', origemId: d.id },
    })
    await p.despesaTransporte.delete({ where: { id: d.id } })
  }
  return antigas.length
}

async function main() {
  const motoristas = await garantirCadastros()
  const removidos = await limparSeedAnterior()

  const porCat: Record<string, { qtd: number; valor: number }> = {}
  let ok = 0
  for (const l of LINHAS) {
    const item = await upsertDespesaTransporte({
      data: l.data,
      detalheDespesa: l.detalhe,
      qtd: l.qtd ?? 1,
      valor: l.valor,
      valorLitro: l.valorLitro ?? null,
      hodometroKm: l.hodometro ?? null,
      veiculoPlaca: l.placa,
      motoristaId: motoristas.get(l.motorista) || null,
      motoristaNome: l.motorista,
      categoria: l.categoria,
      tipoManutencao: l.tipoManutencao || null,
      codigoViagem: l.codigoViagem || null,
      reciboNf: MARCA,
      fechado: true,
      tanqueCheio: l.tanqueCheio !== false,
    })
    ok++
    const cat = item.categoria
    porCat[cat] = porCat[cat] || { qtd: 0, valor: 0 }
    porCat[cat].qtd += 1
    porCat[cat].valor += item.valor
  }

  const total = Object.values(porCat).reduce((s, x) => s + x.valor, 0)
  console.log(
    JSON.stringify(
      {
        ok: true,
        removidos,
        lancados: ok,
        total,
        porCategoria: porCat,
        abastecimentos: await p.abastecimento.count({ where: { despesaId: { not: null } } }),
        os: await p.manutencaoVeiculo.count({ where: { despesaId: { not: null } } }),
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
