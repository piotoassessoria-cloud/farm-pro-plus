/**
 * Seed dos fretes da planilha (print 19/09–23/10/2026).
 * Milho: SC = kg/60. Calcário: SC = toneladas (kg/1000).
 */
import { PrismaClient } from '@prisma/client'
import { upsertReceitaFrete, upsertMotorista, upsertVeiculo } from '../lib/persistencia-transportes'

const p = new PrismaClient()

const FRETS = [
  {
    data: '2026-09-19',
    codigoViagem: 'I87-001',
    origem: 'ARMAZEM BOM JESUS',
    destino: 'NUTRIFORTE - S. M. GUAMA',
    produto: 'MILHO',
    nf: 'ROMANEIO NUTRIFORTE',
    qtdKg: 46510,
    sacas: 46510 / 60,
    valorSaca: 72,
    freteTotal: 55812,
  },
  {
    data: '2026-09-26',
    codigoViagem: 'I87-002',
    origem: 'CALMAP - SAO GERALDO',
    destino: 'BELEM BIOENERGIA - TOME-ACU',
    produto: 'CALCARIO',
    nf: 'ESPELHO GERAL',
    qtdKg: 39250,
    sacas: 39.25,
    valorSaca: 174.843,
    freteTotal: 6862.59,
  },
  {
    data: '2026-09-30',
    codigoViagem: 'I87-003',
    origem: 'CALMAP - SAO GERALDO',
    destino: 'BELEM BIOENERGIA - TOME-ACU',
    produto: 'CALCARIO',
    nf: 'ESPELHO GERAL',
    qtdKg: 39300,
    sacas: 39.3,
    valorSaca: 174.843,
    freteTotal: 6885.32,
  },
  {
    data: '2026-10-03',
    codigoViagem: 'I87-004',
    origem: 'CALMAP - SAO GERALDO',
    destino: 'BELEM BIOENERGIA - TOME-ACU',
    produto: 'CALCARIO',
    nf: 'ESPELHO GERAL',
    qtdKg: 40510,
    sacas: 40.51,
    valorSaca: 174.87,
    freteTotal: 7083.99,
  },
  {
    data: '2026-10-06',
    codigoViagem: 'I87-005',
    origem: 'CALMAP - SAO GERALDO',
    destino: 'BELEM BIOENERGIA - TOME-ACU',
    produto: 'CALCARIO',
    nf: 'ESPELHO GERAL',
    qtdKg: 39210,
    sacas: 39.21,
    valorSaca: 174.843,
    freteTotal: 6855.59,
  },
  {
    data: '2026-10-13',
    codigoViagem: 'I87-006',
    origem: 'CALMAP - SAO GERALDO',
    destino: 'BELEM BIOENERGIA - TOME-ACU',
    produto: 'CALCARIO',
    nf: 'ESPELHO GERAL',
    qtdKg: 42260,
    sacas: 42.26,
    valorSaca: 165.27,
    freteTotal: 6984.52,
  },
  {
    data: '2026-10-17',
    codigoViagem: 'I87-007',
    origem: 'CALMAP - SAO GERALDO',
    destino: 'BELEM BIOENERGIA - TOME-ACU',
    produto: 'CALCARIO',
    nf: 'ESPELHO GERAL',
    qtdKg: 40240,
    sacas: 40.24,
    valorSaca: 174.83,
    freteTotal: 7035,
  },
  {
    data: '2026-10-23',
    codigoViagem: 'I87-008',
    origem: 'CALMAP - SAO GERALDO',
    destino: 'BELEM BIOENERGIA - TOME-ACU',
    produto: 'CALCARIO',
    nf: 'ESPELHO GERAL',
    qtdKg: 39400,
    sacas: 39.4,
    valorSaca: 174.85,
    freteTotal: 6889,
  },
] as const

async function main() {
  const veiculoExistente = await p.veiculo.findFirst({ where: { placa: 'MEV4I87' } })
  const veiculo = await upsertVeiculo({
    id: veiculoExistente?.id,
    placa: 'MEV4I87',
    modelo: 'FH 540',
    marca: 'Volvo',
    tipo: 'CAMINHAO',
    hodometroAtual: veiculoExistente?.hodometroAtual || 180000,
    ativo: true,
  })
  const motoristaExistente =
    (await p.motorista.findFirst({ where: { nome: 'GERALDO' } })) ||
    (await p.motorista.findFirst({ where: { cpf: '00000000087' } }))
  const motorista = await upsertMotorista({
    id: motoristaExistente?.id,
    nome: 'GERALDO',
    cpf: motoristaExistente?.cpf || '00000000087',
    cnh: motoristaExistente?.cnh || '12345678900',
    categoriaCnh: 'E',
    ativo: true,
  })

  const criados = []
  for (const f of FRETS) {
    const existente = await p.viagemFrete.findFirst({ where: { codigoViagem: f.codigoViagem } })
    const item = await upsertReceitaFrete({
      id: existente?.id,
      codigoViagem: f.codigoViagem,
      data: f.data,
      veiculoPlaca: veiculo.placa,
      motoristaId: motorista.id,
      motoristaNome: motorista.nome,
      origem: f.origem,
      destino: f.destino,
      produto: f.produto,
      nf: f.nf,
      qtdKg: f.qtdKg,
      sacas: f.sacas,
      valorSaca: f.valorSaca,
      freteTotal: f.freteTotal,
      status: 'CONCLUIDA',
      fechado: true,
      kmInicial: 180000,
    })
    criados.push({
      codigo: item.codigoViagem,
      produto: item.produto,
      freteTotal: item.freteTotal,
      id: item.id,
    })
  }

  const total = criados.reduce((s, x) => s + x.freteTotal, 0)
  console.log(
    JSON.stringify(
      {
        ok: true,
        veiculo: veiculo.placa,
        motorista: motorista.nome,
        fretes: criados.length,
        totalReceber: total,
        itens: criados,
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
