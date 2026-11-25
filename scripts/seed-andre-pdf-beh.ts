/**
 * Seed correto do produtor ANDRE GANJA PIOTO a partir do PDF
 * RELATORIO DESPESAS TRANSPORTES.pdf (frota BEH).
 * Fonte: scripts/data-andre-pdf-despesas.json (extraído das páginas do PDF).
 * Reexecutável: remove reciboNf = SEED-ANDRE-PDF-BEH.
 */
import { readFileSync, existsSync } from 'fs'
import { join } from 'path'
import { PrismaClient } from '@prisma/client'
import {
  upsertDespesaTransporte,
  upsertMotorista,
  upsertVeiculo,
} from '../lib/persistencia-transportes'

const p = new PrismaClient()
const CONTA_ID = '74c58ba5-7f5b-4d5e-89fd-67ee9678161c'
const MARCA = 'SEED-ANDRE-PDF-BEH'
const DATA_PATH = join(
  __dirname,
  existsSync(join(__dirname, 'data-andre-despesas-print.json'))
    ? 'data-andre-despesas-print.json'
    : 'data-andre-pdf-despesas.json',
)

const VEICULOS: Record<string, { modelo: string; marca: string; tipo: string }> = {
  BEH6A13: { modelo: 'FH', marca: 'Volvo', tipo: 'CAMINHAO' },
  BEH5A07: { modelo: 'FH', marca: 'Volvo', tipo: 'CAMINHAO' },
  BEH6A11: { modelo: 'FH', marca: 'Volvo', tipo: 'CAMINHAO' },
}

const CPF: Record<string, string> = {
  MARCELO: '00000000051',
  ADALBERTO: '00000000052',
  GUALTER: '00000000053',
}

type Linha = {
  data: string
  detalhe: string
  qtd?: number | null
  valor: number
  hodometro?: number | null
  placa: string
  motorista: string
  categoria: string
  fechado?: boolean
  codigoViagem?: string | null
}

type Payload = {
  despesas: Linha[]
  totais?: { somaValor?: number; porCategoria?: Record<string, number>; count?: number }
}

function normalizarCategoria(raw: string) {
  const c = String(raw || '')
    .trim()
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
  if (c === 'DIESEL_S10' || c === 'DIESEL S10' || c.startsWith('DIESEL')) return 'DIESEL'
  if (c.startsWith('ARLA')) return 'ARLA'
  if (c.startsWith('MANUT')) return 'MANUTENCAO'
  if (c.startsWith('PNEU')) return 'PNEUS'
  if (c.startsWith('SEGURO')) return 'SEGUROS'
  if (c.startsWith('FOLHA') || c.startsWith('SALARIO')) return 'FOLHA'
  if (c.startsWith('COMISS')) return 'COMISSOES'
  if (c.startsWith('INVEST')) return 'INVESTIMENTO'
  if (c.startsWith('MILHO')) return 'MILHO'
  if (c.startsWith('RODAG') || c === 'PEDAGIO' || c === 'LAVADOR') return 'RODAGEM'
  if (c.startsWith('DOC')) return 'DOCUMENTAL'
  return c || 'RODAGEM'
}

function normalizarPlaca(raw: string) {
  const p = String(raw || '')
    .replace(/\s/g, '')
    .toUpperCase()
  if (/BEH.?6.?A.?13|BEHGA13|BEHS?A13/i.test(p)) return 'BEH6A13'
  if (/BEH.?5.?A.?07|BEHS407|BEH5A07|BTH5A07/i.test(p)) return 'BEH5A07'
  if (/BEH.?6.?A.?11|BEH6AL1|BEH8A11|BEH6A11/i.test(p)) return 'BEH6A11'
  return p
}

function normalizarMotorista(raw: string) {
  const n = String(raw || '')
    .trim()
    .toUpperCase()
  if (/GUAL|GAUL|GAUT/.test(n)) return 'GUALTER'
  if (/MARC/.test(n)) return 'MARCELO'
  if (/ADAL|ADAUB/.test(n)) return 'ADALBERTO'
  return n || 'SEM MOTORISTA'
}

async function garantirCadastros(linhas: Linha[]) {
  const placas = [...new Set(linhas.map((l) => l.placa))]
  for (const placa of placas) {
    const meta = VEICULOS[placa] || { modelo: 'Caminhão', marca: '—', tipo: 'CAMINHAO' }
    const kmMax = Math.max(0, ...linhas.filter((l) => l.placa === placa).map((l) => l.hodometro || 0))
    const ex = await p.veiculo.findFirst({ where: { placa, contaId: CONTA_ID } })
    await upsertVeiculo({
      id: ex?.id,
      contaId: CONTA_ID,
      placa,
      modelo: meta.modelo,
      marca: meta.marca,
      tipo: meta.tipo,
      hodometroAtual: Math.max(ex?.hodometroAtual || 0, kmMax),
      ativo: true,
    })
  }

  const nomes = [...new Set(linhas.map((l) => l.motorista).filter((n) => n && n !== 'SEM MOTORISTA'))]
  const mapa = new Map<string, string>()
  for (const nome of nomes) {
    const cpf = CPF[nome] || `00000000${String(nome.length).padStart(3, '0')}`.slice(-11)
    const ex =
      (await p.motorista.findFirst({ where: { nome, contaId: CONTA_ID } })) ||
      (await p.motorista.findFirst({ where: { cpf, contaId: CONTA_ID } }))
    const item = await upsertMotorista({
      id: ex?.id,
      contaId: CONTA_ID,
      nome,
      cpf: ex?.cpf || cpf,
      cnh: ex?.cnh || '',
      categoriaCnh: 'E',
      ativo: true,
    })
    mapa.set(nome, item.id)
  }
  return mapa
}

async function limparSeedAnterior() {
  const antigas = await p.despesaTransporte.findMany({
    where: { reciboNf: MARCA, contaId: CONTA_ID },
    select: { id: true },
  })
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
  if (!existsSync(DATA_PATH)) {
    throw new Error(`Arquivo de dados não encontrado: ${DATA_PATH}`)
  }
  const payload = JSON.parse(readFileSync(DATA_PATH, 'utf8')) as Payload
  const linhas: Linha[] = (payload.despesas || [])
    .map((l) => ({
      ...l,
      placa: normalizarPlaca(l.placa),
      motorista: normalizarMotorista(l.motorista),
      categoria: normalizarCategoria(l.categoria),
      valor: Number(l.valor) || 0,
      qtd: l.qtd == null || Number.isNaN(Number(l.qtd)) ? null : Number(l.qtd),
      hodometro: l.hodometro == null || Number.isNaN(Number(l.hodometro)) ? null : Number(l.hodometro),
    }))
    .filter((l) => l.valor > 0 && l.data && l.placa)

  if (!linhas.length) throw new Error('Nenhuma despesa no JSON.')

  const motoristas = await garantirCadastros(linhas)
  const removidos = await limparSeedAnterior()

  const porCat: Record<string, { qtd: number; valor: number }> = {}
  let ok = 0
  for (const l of linhas) {
    const qtd = l.qtd != null && l.qtd > 0 ? l.qtd : 1
    const valorLitro =
      (l.categoria === 'DIESEL' || l.categoria === 'ARLA') && l.qtd && l.qtd > 0
        ? l.valor / l.qtd
        : null
    const item = await upsertDespesaTransporte({
      contaId: CONTA_ID,
      data: l.data,
      detalheDespesa: l.detalhe,
      qtd,
      valor: l.valor,
      valorLitro,
      hodometroKm: l.hodometro,
      veiculoPlaca: l.placa,
      motoristaId: motoristas.get(l.motorista) || null,
      motoristaNome: l.motorista,
      categoria: l.categoria,
      tipoManutencao: l.categoria === 'MANUTENCAO' ? 'CORRETIVA' : null,
      codigoViagem: l.codigoViagem || null,
      reciboNf: MARCA,
      fechado: l.fechado !== false,
      tanqueCheio: true,
    })
    ok++
    porCat[item.categoria] = porCat[item.categoria] || { qtd: 0, valor: 0 }
    porCat[item.categoria].qtd += 1
    porCat[item.categoria].valor += item.valor
  }

  const total = Object.values(porCat).reduce((s, x) => s + x.valor, 0)
  console.log(
    JSON.stringify(
      {
        ok: true,
        contaId: CONTA_ID,
        removidos,
        lancados: ok,
        total,
        alvoDespesas: 1051235.91,
        diff: total - 1051235.91,
        porCategoria: porCat,
        jsonTotais: payload.totais || null,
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
