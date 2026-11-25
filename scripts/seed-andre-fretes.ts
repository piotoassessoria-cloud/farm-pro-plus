/**
 * Fretes (receitas) do produtor ANDRE GANJA PIOTO — frota BEH.
 * Fonte: print planilha Fretes (09/09–20/10/2026).
 * Reexecutável: remove fretes com nf = SEED-ANDRE-FRETES.
 */
import { PrismaClient } from '@prisma/client'
import {
  upsertMotorista,
  upsertReceitaFrete,
  upsertVeiculo,
} from '../lib/persistencia-transportes'

const p = new PrismaClient()
const CONTA_ID = '74c58ba5-7f5b-4d5e-89fd-67ee9678161c'
const MARCA = 'SEED-ANDRE-FRETES'

type Frete = {
  data: string
  placa: string
  motorista: string
  codigoViagem: string
  origem: string
  destino: string
  produto: string
  qtdKg: number
  sacas: number
  valorSaca: number
  freteTotal: number
  nf?: string
}

const FRETES: Frete[] = [
  {
    data: '2026-09-09',
    placa: 'BEH6A11',
    motorista: 'GUALTER',
    codigoViagem: 'A11-013',
    origem: 'GAIVOTA',
    destino: 'CONFINAMENTO',
    produto: 'MILHO',
    qtdKg: 54580,
    sacas: 909.66,
    valorSaca: 74,
    freteTotal: 67315.33,
    nf: 'DANFE3350657',
  },
  {
    data: '2026-09-14',
    placa: 'BEH6A11',
    motorista: 'GUALTER',
    codigoViagem: 'A11-013F',
    origem: 'ULIANOPOLIS',
    destino: 'RONDON DO PARA',
    produto: 'FARELO',
    qtdKg: 7000,
    sacas: 0,
    valorSaca: 0,
    freteTotal: 1800,
    nf: 'PHOTO-FARELO',
  },
  {
    data: '2026-09-14',
    placa: 'BEH6A11',
    motorista: 'GUALTER',
    codigoViagem: 'A11-013C',
    origem: 'SAO GERALDO',
    destino: 'SANTANA (LUCAS)',
    produto: 'CALCARIO',
    qtdKg: 49000,
    sacas: 49,
    valorSaca: 140,
    freteTotal: 6860,
    nf: 'PHOTO-CALCARIO-14',
  },
  {
    data: '2026-09-15',
    placa: 'BEH6A11',
    motorista: 'GUALTER',
    codigoViagem: 'A11-014',
    origem: 'FURACAO',
    destino: 'AURORA',
    produto: 'MILHO',
    qtdKg: 59900,
    sacas: 998.33,
    valorSaca: 71.5,
    freteTotal: 71380.83,
    nf: 'DANFE3350668',
  },
  {
    data: '2026-09-17',
    placa: 'BEH5A07',
    motorista: 'ADALBERTO',
    codigoViagem: 'A07-017',
    origem: 'FURACAO',
    destino: 'JACOOB',
    produto: 'MILHO',
    qtdKg: 57820,
    sacas: 963.66,
    valorSaca: 75,
    freteTotal: 72275,
    nf: 'DANFE3350661',
  },
  {
    data: '2026-09-17',
    placa: 'BEH6A13',
    motorista: 'MARCELO',
    codigoViagem: 'A13-001',
    origem: 'FURACAO',
    destino: 'CONFINAMENTO',
    produto: 'MILHO',
    qtdKg: 61120,
    sacas: 1018.66,
    valorSaca: 73.5,
    freteTotal: 74872,
    nf: 'DANFE3350663',
  },
  {
    data: '2026-09-22',
    placa: 'BEH5A07',
    motorista: 'ADALBERTO',
    codigoViagem: 'A07-018',
    origem: 'FURACAO',
    destino: 'SEU CHICO',
    produto: 'MILHO',
    qtdKg: 61150,
    sacas: 1019.16,
    valorSaca: 72,
    freteTotal: 73380,
    nf: 'DANFE3350674',
  },
  {
    data: '2026-09-23',
    placa: 'BEH6A13',
    motorista: 'MARCELO',
    codigoViagem: 'A13-002',
    origem: 'FURACAO',
    destino: 'OTTOMAN / IGARAPE-ACU',
    produto: 'MILHO',
    qtdKg: 60900,
    sacas: 1015,
    valorSaca: 73.5,
    freteTotal: 74602.5,
    nf: 'DANFE3350669',
  },
  {
    data: '2026-09-23',
    placa: 'BEH6A11',
    motorista: 'GUALTER',
    codigoViagem: 'A11-014C',
    origem: 'CALMAP',
    destino: 'LUCAS',
    produto: 'CALCARIO',
    qtdKg: 49200,
    sacas: 49.2,
    valorSaca: 140,
    freteTotal: 6888,
    nf: 'PHOTO-2026-09-23',
  },
  {
    data: '2026-09-24',
    placa: 'BEH6A11',
    motorista: 'GUALTER',
    codigoViagem: 'A11-015',
    origem: 'FURACAO',
    destino: 'NUTRI FORT',
    produto: 'MILHO',
    qtdKg: 60140,
    sacas: 1002.33,
    valorSaca: 72,
    freteTotal: 72168,
    nf: 'DANFE3350671',
  },
  {
    data: '2026-09-28',
    placa: 'BEH5A07',
    motorista: 'ADALBERTO',
    codigoViagem: 'A07-018C',
    origem: 'CALMAP',
    destino: 'SANTANA (LUCAS)',
    produto: 'CALCARIO',
    qtdKg: 49240,
    sacas: 49.24,
    valorSaca: 140,
    freteTotal: 6893.6,
    nf: 'PHOTO-2026-09-28',
  },
  {
    data: '2026-09-28',
    placa: 'BEH6A11',
    motorista: 'MARCELO',
    codigoViagem: 'A13-002C',
    origem: 'CALMAP',
    destino: 'SANTANA (LUCAS)',
    produto: 'CALCARIO',
    qtdKg: 48450,
    sacas: 48.45,
    valorSaca: 140,
    freteTotal: 6783,
    nf: 'PHOTO-2026-09-28-2',
  },
  {
    data: '2026-09-30',
    placa: 'BEH5A07',
    motorista: 'ADALBERTO',
    codigoViagem: 'A07-019',
    origem: 'FURACAO',
    destino: 'OTTOMAN / IGARAPE-ACU',
    produto: 'MILHO',
    qtdKg: 60560,
    sacas: 1009.33,
    valorSaca: 74.5,
    freteTotal: 75195.33,
    nf: 'DANFE3350676',
  },
  {
    data: '2026-10-01',
    placa: 'BEH6A13',
    motorista: 'MARCELO',
    codigoViagem: 'A13-003',
    origem: 'FURACAO',
    destino: 'OTTOMAN / IGARAPE-ACU',
    produto: 'MILHO',
    qtdKg: 60180,
    sacas: 1003,
    valorSaca: 74.5,
    freteTotal: 74723.5,
    nf: 'DANFE3350677',
  },
  {
    data: '2026-10-01',
    placa: 'BEH6A11',
    motorista: 'GUALTER',
    codigoViagem: 'A11-016',
    origem: 'FURACAO',
    destino: 'OTTOMAN / IGARAPE-ACU',
    produto: 'MILHO',
    qtdKg: 61220,
    sacas: 1020.33,
    valorSaca: 74.5,
    freteTotal: 76014.83,
    nf: 'DANFE3350680',
  },
  {
    data: '2026-10-06',
    placa: 'BEH6A13',
    motorista: 'MARCELO',
    codigoViagem: 'A13-004',
    origem: 'FURACAO',
    destino: 'OTTOMAN / IGARAPE-ACU',
    produto: 'MILHO',
    qtdKg: 58280,
    sacas: 971.33,
    valorSaca: 74.5,
    freteTotal: 72364.33,
    nf: 'DANFE3350684',
  },
  {
    data: '2026-10-06',
    placa: 'BEH5A07',
    motorista: 'ADALBERTO',
    codigoViagem: 'A07-020',
    origem: 'FURACAO',
    destino: 'OTTOMAN / IGARAPE-ACU',
    produto: 'MILHO',
    qtdKg: 59120,
    sacas: 985.33,
    valorSaca: 74.5,
    freteTotal: 73407.33,
    nf: 'DANFE3350681',
  },
  {
    data: '2026-10-13',
    placa: 'BEH5A07',
    motorista: 'ADALBERTO',
    codigoViagem: 'A07-021',
    origem: 'FURACAO',
    destino: 'OTTOMAN / IGARAPE-ACU',
    produto: 'MILHO',
    qtdKg: 58780,
    sacas: 979.66,
    valorSaca: 75,
    freteTotal: 73475,
    nf: 'DANFE3350685',
  },
  {
    data: '2026-10-13',
    placa: 'BEH6A13',
    motorista: 'MARCELO',
    codigoViagem: 'A13-005',
    origem: 'FURACAO',
    destino: 'OTTOMAN / IGARAPE-ACU',
    produto: 'MILHO',
    qtdKg: 59460,
    sacas: 991,
    valorSaca: 75,
    freteTotal: 74325,
    nf: 'DANFE3350686',
  },
  {
    data: '2026-10-20',
    placa: 'BEH6A13',
    motorista: 'MARCELO',
    codigoViagem: 'A13-006',
    origem: 'FURACAO',
    destino: 'OTTOMAN / IGARAPE-ACU',
    produto: 'MILHO',
    qtdKg: 58020,
    sacas: 967,
    valorSaca: 75,
    freteTotal: 72525,
    nf: 'DANFE',
  },
  {
    data: '2026-10-20',
    placa: 'BEH5A07',
    motorista: 'ADALBERTO',
    codigoViagem: 'A07-022',
    origem: 'FURACAO',
    destino: 'OTTOMAN / IGARAPE-ACU',
    produto: 'MILHO',
    qtdKg: 57440,
    sacas: 957.33,
    valorSaca: 75,
    freteTotal: 71799.75,
  },
]

const VEICULOS: Record<string, { modelo: string; marca: string }> = {
  BEH6A13: { modelo: 'FH', marca: 'Volvo' },
  BEH5A07: { modelo: 'FH', marca: 'Volvo' },
  BEH6A11: { modelo: 'FH', marca: 'Volvo' },
}

const CPF: Record<string, string> = {
  MARCELO: '00000000051',
  ADALBERTO: '00000000052',
  GUALTER: '00000000053',
}

async function limpar() {
  const antigos = await p.viagemFrete.findMany({
    where: { contaId: CONTA_ID, nf: MARCA },
    select: { id: true },
  })
  // também remove por marca no nfComplementar se nf for o DANFE real
  const porMarca = await p.viagemFrete.findMany({
    where: { contaId: CONTA_ID, nfComplementar: MARCA },
    select: { id: true },
  })
  const ids = new Set([...antigos, ...porMarca].map((x) => x.id))
  for (const id of ids) {
    await p.lancamentoFinanceiro.deleteMany({
      where: { origemTipo: 'RECEITA_FRETE', origemId: id },
    })
    await p.viagemFrete.delete({ where: { id } })
  }
  return ids.size
}

async function main() {
  const conta = await p.conta.findUnique({ where: { id: CONTA_ID } })
  if (!conta) throw new Error('Conta Andre não encontrada')

  for (const [placa, meta] of Object.entries(VEICULOS)) {
    const ex = await p.veiculo.findFirst({ where: { placa, contaId: CONTA_ID } })
    await upsertVeiculo({
      id: ex?.id,
      contaId: CONTA_ID,
      placa,
      modelo: meta.modelo,
      marca: meta.marca,
      tipo: 'CAMINHAO',
      hodometroAtual: ex?.hodometroAtual || 0,
      ativo: true,
    })
  }

  const motMap = new Map<string, string>()
  for (const nome of ['MARCELO', 'ADALBERTO', 'GUALTER']) {
    const cpf = CPF[nome]
    const ex =
      (await p.motorista.findFirst({ where: { nome, contaId: CONTA_ID } })) ||
      (await p.motorista.findFirst({ where: { cpf, contaId: CONTA_ID } }))
    const m = await upsertMotorista({
      id: ex?.id,
      contaId: CONTA_ID,
      nome,
      cpf: ex?.cpf || cpf,
      cnh: ex?.cnh || '',
      categoriaCnh: 'E',
      ativo: true,
    })
    motMap.set(nome, m.id)
  }

  const removidos = await limpar()
  const criados: { codigo: string; freteTotal: number; produto: string }[] = []

  for (const f of FRETES) {
    const existente = await p.viagemFrete.findFirst({
      where: {
        contaId: CONTA_ID,
        codigoViagem: f.codigoViagem,
        data: new Date(`${f.data}T12:00:00.000Z`),
        produto: f.produto,
      },
    })
    const item = await upsertReceitaFrete({
      id: existente?.id,
      contaId: CONTA_ID,
      codigoViagem: f.codigoViagem,
      data: f.data,
      veiculoPlaca: f.placa,
      motoristaId: motMap.get(f.motorista) || null,
      motoristaNome: f.motorista,
      origem: f.origem,
      destino: f.destino,
      produto: f.produto,
      nf: MARCA,
      nfComplementar: f.nf || null,
      qtdKg: f.qtdKg,
      sacas: f.sacas,
      valorSaca: f.valorSaca,
      freteTotal: f.freteTotal,
      status: 'CONCLUIDA',
      fechado: true,
    })
    criados.push({
      codigo: item.codigoViagem,
      freteTotal: item.freteTotal,
      produto: item.produto,
    })
  }

  const total = criados.reduce((s, x) => s + x.freteTotal, 0)
  const dash = await p.viagemFrete.aggregate({
    where: { contaId: CONTA_ID },
    _sum: { freteTotal: true },
    _count: true,
  })
  console.log(
    JSON.stringify(
      {
        ok: true,
        conta: conta.nome,
        removidos,
        fretes: criados.length,
        totalReceber: total,
        alvoPrint: 1199048.35,
        diff: total - 1199048.35,
        noBanco: dash,
        porProduto: {
          MILHO: criados.filter((c) => c.produto === 'MILHO').reduce((s, c) => s + c.freteTotal, 0),
          CALCARIO: criados
            .filter((c) => c.produto === 'CALCARIO')
            .reduce((s, c) => s + c.freteTotal, 0),
        },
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
