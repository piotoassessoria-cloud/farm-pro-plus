import { PrismaClient } from '@prisma/client'
import {
  excluirDespesaTransporte,
  excluirReceitaFrete,
  upsertDespesaTransporte,
  upsertReceitaFrete,
} from '../lib/persistencia-transportes'

const p = new PrismaClient()

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg)
}

async function main() {
  const veiculo = await p.veiculo.findFirst()
  const motorista = await p.motorista.findFirst()
  assert(veiculo, 'Cadastre um veículo antes do smoke.')
  assert(motorista, 'Cadastre um motorista antes do smoke.')

  const km = (veiculo.hodometroAtual || 100000) + 50

  // Diesel
  const diesel = await upsertDespesaTransporte({
    data: new Date().toISOString().slice(0, 10),
    detalheDespesa: 'SMOKE DIESEL',
    qtd: 80,
    valor: 480,
    valorLitro: 6,
    hodometroKm: km,
    veiculoPlaca: veiculo.placa,
    motoristaId: motorista.id,
    categoria: 'DIESEL',
    tanqueCheio: true,
  })
  assert(await p.abastecimento.findUnique({ where: { despesaId: diesel.id } }), 'Diesel → Abastecimento')
  assert(
    await p.lancamentoFinanceiro.findUnique({
      where: {
        contaId_origemTipo_origemId: {
          contaId: 'default',
          origemTipo: 'DESPESA_TRANSPORTE',
          origemId: diesel.id,
        },
      },
    }),
    'Diesel → Financeiro PAGAR',
  )
  await upsertDespesaTransporte({
    id: diesel.id,
    data: diesel.data,
    detalheDespesa: 'SMOKE DIESEL EDIT',
    qtd: 90,
    valor: 540,
    valorLitro: 6,
    hodometroKm: km,
    veiculoPlaca: veiculo.placa,
    motoristaId: motorista.id,
    categoria: 'DIESEL',
    tanqueCheio: true,
  })
  const abastEdit = await p.abastecimento.findUnique({ where: { despesaId: diesel.id } })
  assert(abastEdit?.litros === 90, 'Edit Diesel não atualizou litros')
  await excluirDespesaTransporte(diesel.id)
  assert(!(await p.abastecimento.findUnique({ where: { despesaId: diesel.id } })), 'Delete Diesel deixou abastecimento')
  assert(
    !(await p.lancamentoFinanceiro.findFirst({
      where: { origemTipo: 'DESPESA_TRANSPORTE', origemId: diesel.id },
    })),
    'Delete Diesel deixou financeiro',
  )

  // ARLA
  const arla = await upsertDespesaTransporte({
    data: new Date().toISOString().slice(0, 10),
    detalheDespesa: 'SMOKE ARLA 20LT',
    qtd: 20,
    valor: 120,
    hodometroKm: km,
    veiculoPlaca: veiculo.placa,
    motoristaId: motorista.id,
    categoria: 'ARLA',
  })
  const abastArla = await p.abastecimento.findUnique({ where: { despesaId: arla.id } })
  assert(abastArla?.tipoCombustivel === 'ARLA', 'ARLA → tipoCombustivel')
  await excluirDespesaTransporte(arla.id)

  // Manutenção corretiva + próximo KM → OS + Preventiva
  const manut = await upsertDespesaTransporte({
    data: new Date().toISOString().slice(0, 10),
    detalheDespesa: 'SMOKE OLEO',
    qtd: 1,
    valor: 400,
    hodometroKm: km,
    veiculoPlaca: veiculo.placa,
    motoristaId: motorista.id,
    categoria: 'MANUTENCAO',
    tipoManutencao: 'OLEO',
    sistemaPreventiva: 'MOTOR',
    kmTroca: km + 10000,
  })
  assert(await p.manutencaoVeiculo.findUnique({ where: { despesaId: manut.id } }), 'Manutenção → OS')
  assert(await p.manutencaoPreventiva.findUnique({ where: { despesaId: manut.id } }), 'Manutenção → Preventiva')
  await excluirDespesaTransporte(manut.id)
  assert(!(await p.manutencaoVeiculo.findFirst({ where: { despesaId: manut.id } })), 'Delete OS falhou')
  assert(!(await p.manutencaoPreventiva.findFirst({ where: { despesaId: manut.id } })), 'Delete Preventiva falhou')

  // Pneus
  const pneu = await upsertDespesaTransporte({
    data: new Date().toISOString().slice(0, 10),
    detalheDespesa: 'SMOKE PNEU',
    qtd: 2,
    valor: 3000,
    hodometroKm: km,
    veiculoPlaca: veiculo.placa,
    motoristaId: motorista.id,
    categoria: 'PNEUS',
    sistemaPreventiva: 'PNEUS',
    kmTroca: km + 40000,
  })
  const osPneu = await p.manutencaoVeiculo.findUnique({ where: { despesaId: pneu.id } })
  assert(osPneu?.tipo === 'PNEU', 'Pneus → OS tipo PNEU')
  assert(await p.manutencaoPreventiva.findUnique({ where: { despesaId: pneu.id } }), 'Pneus → Preventiva')
  await excluirDespesaTransporte(pneu.id)

  // Frete fechado → RECEBER
  const frete = await upsertReceitaFrete({
    codigoViagem: `SMK-${Date.now()}`,
    data: new Date().toISOString().slice(0, 10),
    veiculoPlaca: veiculo.placa,
    motoristaId: motorista.id,
    origem: 'Fazenda',
    destino: 'Porto',
    produto: 'Soja',
    qtdKg: 60000,
    valorSaca: 10,
    fechado: true,
    status: 'CONCLUIDA',
  })
  assert(
    await p.lancamentoFinanceiro.findUnique({
      where: {
        contaId_origemTipo_origemId: {
          contaId: 'default',
          origemTipo: 'RECEITA_FRETE',
          origemId: frete.id,
        },
      },
    }),
    'Frete → RECEBER',
  )
  await excluirReceitaFrete(frete.id)
  assert(
    !(await p.lancamentoFinanceiro.findFirst({
      where: { origemTipo: 'RECEITA_FRETE', origemId: frete.id },
    })),
    'Delete frete deixou RECEBER',
  )

  console.log(
    JSON.stringify({
      ok: true,
      checks: ['diesel-edit-delete', 'arla', 'manutencao-os-prev', 'pneus', 'frete-receber'],
    }),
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
