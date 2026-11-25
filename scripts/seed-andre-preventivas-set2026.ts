/**
 * Lança preventivas (planilha set/2026) na frota BEH do produtor ANDRE GANJA PIOTO.
 * Reexecutável: remove por doc = SEED-ANDRE-PREV-SET2026 e reinsere.
 */
import { PrismaClient } from '@prisma/client'
import { upsertPreventiva } from '../lib/persistencia-transportes'

const p = new PrismaClient()
const CONTA_ID = '74c58ba5-7f5b-4d5e-89fd-67ee9678161c'
const MARCA = 'SEED-ANDRE-PREV-SET2026'

const PLACAS = ['BEH6A13', 'BEH5A07', 'BEH6A11'] as const

type Linha = {
  data: string
  hodometro: number
  placa: string
  sistema: string
  itemServico: string
  qtd: number
  kmTroca: number | null
}

/** Dados da planilha Preventiva (print). KM troca null = célula vazia. */
const LINHAS: Linha[] = [
  {
    data: '2026-09-01',
    hodometro: 269657.2,
    placa: 'BEH6A13',
    sistema: 'PNEUS',
    itemServico: 'ALINHAMENTO E BALANCEAMENTO',
    qtd: 1,
    kmTroca: 274657.2,
  },
  {
    data: '2026-09-01',
    hodometro: 292887.5,
    placa: 'BEH6A11',
    sistema: 'RODAGEM',
    itemServico: 'AFERIR TACOGRAFO',
    qtd: 1,
    kmTroca: null,
  },
  {
    data: '2026-09-01',
    hodometro: 269657.2,
    placa: 'BEH6A13',
    sistema: 'RODAGEM',
    itemServico: 'AFERIR TACOGRAFO',
    qtd: 1,
    kmTroca: null,
  },
  {
    data: '2026-09-01',
    hodometro: 269657.2,
    placa: 'BEH6A13',
    sistema: 'FREIOS',
    itemServico: 'CUÍCA DE FREIO',
    qtd: 1,
    kmTroca: 319657.2,
  },
  {
    data: '2026-09-02',
    hodometro: 217992,
    placa: 'BEH5A07',
    sistema: 'ACOPLAMENTO',
    itemServico: 'TECNIL 5 RODAS',
    qtd: 1,
    kmTroca: 277992,
  },
  {
    data: '2026-09-02',
    hodometro: 292887.5,
    placa: 'BEH6A11',
    sistema: 'ACOPLAMENTO',
    itemServico: 'TECNIL 5 RODAS',
    qtd: 1,
    kmTroca: 352887.5,
  },
  {
    data: '2026-09-02',
    hodometro: 269657.2,
    placa: 'BEH6A13',
    sistema: 'ACOPLAMENTO',
    itemServico: 'TECNIL 5 RODAS',
    qtd: 1,
    kmTroca: 329657.2,
  },
  {
    data: '2026-09-03',
    hodometro: 292887.5,
    placa: 'BEH6A11',
    sistema: 'PNEUS',
    itemServico: 'NOVO M765 BRIDGESTONE',
    qtd: 8,
    kmTroca: null,
  },
  {
    data: '2026-09-03',
    hodometro: 292887.5,
    placa: 'BEH6A11',
    sistema: 'PNEUS',
    itemServico: 'NOVO R289 BRIDGESTONE',
    qtd: 2,
    kmTroca: 352887.5,
  },
  {
    data: '2026-09-03',
    hodometro: 269657.2,
    placa: 'BEH6A13',
    sistema: 'PNEUS',
    itemServico: 'NOVO R289 BRIDGESTONE',
    qtd: 2,
    kmTroca: 329657.2,
  },
  {
    data: '2026-09-03',
    hodometro: 217992,
    placa: 'BEH5A07',
    sistema: 'PNEUS',
    itemServico: 'ALINHAMENTO E BALANCEAMENTO',
    qtd: 1,
    kmTroca: 222992,
  },
  {
    data: '2026-09-04',
    hodometro: 217992,
    placa: 'BEH5A07',
    sistema: 'FREIOS',
    itemServico: 'TAMBOR DE FREIO',
    qtd: 1,
    kmTroca: null,
  },
  {
    data: '2026-09-09',
    hodometro: 217992,
    placa: 'BEH5A07',
    sistema: 'PNEUS',
    itemServico: 'NOVO FS440',
    qtd: 24,
    kmTroca: 317992,
  },
  {
    data: '2026-09-12',
    hodometro: 218109.6,
    placa: 'BEH6A13',
    sistema: 'PNEUS',
    itemServico: 'NOVO FS440',
    qtd: 24,
    kmTroca: 318109.6,
  },
]

async function main() {
  const usuario = await p.usuario.findFirst({
    where: { contaId: CONTA_ID },
    select: { nome: true, email: true, contaId: true },
  })
  if (!usuario) throw new Error(`Conta Andre não encontrada: ${CONTA_ID}`)
  console.log('Conta:', usuario.nome, usuario.email, usuario.contaId)

  const veiculos = await p.veiculo.findMany({
    where: { contaId: CONTA_ID, placa: { in: [...PLACAS] } },
    select: { placa: true, hodometroAtual: true },
  })
  if (veiculos.length < PLACAS.length) {
    throw new Error(
      `Veículos BEH incompletos na conta Andre: ${veiculos.map((v) => v.placa).join(', ') || '(nenhum)'}`,
    )
  }
  const hodometroAntes = new Map(veiculos.map((v) => [v.placa, v.hodometroAtual]))

  const removidos = await p.manutencaoPreventiva.deleteMany({ where: { doc: MARCA } })
  console.log('Removidos (reexecução):', removidos.count)

  let ok = 0
  for (const linha of LINHAS) {
    await upsertPreventiva({
      contaId: CONTA_ID,
      data: linha.data,
      hodometro: linha.hodometro,
      oficina: '',
      doc: MARCA,
      placa: linha.placa,
      sistema: linha.sistema,
      itemServico: linha.itemServico,
      qtd: linha.qtd,
      kmTroca: linha.kmTroca,
      fechado: true,
    })
    ok += 1
    console.log(
      `+ ${linha.data} ${linha.placa} ${linha.sistema} ${linha.itemServico} qtd=${linha.qtd}` +
        (linha.kmTroca != null ? ` kmTroca=${linha.kmTroca}` : ''),
    )
  }

  // Não deixar o seed reduzir hodômetro atual (upsertPreventiva só sobe; aqui reforça o max anterior).
  for (const placa of PLACAS) {
    const veiculo = await p.veiculo.findFirst({ where: { placa, contaId: CONTA_ID } })
    if (!veiculo) continue
    const alvo = Math.max(veiculo.hodometroAtual, hodometroAntes.get(placa) || 0)
    if (alvo > veiculo.hodometroAtual) {
      await p.veiculo.update({ where: { id: veiculo.id }, data: { hodometroAtual: alvo } })
    }
  }

  const total = await p.manutencaoPreventiva.count({
    where: { placa: { in: [...PLACAS] } },
  })
  console.log(`OK: ${ok} preventivas lançadas. Total nas placas BEH: ${total}`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => p.$disconnect())
