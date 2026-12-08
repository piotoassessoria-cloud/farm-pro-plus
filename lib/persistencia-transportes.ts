import { prisma } from '@/lib/db'
import { idCentroPorCodigo } from '@/lib/centros-custo'
import { ORIGEM, deletePorOrigem, upsertPorOrigem } from '@/lib/lancamentos-sync'
import {
  dataCalendarioLocal,
  dataCalendarioOuAgora,
  fimDoDiaCalendario,
  paraInputDate,
  hojeInputDate,
} from '@/lib/plantio'
import {
  calcularAlertaPreventiva,
  consumoEntreTanquesCheios,
  normalizarHodometroKm,
  ordenarPreventivasPorUrgencia,
  type AlertaPreventivaResumoDto,
} from '@/lib/transportes'
import { parseAetsEstaduais } from '@/lib/conjunto-aet'

function idNovo() {
  return crypto.randomUUID()
}

function dataOuAgora(valor?: string | Date | null) {
  return dataCalendarioOuAgora(valor)
}

// ——— Veículos ———

export async function listarVeiculos(contaId = 'default') {
  return prisma.veiculo.findMany({ where: { contaId }, orderBy: { placa: 'asc' } })
}

export async function upsertVeiculo(dado: {
  id?: string
  contaId?: string
  placa: string
  modelo: string
  marca: string
  ano?: number | null
  tipo: string
  renavam?: string | null
  chassi?: string | null
  antt?: string | null
  hodometroAtual?: number
  capacidadeCarga?: number | null
  mdfeJson?: string | null
  ativo?: boolean
}) {
  const contaId = dado.contaId || 'default'
  const placa = dado.placa.replace(/\s/g, '').toUpperCase()
  if (!placa) throw new Error('Informe a placa do veículo.')
  const data = {
    placa,
    modelo: dado.modelo,
    marca: dado.marca,
    ano: dado.ano ?? null,
    tipo: dado.tipo,
    renavam: dado.renavam || '',
    chassi: dado.chassi || '',
    antt: dado.antt || '',
    hodometroAtual: Number(dado.hodometroAtual) || 0,
    capacidadeCarga: Number(dado.capacidadeCarga) || 0,
    ativo: dado.ativo !== false,
  }
  const mdfePatch =
    dado.mdfeJson === undefined ? undefined : { mdfeJson: dado.mdfeJson }

  // Atualiza só se o id já existir nesta conta (id gerado no cliente = cadastro novo).
  if (dado.id) {
    const existente = await prisma.veiculo.findFirst({
      where: { id: dado.id, contaId },
      select: { id: true },
    })
    if (existente) {
      return prisma.veiculo.update({
        where: { id: existente.id },
        data: {
          ...data,
          ...(mdfePatch || {}),
        },
      })
    }
  }

  const porPlaca = await prisma.veiculo.findUnique({
    where: { contaId_placa: { contaId, placa } },
  })
  if (porPlaca) {
    return prisma.veiculo.update({
      where: { id: porPlaca.id },
      data: {
        modelo: data.modelo,
        marca: data.marca,
        ano: data.ano,
        tipo: data.tipo,
        renavam: data.renavam,
        chassi: data.chassi,
        antt: data.antt,
        hodometroAtual: data.hodometroAtual,
        capacidadeCarga: data.capacidadeCarga,
        ...(mdfePatch || {}),
        ativo: data.ativo,
      },
    })
  }

  return prisma.veiculo.create({
    data: {
      id: dado.id || idNovo(),
      ...data,
      mdfeJson: dado.mdfeJson ?? null,
      contaId,
    },
  })
}

// ——— Motoristas ———

export async function listarMotoristas(contaId = 'default') {
  return prisma.motorista.findMany({ where: { contaId }, orderBy: { nome: 'asc' } })
}

export async function upsertMotorista(dado: {
  id?: string
  contaId?: string
  nome: string
  cpf: string
  cnh?: string
  categoriaCnh?: string
  vencimentoCnh?: string | Date | null
  telefone?: string
  ativo?: boolean
  tipoRemuneracao?: string | null
  salarioBase?: number | null
  percentualComissao?: number | null
  baseComissao?: string | null
}) {
  const cpf = dado.cpf.replace(/\D/g, '')
  if (cpf.length !== 11) throw new Error('Informe o CPF do motorista com 11 dígitos.')
  const contaId = dado.contaId || 'default'
  const tipoRemuneracao = String(dado.tipoRemuneracao || 'COMISSAO_FRETE').toUpperCase()
  const salarioBase = Number(dado.salarioBase) || 0
  const percentualComissao = Number(dado.percentualComissao) || 0
  const baseComissao =
    String(dado.baseComissao || 'FRETE_BRUTO').toUpperCase() === 'FRETE_LIQUIDO'
      ? 'FRETE_LIQUIDO'
      : 'FRETE_BRUTO'
  const data = {
    nome: dado.nome.trim(),
    cpf,
    cnh: dado.cnh || '',
    categoriaCnh: dado.categoriaCnh || 'E',
    vencimentoCnh: dado.vencimentoCnh ? dataCalendarioOuAgora(dado.vencimentoCnh) : null,
    telefone: dado.telefone || '',
    ativo: dado.ativo !== false,
    tipoRemuneracao,
    salarioBase,
    percentualComissao,
    baseComissao,
    contaId,
  }
  const patchMotorista = {
    nome: data.nome,
    cpf: data.cpf,
    cnh: data.cnh,
    categoriaCnh: data.categoriaCnh,
    vencimentoCnh: data.vencimentoCnh,
    telefone: data.telefone,
    ativo: data.ativo,
    tipoRemuneracao: data.tipoRemuneracao,
    salarioBase: data.salarioBase,
    percentualComissao: data.percentualComissao,
    baseComissao: data.baseComissao,
  }

  let motorista
  if (dado.id) {
    const porId = await prisma.motorista.findFirst({
      where: { id: dado.id, contaId },
      select: { id: true },
    })
    if (porId) {
      motorista = await prisma.motorista.update({
        where: { id: dado.id },
        data: patchMotorista,
      })
    }
  }
  if (!motorista) {
    const porCpf = await prisma.motorista.findUnique({
      where: { contaId_cpf: { contaId, cpf } },
    })
    if (porCpf) {
      motorista = await prisma.motorista.update({
        where: { id: porCpf.id },
        data: {
          nome: data.nome,
          cnh: data.cnh,
          categoriaCnh: data.categoriaCnh,
          vencimentoCnh: data.vencimentoCnh,
          telefone: data.telefone,
          ativo: data.ativo,
          tipoRemuneracao: data.tipoRemuneracao,
          salarioBase: data.salarioBase,
          percentualComissao: data.percentualComissao,
          baseComissao: data.baseComissao,
        },
      })
    } else {
      motorista = await prisma.motorista.create({
        data: { id: dado.id || idNovo(), ...data },
      })
    }
  }
  const { sincronizarMotoristaComRh } = await import('@/lib/rh-folha-motorista')
  await sincronizarMotoristaComRh({
    contaId,
    motoristaId: motorista.id,
    nome: motorista.nome,
    cpf: motorista.cpf,
    tipoRemuneracao: motorista.tipoRemuneracao,
    salarioBase: motorista.salarioBase,
    percentualComissao: motorista.percentualComissao,
    baseComissao: motorista.baseComissao,
    telefone: motorista.telefone,
  })
  return prisma.motorista.findUniqueOrThrow({ where: { id: motorista.id } })
}

export async function excluirVeiculo(id: string, contaId?: string) {
  const where = contaId ? { id, contaId } : { id }
  const existente = await prisma.veiculo.findFirst({ where, select: { id: true } })
  if (!existente) throw new Error('Veículo não encontrado nesta conta.')
  return prisma.veiculo.delete({ where: { id } })
}

export async function excluirMotorista(id: string, contaId?: string) {
  const where = contaId ? { id, contaId } : { id }
  const existente = await prisma.motorista.findFirst({ where, select: { id: true } })
  if (!existente) throw new Error('Motorista não encontrado nesta conta.')
  return prisma.motorista.delete({ where: { id } })
}

export async function excluirManutencao(id: string, contaId?: string) {
  const existente = await prisma.manutencaoVeiculo.findFirst({
    where: { id, ...(contaId ? { veiculo: { contaId } } : {}) },
    select: { id: true },
  })
  if (!existente) throw new Error('Manutenção não encontrada nesta conta.')
  return prisma.manutencaoVeiculo.delete({ where: { id } })
}

// ——— Viagens / Fretes ———

export async function listarViagens(contaId?: string) {
  return prisma.viagemOperacional.findMany({
    where: contaId ? { veiculo: { contaId } } : undefined,
    orderBy: { dataSaida: 'desc' },
    include: { veiculo: true, motorista: true },
  })
}

export async function upsertViagem(dado: {
  id?: string
  codigoViagem?: number
  veiculoId: string
  motoristaId?: string | null
  origem: string
  destino: string
  tipoCarga: string
  pesoKg?: number
  valorFrete?: number
  valorPedagio?: number
  dataSaida: string | Date
  dataChegada?: string | Date | null
  kmInicial?: number
  kmFinal?: number | null
  status?: string
  observacao?: string | null
  contaId?: string
}) {
  const id = dado.id || idNovo()
  const veiculo = await prisma.veiculo.findFirst({
    where: {
      id: dado.veiculoId,
      ...(dado.contaId ? { contaId: dado.contaId } : {}),
    },
    select: { id: true, contaId: true },
  })
  if (!veiculo) throw new Error('Veículo não encontrado nesta conta.')
  if (dado.id) {
    const existente = await prisma.viagemOperacional.findFirst({
      where: { id: dado.id, veiculo: { contaId: veiculo.contaId } },
      select: { id: true },
    })
    if (!existente) throw new Error('Viagem não encontrada nesta conta.')
  }
  const existente = await prisma.viagemOperacional.findUnique({ where: { id } })
  let codigoViagem = dado.codigoViagem ?? existente?.codigoViagem
  if (!codigoViagem) {
    const ultimo = await prisma.viagemOperacional.findFirst({
      where: { veiculo: { contaId: veiculo.contaId } },
      orderBy: { codigoViagem: 'desc' },
      select: { codigoViagem: true },
    })
    codigoViagem = (ultimo?.codigoViagem || 0) + 1
  }
  const data = {
    codigoViagem,
    veiculoId: dado.veiculoId,
    motoristaId: dado.motoristaId || null,
    origem: dado.origem,
    destino: dado.destino,
    tipoCarga: dado.tipoCarga,
    pesoKg: Number(dado.pesoKg) || 0,
    valorFrete: Number(dado.valorFrete) || 0,
    valorPedagio: Number(dado.valorPedagio) || 0,
    dataSaida: dataOuAgora(dado.dataSaida),
    dataChegada: dado.dataChegada ? dataCalendarioLocal(dado.dataChegada) : null,
    kmInicial: Number(dado.kmInicial) || 0,
    kmFinal: dado.kmFinal == null ? null : Number(dado.kmFinal),
    status: dado.status || 'PLANEJADA',
    observacao: dado.observacao || null,
  }
  return prisma.viagemOperacional.upsert({
    where: { id },
    create: { id, ...data },
    update: data,
    include: { veiculo: true, motorista: true },
  })
}

// ——— Abastecimentos ———

export async function listarAbastecimentos(contaId?: string) {
  return prisma.abastecimento.findMany({
    where: contaId ? { veiculo: { contaId } } : undefined,
    orderBy: { data: 'desc' },
    include: { veiculo: true },
  })
}

export async function upsertAbastecimento(dado: {
  id?: string
  veiculoId: string
  data: string | Date
  litros: number
  valorLitro?: number
  valorTotal?: number
  hodometro: number
  posto?: string | null
  tipoCombustivel?: string
  tanqueCheio?: boolean
  contaId?: string
}) {
  const id = dado.id || idNovo()
  const litros = Number(dado.litros) || 0
  const valorLitro = Number(dado.valorLitro) || 0
  const valorTotal = dado.valorTotal != null ? Number(dado.valorTotal) : litros * valorLitro
  const hodometro = Number(dado.hodometro) || 0
  const data = {
    veiculoId: dado.veiculoId,
    data: dataOuAgora(dado.data),
    litros,
    valorLitro,
    valorTotal,
    hodometro,
    posto: dado.posto || '',
    tipoCombustivel: dado.tipoCombustivel || 'DIESEL',
    tanqueCheio: dado.tanqueCheio !== false,
  }

  return prisma.$transaction(async (tx) => {
    const veiculo = await tx.veiculo.findFirst({
      where: {
        id: dado.veiculoId,
        ...(dado.contaId ? { contaId: dado.contaId } : {}),
      },
    })
    if (!veiculo) throw new Error('Veículo não encontrado nesta conta.')
    const contaId = veiculo.contaId || dado.contaId || 'default'
    const item = await tx.abastecimento.upsert({
      where: { id },
      create: { id, ...data },
      update: data,
      include: { veiculo: true },
    })
    if (hodometro > veiculo.hodometroAtual) {
      await tx.veiculo.update({
        where: { id: dado.veiculoId },
        data: { hodometroAtual: hodometro },
      })
    }
    if (!dado.id && valorTotal > 0) {
      await tx.lancamentoFinanceiro.create({
        data: {
          id: idNovo(),
          descricao: `Abastecimento ${veiculo.placa || ''} — ${data.tipoCombustivel}`,
          tipo: 'PAGAR',
          categoria: 'COMBUSTIVEL',
          valor: valorTotal,
          dataVencimento: data.data,
          status: 'PENDENTE',
          contaId,
        },
      })
    }
    return item
  })
}

// ——— Manutenções ———

export async function listarManutencoes(contaId?: string) {
  const itens = await prisma.manutencaoVeiculo.findMany({
    where: contaId ? { veiculo: { contaId } } : undefined,
    orderBy: { data: 'desc' },
    include: { veiculo: true },
  })
  return itens.map((m) => ({
    ...m,
    anexoArquivo: parseListaArquivos(m.anexoArquivo),
  }))
}

export async function upsertManutencao(dado: {
  id?: string
  veiculoId: string
  tipo: string
  descricao: string
  data: string | Date
  hodometro?: number
  valor?: number
  oficina?: string | null
  proximaRevisaoKm?: number | null
  proximaRevisaoData?: string | Date | null
  status?: string
  anexoArquivo?: string | string[] | null
  contaId?: string
}) {
  const id = dado.id || idNovo()
  const hodometro = Number(dado.hodometro) || 0
  const veiculoOk = await prisma.veiculo.findFirst({
    where: {
      id: dado.veiculoId,
      ...(dado.contaId ? { contaId: dado.contaId } : {}),
    },
    select: { id: true, placa: true, contaId: true },
  })
  if (!veiculoOk) throw new Error('Veículo não encontrado nesta conta.')

  const anexosEntrada = parseListaArquivosFlex(dado.anexoArquivo)
  const anexosEspelhados: string[] = []
  const dataIso =
    typeof dado.data === 'string'
      ? dado.data.slice(0, 10)
      : dado.data instanceof Date
        ? paraInputDate(dado.data) || hojeInputDate()
        : hojeInputDate()
  for (const caminho of anexosEntrada) {
    let pathAtual = caminho
    try {
      const { garantirDocumentoComprovante } = await import('@/lib/documentos')
      const doc = await garantirDocumentoComprovante({
        caminhoOrigem: pathAtual,
        titulo: `OS · ${dataIso} · ${veiculoOk.placa || 'SEM-PLACA'} · ${dado.descricao}`.slice(0, 180),
        dataEmissao: dataIso,
        veiculoId: dado.veiculoId,
        veiculoPlaca: veiculoOk.placa,
        contaId: veiculoOk.contaId,
        subcategoria: 'Ordens de serviço',
      })
      if (doc?.caminhoArquivo) pathAtual = doc.caminhoArquivo
    } catch {
      // mantém caminho original
    }
    if (pathAtual) anexosEspelhados.push(pathAtual)
  }
  const anexoPath = anexosEspelhados.length ? serializarListaArquivos(anexosEspelhados) : null

  const tipoUp = String(dado.tipo || '').toUpperCase()
  const ehBateria = tipoUp === 'BATERIA'
  const data = {
    veiculoId: dado.veiculoId,
    tipo: dado.tipo,
    descricao: dado.descricao,
    data: dataOuAgora(dado.data),
    hodometro,
    valor: Number(dado.valor) || 0,
    oficina: dado.oficina || '',
    proximaRevisaoKm: ehBateria
      ? null
      : dado.proximaRevisaoKm == null
        ? null
        : Number(dado.proximaRevisaoKm),
    proximaRevisaoData: ehBateria ? dataValidadeOuNull(dado.proximaRevisaoData) : null,
    status: dado.status || 'CONCLUIDA',
    anexoArquivo: anexoPath,
  }

  return prisma.$transaction(async (tx) => {
    const item = await tx.manutencaoVeiculo.upsert({
      where: { id },
      create: { id, ...data },
      update: data,
      include: { veiculo: true },
    })
    const veiculo = await tx.veiculo.findUnique({ where: { id: dado.veiculoId } })
    if (veiculo && hodometro > veiculo.hodometroAtual) {
      await tx.veiculo.update({
        where: { id: dado.veiculoId },
        data: { hodometroAtual: hodometro },
      })
    }
    if (!dado.id && data.valor > 0) {
      await tx.lancamentoFinanceiro.create({
        data: {
          id: idNovo(),
          descricao: `Manutenção ${veiculo?.placa || ''} — ${data.tipo}`,
          tipo: 'PAGAR',
          categoria: 'OUTROS',
          valor: data.valor,
          dataVencimento: data.data,
          status: 'PENDENTE',
        },
      })
    }
    return item
  })
}

// ——— Planilha 2026: Receitas de frete ———

const CATEGORIAS_DESPESA = new Set([
  'DIESEL',
  'DIESEL_S10', // legado
  'ARLA',
  'MANUTENCAO',
  'PNEUS',
  'RODAGEM',
  'SEGUROS',
  'FOLHA',
  'IMPOSTOS',
  'COMISSOES',
  'INVESTIMENTO',
  'MILHO', // compra de carga (planilha)
  'ADIANTAMENTO_VALE',
  'DIARIA_VIAGEM',
])

function categoriaDespesaValida(categoria: string) {
  if (CATEGORIAS_DESPESA.has(categoria)) return true
  // Categorias cadastradas no fluxo (+): A-Z / 0-9 / _
  return /^[A-Z][A-Z0-9_]{1,39}$/.test(categoria)
}

function ehCategoriaDiesel(categoria: string) {
  return categoria === 'DIESEL' || categoria === 'DIESEL_S10'
}

function ehCategoriaInvestimento(categoria: string) {
  return String(categoria || '').toUpperCase() === 'INVESTIMENTO'
}

/** Compra de carga/commodity — não entra no custo total por km da frota. */
function ehCategoriaCargaCommodity(categoria: string) {
  return String(categoria || '').toUpperCase() === 'MILHO'
}

function categoriaNormDespesa(categoria: string) {
  return categoria === 'DIESEL_S10' ? 'DIESEL' : String(categoria || '').toUpperCase()
}

function ehCategoriaArla(categoria: string, detalhe?: string) {
  return categoria === 'ARLA' || /arla/i.test(detalhe || '')
}

function ehCategoriaCombustivel(categoria: string, detalhe?: string) {
  return ehCategoriaDiesel(categoria) || ehCategoriaArla(categoria, detalhe)
}

/** Mapeia tipo do lançamento → sistema da grade preventiva (alerta de KM). */
function sistemaDaManutencao(tipo?: string | null, sistemaInformado?: string | null) {
  const tipoUp = String(tipo || '').toUpperCase()
  if (tipoUp === 'BATERIA') return 'ELETRICA'
  if (sistemaInformado) return String(sistemaInformado).toUpperCase()
  if (tipoUp === 'PNEU') return 'PNEUS'
  if (tipoUp === 'OLEO') return 'MOTOR'
  if (tipoUp === 'REVISAO') return 'MOTOR'
  if (tipoUp === 'CORRETIVA') return 'MOTOR'
  return 'MOTOR'
}


function dataValidadeOuNull(valor?: string | Date | null) {
  if (valor == null || valor === '') return null
  if (valor instanceof Date) return Number.isNaN(valor.getTime()) ? null : valor
  const iso = String(valor).slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null
  return dataCalendarioOuAgora(iso)
}

function placaNorm(placa?: string | null) {
  return (placa || '').replace(/\s/g, '').toUpperCase()
}

function calcularSacasEFrete(
  qtdKg: number,
  valorSaca: number,
  sacasInformadas?: number | null,
  freteInformado?: number | null,
  valorTonelada?: number | null,
) {
  const sacas =
    sacasInformadas != null && !Number.isNaN(Number(sacasInformadas))
      ? Number(sacasInformadas)
      : qtdKg / 60
  const tonelada = Number(valorTonelada) || 0
  const freteTotal =
    freteInformado != null && !Number.isNaN(Number(freteInformado))
      ? Number(freteInformado)
      : tonelada > 0
        ? (qtdKg / 1000) * tonelada
        : sacas * valorSaca
  return { sacas, freteTotal }
}

const ORIGEM_DESPESA_TRANSPORTE = ORIGEM.DESPESA_TRANSPORTE
const ORIGEM_NFE_TRANSPORTE = ORIGEM.NFE_RECEBIDA_TRANSPORTE
const ORIGEM_RECEITA_FRETE = ORIGEM.RECEITA_FRETE

function irmaisLabel(qtd: number) {
  return `${qtd} item${qtd === 1 ? '' : 's'}`
}

type DbClient = {
  motorista: typeof prisma.motorista
  abastecimento: typeof prisma.abastecimento
  manutencaoVeiculo: typeof prisma.manutencaoVeiculo
  manutencaoPreventiva: typeof prisma.manutencaoPreventiva
  lancamentoFinanceiro: typeof prisma.lancamentoFinanceiro
}

async function resolverMotorista(
  db: DbClient,
  motoristaId?: string | null,
  motoristaNome?: string | null,
  contaId?: string | null,
): Promise<{ motoristaId: string | null; motoristaNome: string | null }> {
  const conta = String(contaId || '').trim() || undefined
  if (motoristaId) {
    const m = await db.motorista.findFirst({
      where: { id: String(motoristaId), ...(conta ? { contaId: conta } : {}) },
    })
    if (m) return { motoristaId: m.id, motoristaNome: m.nome }
  }
  const nome = motoristaNome ? String(motoristaNome).trim() : ''
  if (!nome) return { motoristaId: null, motoristaNome: null }
  const m = await db.motorista.findFirst({
    where: { nome, ...(conta ? { contaId: conta } : {}) },
  })
  return { motoristaId: m?.id || null, motoristaNome: nome }
}

async function limparEspelhosDespesa(db: DbClient, despesaId: string, contaId?: string) {
  await db.abastecimento.deleteMany({ where: { despesaId } })
  await db.manutencaoVeiculo.deleteMany({ where: { despesaId } })
  await db.manutencaoPreventiva.deleteMany({ where: { despesaId } })
  await db.lancamentoFinanceiro.deleteMany({
    where: {
      origemTipo: ORIGEM_DESPESA_TRANSPORTE,
      origemId: despesaId,
      ...(contaId ? { contaId } : {}),
    },
  })
}

export async function listarReceitasFrete(filtro?: {
  contaId?: string
  de?: string | null
  ate?: string | null
  veiculoPlaca?: string | null
  motoristaNome?: string | null
}) {
  const where: {
    contaId?: string
    data?: { gte?: Date; lte?: Date }
    veiculoPlaca?: string
    motoristaNome?: { contains: string }
  } = { contaId: filtro?.contaId || 'default' }
  if (filtro?.de || filtro?.ate) {
    where.data = {}
    if (filtro.de) where.data.gte = dataCalendarioOuAgora(filtro.de)
    if (filtro.ate) {
      where.data.lte = fimDoDiaCalendario(filtro.ate) || dataCalendarioOuAgora(filtro.ate)
    }
  }
  if (filtro?.veiculoPlaca) where.veiculoPlaca = placaNorm(filtro.veiculoPlaca)
  if (filtro?.motoristaNome) where.motoristaNome = { contains: filtro.motoristaNome.trim() }
  const rows = await prisma.viagemFrete.findMany({ where, orderBy: { data: 'desc' } })
  return rows.map((r) => {
    const nf = parseListaArquivos(r.nfArquivo || r.danfeArquivo)
    return {
      ...r,
      comprovantesArquivo: parseListaArquivos(r.comprovantesArquivo),
      comprovanteCfArquivo: parseListaArquivos(r.comprovanteCfArquivo),
      nfArquivo: nf,
      cteArquivo: parseListaArquivos(r.cteArquivo),
      mdfeArquivo: parseListaArquivos(r.mdfeArquivo),
      romaneioArquivo: parseListaArquivos(r.romaneioArquivo),
      reciboArquivo: parseListaArquivos(r.reciboArquivo),
      danfeArquivo: nf[0] || r.danfeArquivo || null,
    }
  })
}

function parseListaArquivos(raw: string | null | undefined): string[] {
  if (!raw?.trim()) return []
  try {
    const parsed = JSON.parse(raw) as unknown
    if (Array.isArray(parsed)) {
      return parsed.map((p) => String(p || '').trim()).filter(Boolean)
    }
  } catch {
    /* caminho único legado */
  }
  const unico = String(raw).trim()
  return unico ? [unico] : []
}

function parseListaArquivosFlex(valor: string | string[] | null | undefined): string[] {
  if (valor == null) return []
  if (Array.isArray(valor)) {
    return valor.map((p) => String(p || '').trim()).filter(Boolean)
  }
  return parseListaArquivos(String(valor))
}

function serializarListaArquivos(lista: string[] | null | undefined): string {
  const limpa = (lista || []).map((p) => String(p || '').trim()).filter(Boolean)
  return JSON.stringify(limpa)
}

/** undefined = não alterar; null/"[]" = limpar; string|string[] = gravar JSON. */
function serializarCampoArquivosOpcional(
  valor: string | string[] | null | undefined,
): string | null | undefined {
  if (valor === undefined) return undefined
  const lista = parseListaArquivosFlex(valor)
  return lista.length ? serializarListaArquivos(lista) : null
}

export async function upsertReceitaFrete(dado: {
  id?: string
  contaId?: string
  codigoViagem: string
  data: string | Date
  veiculoPlaca: string
  motoristaId?: string | null
  motoristaNome?: string
  origem: string
  destino: string
  produto: string
  nf?: string | null
  nfComplementar?: string | null
  danfeArquivo?: string | string[] | null
  comprovantesArquivo?: string[] | null
  comprovanteCfArquivo?: string | string[] | null
  nfArquivo?: string | string[] | null
  cteArquivo?: string | string[] | null
  mdfeArquivo?: string | string[] | null
  romaneioArquivo?: string | string[] | null
  reciboArquivo?: string | string[] | null
  qtdKg?: number
  sacas?: number | null
  valorSaca?: number
  valorTonelada?: number
  freteTotal?: number | null
  valorPedagio?: number
  kmInicial?: number
  kmFinal?: number | null
  status?: string
  fechado?: boolean
  /** COMERCIAL | PROPRIO_FAZENDA */
  tipoOperacao?: string | null
  centroCustoFazendaId?: string | null
  safraId?: string | null
  custoRateioInterno?: number | null
}) {
  const id = dado.id || idNovo()
  const contaId = dado.contaId || 'default'
  const qtdKg = Number(dado.qtdKg) || 0
  const valorSaca = Number(dado.valorSaca) || 0
  const valorTonelada = Number(dado.valorTonelada) || 0
  const { sacas, freteTotal } = calcularSacasEFrete(
    qtdKg,
    valorSaca,
    dado.sacas,
    dado.freteTotal,
    valorTonelada,
  )
  const comprovantesArquivo =
    dado.comprovantesArquivo === undefined
      ? undefined
      : serializarListaArquivos(dado.comprovantesArquivo)
  const comprovanteCf = serializarCampoArquivosOpcional(dado.comprovanteCfArquivo)
  const nfArquivo = serializarCampoArquivosOpcional(dado.nfArquivo)
  const cteArquivo = serializarCampoArquivosOpcional(dado.cteArquivo)
  const mdfeArquivo = serializarCampoArquivosOpcional(dado.mdfeArquivo)
  const romaneioArquivo = serializarCampoArquivosOpcional(dado.romaneioArquivo)
  const reciboArquivo = serializarCampoArquivosOpcional(dado.reciboArquivo)
  const danfeArquivo =
    dado.danfeArquivo !== undefined
      ? (() => {
          const lista = parseListaArquivosFlex(dado.danfeArquivo)
          return lista[0] || null
        })()
      : nfArquivo !== undefined
        ? parseListaArquivos(nfArquivo)[0] || null
        : undefined

  return prisma.$transaction(async (tx) => {
    if (dado.id) {
      const existente = await tx.viagemFrete.findFirst({
        where: { id: dado.id, contaId },
        select: { id: true },
      })
      if (!existente) throw new Error('Frete não encontrado nesta conta.')
    }

    const motorista = await resolverMotorista(tx, dado.motoristaId, dado.motoristaNome, contaId)
    if (!motorista.motoristaNome) throw new Error('Informe o motorista.')
    const tipoOperacao =
      String(dado.tipoOperacao || 'COMERCIAL').toUpperCase() === 'PROPRIO_FAZENDA'
        ? 'PROPRIO_FAZENDA'
        : 'COMERCIAL'
    const proprioFazenda = tipoOperacao === 'PROPRIO_FAZENDA'
    const centroCustoFazendaId = proprioFazenda
      ? dado.centroCustoFazendaId
        ? String(dado.centroCustoFazendaId)
        : null
      : null
    const safraId = proprioFazenda
      ? dado.safraId
        ? String(dado.safraId)
        : null
      : null
    if (proprioFazenda && !centroCustoFazendaId) {
      throw new Error('Informe o centro de custo da fazenda para frete próprio.')
    }
    const custoRateioInformado =
      dado.custoRateioInterno == null || Number.isNaN(Number(dado.custoRateioInterno))
        ? null
        : Number(dado.custoRateioInterno)
    const kmRodado =
      dado.kmFinal != null &&
      !Number.isNaN(Number(dado.kmFinal)) &&
      Number(dado.kmFinal) > (Number(dado.kmInicial) || 0)
        ? Number(dado.kmFinal) - (Number(dado.kmInicial) || 0)
        : 0
    // Sugestão: se não informou rateio, usa freteTotal; se frete zerado e há KM, deixa null (UI sugere)
    const custoRateioInterno = proprioFazenda
      ? custoRateioInformado != null
        ? custoRateioInformado
        : freteTotal > 0
          ? freteTotal
          : null
      : null
    void kmRodado

    const data = {
      codigoViagem: String(dado.codigoViagem).trim(),
      data: dataOuAgora(dado.data),
      veiculoPlaca: placaNorm(dado.veiculoPlaca),
      motoristaId: motorista.motoristaId,
      motoristaNome: motorista.motoristaNome,
      origem: String(dado.origem).trim(),
      destino: String(dado.destino).trim(),
      produto: String(dado.produto).trim(),
      nf: dado.nf ? String(dado.nf) : null,
      nfComplementar: dado.nfComplementar ? String(dado.nfComplementar) : null,
      ...(danfeArquivo !== undefined ? { danfeArquivo } : {}),
      ...(comprovantesArquivo !== undefined ? { comprovantesArquivo } : {}),
      ...(comprovanteCf !== undefined ? { comprovanteCfArquivo: comprovanteCf } : {}),
      ...(nfArquivo !== undefined ? { nfArquivo } : {}),
      ...(cteArquivo !== undefined ? { cteArquivo } : {}),
      ...(mdfeArquivo !== undefined ? { mdfeArquivo } : {}),
      ...(romaneioArquivo !== undefined ? { romaneioArquivo } : {}),
      ...(reciboArquivo !== undefined ? { reciboArquivo } : {}),
      qtdKg,
      sacas,
      valorSaca,
      valorTonelada,
      freteTotal: proprioFazenda ? Number(custoRateioInterno) || freteTotal || 0 : freteTotal,
      valorPedagio: Number(dado.valorPedagio) || 0,
      kmInicial: Number(dado.kmInicial) || 0,
      kmFinal: dado.kmFinal == null || Number.isNaN(Number(dado.kmFinal)) ? null : Number(dado.kmFinal),
      status: String(dado.status || 'PLANEJADA'),
      fechado: dado.fechado !== false,
      tipoOperacao,
      centroCustoFazendaId,
      safraId,
      custoRateioInterno,
    }
    const item = await tx.viagemFrete.upsert({
      where: { id },
      create: { id, ...data, contaId },
      update: data,
    })
    // Frete próprio = rateio gerencial: NÃO gera receita comercial nem saída extra no caixa
    const geraReceber =
      !proprioFazenda && data.fechado && freteTotal > 0 && data.status !== 'CANCELADA'
    if (geraReceber) {
      await upsertPorOrigem(
        {
          contaId,
          origemTipo: ORIGEM_RECEITA_FRETE,
          origemId: id,
          descricao: `Frete ${data.codigoViagem} — ${data.veiculoPlaca}`,
          tipo: 'RECEBER',
          categoria: 'FRETE',
          valor: freteTotal,
          dataVencimento: data.data,
          status: 'PENDENTE',
          dataPagamento: null,
        },
        tx,
      )
    } else {
      await deletePorOrigem(
        { contaId, origemTipo: ORIGEM_RECEITA_FRETE, origemId: id },
        tx,
      )
    }
    return item
  }).then(async (item) => {
    const { sincronizarComissaoFrete } = await import('@/lib/rh-folha-motorista')
    await sincronizarComissaoFrete({
      contaId,
      freteId: item.id,
      codigoViagem: item.codigoViagem,
      data: item.data,
      veiculoPlaca: item.veiculoPlaca,
      motoristaId: item.motoristaId,
      origem: item.origem,
      destino: item.destino,
      freteTotal: item.freteTotal,
      valorPedagio: item.valorPedagio,
      status: item.status,
      tipoOperacao: item.tipoOperacao,
      fechado: item.fechado,
    })
    return item
  })
}

export async function excluirReceitaFrete(id: string, contaId?: string) {
  const { cancelarItemFolhaPorOrigem, ORIGEM_COMISSAO_FRETE } = await import(
    '@/lib/rh-folha-motorista'
  )
  return prisma.$transaction(async (tx) => {
    const where = contaId ? { id, contaId } : { id }
    const existente = await tx.viagemFrete.findFirst({
      where,
      select: { id: true, contaId: true },
    })
    if (!existente) throw new Error('Frete não encontrado nesta conta.')
    const conta = contaId || existente.contaId
    if (conta) {
      await deletePorOrigem({ contaId: conta, origemTipo: ORIGEM_RECEITA_FRETE, origemId: id }, tx)
    } else {
      await tx.lancamentoFinanceiro.deleteMany({
        where: { origemTipo: ORIGEM_RECEITA_FRETE, origemId: id },
      })
    }
    const deleted = await tx.viagemFrete.delete({ where: { id } })
    return deleted
  }).then(async (deleted) => {
    await cancelarItemFolhaPorOrigem(ORIGEM_COMISSAO_FRETE, id, contaId || deleted.contaId)
    return deleted
  })
}

// ——— Planilha 2026: Despesas ———

export async function listarDespesasTransporte(filtro?: {
  contaId?: string
  de?: string | null
  ate?: string | null
  veiculoPlaca?: string | null
  motoristaId?: string | null
  motoristaNome?: string | null
  categoria?: string | null
}) {
  const where: {
    contaId?: string
    data?: { gte?: Date; lte?: Date }
    veiculoPlaca?: string
    motoristaId?: string
    motoristaNome?: { contains: string }
    categoria?: string
  } = { contaId: filtro?.contaId || 'default' }
  if (filtro?.de || filtro?.ate) {
    where.data = {}
    if (filtro.de) where.data.gte = dataCalendarioOuAgora(filtro.de)
    if (filtro.ate) {
      where.data.lte = fimDoDiaCalendario(filtro.ate) || dataCalendarioOuAgora(filtro.ate)
    }
  }
  if (filtro?.veiculoPlaca) where.veiculoPlaca = placaNorm(filtro.veiculoPlaca)
  if (filtro?.motoristaId) where.motoristaId = filtro.motoristaId
  if (filtro?.motoristaNome) where.motoristaNome = { contains: filtro.motoristaNome.trim() }
  if (filtro?.categoria) where.categoria = filtro.categoria
  const itens = await prisma.despesaTransporte.findMany({ where, orderBy: { data: 'desc' } })
  const ids = itens.map((d) => d.id)
  const abasts =
    ids.length === 0
      ? []
      : await prisma.abastecimento.findMany({
          where: { despesaId: { in: ids } },
          select: { despesaId: true, tanqueCheio: true },
        })
  const tanquePorDespesa = new Map(
    abasts.map((a) => [a.despesaId as string, a.tanqueCheio] as const),
  )
  return itens.map((d) => ({
    ...d,
    comprovante: parseListaArquivos(d.comprovante),
    reciboArquivo: parseListaArquivos(d.reciboArquivo),
    ordemServicoArquivo: parseListaArquivos(d.ordemServicoArquivo),
    tanqueCheio: tanquePorDespesa.has(d.id)
      ? Boolean(tanquePorDespesa.get(d.id))
      : ehCategoriaDiesel(d.categoria)
        ? true
        : false,
  }))
}

export async function upsertDespesaTransporte(dado: {
  id?: string
  contaId?: string
  data: string | Date
  detalheDespesa: string
  qtd?: number
  valor?: number
  hodometroKm?: number | null
  veiculoPlaca: string
  motoristaId?: string | null
  motoristaNome?: string | null
  comprovante?: string | string[] | null
  reciboArquivo?: string | string[] | null
  ordemServicoArquivo?: string | string[] | null
  reciboNf?: string | null
  categoria: string
  tipoManutencao?: string | null
  sistemaPreventiva?: string | null
  kmTroca?: number | null
  /** Validade por data (Bateria). */
  validadeEm?: string | Date | null
  fechado?: boolean
  codigoViagem?: string | null
  chaveAcessoNfe?: string | null
  notaFiscalId?: string | null
  tanqueCheio?: boolean
  valorLitro?: number | null
  /** Quando true, sincroniza Abastecimento/OS mas não cria título financeiro (ex.: NF-e com título único). */
  omitirFinanceiro?: boolean
  /** Rateio gerencial: vincula o título financeiro ao centro de custo da fazenda. */
  ratearParaFazenda?: boolean
  centroCustoFazendaId?: string | null
  safraId?: string | null
}) {
  let categoria = String(dado.categoria || '').toUpperCase()
  if (categoria === 'DIESEL_S10') categoria = 'DIESEL'
  if (!categoriaDespesaValida(categoria)) {
    throw new Error('Categoria de despesa inválida.')
  }
  const id = dado.id || idNovo()
  const placa = placaNorm(dado.veiculoPlaca)
  const hodometroKm = dado.hodometroKm == null ? 0 : normalizarHodometroKm(dado.hodometroKm)
  const qtd = dado.qtd == null || Number.isNaN(Number(dado.qtd)) ? 1 : Number(dado.qtd)
  const valor = Number(dado.valor) || 0
  const detalhe = String(dado.detalheDespesa).trim()
  const tipoManutencao =
    categoria === 'MANUTENCAO' && dado.tipoManutencao
      ? String(dado.tipoManutencao).toUpperCase()
      : categoria === 'PNEUS'
        ? 'PNEU'
        : null
  const ehBateria = tipoManutencao === 'BATERIA'
  const syncCombustivel = ehCategoriaCombustivel(categoria, detalhe) && qtd > 0 && !!placa
  const syncManutencao = !!tipoManutencao && !!placa
  const tipoCombustivel = ehCategoriaArla(categoria, detalhe) ? 'ARLA' : 'DIESEL'
  const kmTroca = ehBateria
    ? null
    : dado.kmTroca == null || Number.isNaN(Number(dado.kmTroca))
      ? null
      : Number(dado.kmTroca)
  const validadeEm = ehBateria ? dataValidadeOuNull(dado.validadeEm) : null

  const dataIsoAnexo =
    typeof dado.data === 'string'
      ? dado.data.slice(0, 10)
      : dado.data instanceof Date
        ? paraInputDate(dado.data) || hojeInputDate()
        : hojeInputDate()
  const contaIdAnexo = dado.contaId || 'default'
  const centroCustoFrotaId = await idCentroPorCodigo(contaIdAnexo, 'FROTA')
  const ratearParaFazenda = Boolean(dado.ratearParaFazenda)
  const centroCustoFazendaIdRateio = ratearParaFazenda
    ? dado.centroCustoFazendaId
      ? String(dado.centroCustoFazendaId)
      : null
    : null
  const safraIdRateio = ratearParaFazenda && dado.safraId ? String(dado.safraId) : null
  if (ratearParaFazenda && !centroCustoFazendaIdRateio) {
    throw new Error('Informe o centro de custo da fazenda para ratear a despesa.')
  }
  const centroCustoFinanceiroId = ratearParaFazenda
    ? centroCustoFazendaIdRateio
    : centroCustoFrotaId

  async function espelharAnexo(
    caminho: string | null | undefined,
    subcategoria: string,
    prefixoTitulo = '',
  ) {
    let pathAtual = caminho ? String(caminho).trim() : null
    if (!pathAtual) return null
    try {
      const { garantirDocumentoComprovante } = await import('@/lib/documentos')
      const tituloBase = `${prefixoTitulo}${dataIsoAnexo} · ${placa || 'SEM-PLACA'} · ${detalhe}`.slice(0, 180)
      const doc = await garantirDocumentoComprovante({
        caminhoOrigem: pathAtual,
        titulo: tituloBase,
        dataEmissao: dataIsoAnexo,
        veiculoPlaca: placa,
        contaId: contaIdAnexo,
        subcategoria,
      })
      if (doc?.caminhoArquivo) pathAtual = doc.caminhoArquivo
    } catch {
      // mantém o caminho original se a sincronização falhar
    }
    return pathAtual
  }

  async function espelharAnexos(
    valor: string | string[] | null | undefined,
    subcategoria: string,
    prefixoTitulo = '',
  ) {
    const lista = parseListaArquivosFlex(valor)
    if (!lista.length) return null
    const espelhados: string[] = []
    for (const caminho of lista) {
      const pathAtual = await espelharAnexo(caminho, subcategoria, prefixoTitulo)
      if (pathAtual) espelhados.push(pathAtual)
    }
    return espelhados.length ? serializarListaArquivos(espelhados) : null
  }

  const comprovantePath = await espelharAnexos(dado.comprovante, 'Comprovantes')
  const reciboArquivoPath = await espelharAnexos(dado.reciboArquivo, 'Recibos')
  const ordemServicoPath = await espelharAnexos(dado.ordemServicoArquivo, 'Ordens de serviço', 'OS · ')

  let notaFiscalId = dado.notaFiscalId ? String(dado.notaFiscalId) : null
  let chaveAcessoNfe = dado.chaveAcessoNfe
    ? String(dado.chaveAcessoNfe).replace(/\D/g, '')
    : null
  // Recibo "NFe 5046#1" sem vínculo: recupera a nota para não duplicar no Financeiro
  if (!notaFiscalId) {
    const m = String(dado.reciboNf || detalhe).match(/NF-?e?\s*(\d+)/i)
    if (m) {
      const nota = await prisma.notaFiscal.findFirst({
        where: {
          numeroNota: Number(m[1]),
          OR: [{ origemNota: 'RECEBIDA_CONTRA' }, { status: 'RECEBIDA_CONTRA' }],
        },
        select: { id: true, chaveAcesso: true },
      })
      if (nota) {
        notaFiscalId = nota.id
        if (!chaveAcessoNfe) chaveAcessoNfe = nota.chaveAcesso.replace(/\D/g, '')
      }
    }
  }

  return prisma.$transaction(async (tx) => {
    const contaId = dado.contaId || 'default'
    const motorista = await resolverMotorista(tx, dado.motoristaId, dado.motoristaNome, contaId)
    const data = {
      data: dataOuAgora(dado.data),
      detalheDespesa: detalhe,
      qtd,
      valor,
      hodometroKm,
      veiculoPlaca: placa,
      motoristaId: motorista.motoristaId,
      motoristaNome: motorista.motoristaNome,
      comprovante: comprovantePath,
      reciboArquivo: reciboArquivoPath,
      ordemServicoArquivo: ordemServicoPath,
      reciboNf: dado.reciboNf ? String(dado.reciboNf) : null,
      categoria,
      tipoManutencao,
      kmTroca,
      validadeEm,
      fechado: dado.fechado !== false,
      codigoViagem: dado.codigoViagem ? String(dado.codigoViagem).trim() : null,
      chaveAcessoNfe,
      notaFiscalId,
      ratearParaFazenda,
      centroCustoFazendaId: centroCustoFazendaIdRateio,
      safraId: safraIdRateio,
      contaId,
    }
    const item = await tx.despesaTransporte.upsert({
      where: { id },
      create: { id, ...data },
      update: data,
    })
    const veiculo = placa ? await tx.veiculo.findFirst({ where: { placa, contaId } }) : null
    if (veiculo && hodometroKm > 0 && hodometroKm > veiculo.hodometroAtual) {
      await tx.veiculo.update({ where: { id: veiculo.id }, data: { hodometroAtual: hodometroKm } })
    }

    if (syncCombustivel && veiculo) {
      const valorLitro =
        dado.valorLitro != null && Number(dado.valorLitro) > 0
          ? Number(dado.valorLitro)
          : qtd > 0
            ? valor / qtd
            : 0
      const abastData = {
        veiculoId: veiculo.id,
        data: data.data,
        litros: qtd,
        valorLitro,
        valorTotal: valor,
        hodometro: hodometroKm,
        posto: data.reciboNf || '',
        tipoCombustivel,
        tanqueCheio: tipoCombustivel === 'DIESEL' ? dado.tanqueCheio !== false : false,
        despesaId: id,
      }
      await tx.abastecimento.upsert({
        where: { despesaId: id },
        create: { id: idNovo(), ...abastData },
        update: abastData,
      })
    } else {
      await tx.abastecimento.deleteMany({ where: { despesaId: id } })
    }

    if (syncManutencao) {
      const sistema = sistemaDaManutencao(tipoManutencao, dado.sistemaPreventiva)

      if (tipoManutencao !== 'PREVENTIVA' && veiculo) {
        const osData = {
          veiculoId: veiculo.id,
          tipo: tipoManutencao!,
          descricao: detalhe,
          data: data.data,
          hodometro: hodometroKm,
          valor,
          oficina: '',
          proximaRevisaoKm: kmTroca,
          proximaRevisaoData: validadeEm,
          status: 'CONCLUIDA',
          anexoArquivo: ordemServicoPath || reciboArquivoPath || comprovantePath || null,
          despesaId: id,
        }
        await tx.manutencaoVeiculo.upsert({
          where: { despesaId: id },
          create: { id: idNovo(), ...osData },
          update: osData,
        })
      } else {
        await tx.manutencaoVeiculo.deleteMany({ where: { despesaId: id } })
      }

      const enviaParaPreventiva =
        tipoManutencao === 'PREVENTIVA' ||
        (kmTroca != null && kmTroca > 0) ||
        (ehBateria && validadeEm != null)
      if (enviaParaPreventiva) {
        const prevData = {
          data: data.data,
          hodometro: hodometroKm,
          oficina: '',
          doc: data.reciboNf || `${tipoManutencao || ''}`,
          placa,
          sistema,
          itemServico: detalhe,
          qtd,
          kmTroca,
          validadeEm,
          fechado: data.fechado,
          despesaId: id,
          contaId,
        }
        await tx.manutencaoPreventiva.upsert({
          where: { despesaId: id },
          create: { id: idNovo(), ...prevData },
          update: prevData,
        })
      } else {
        await tx.manutencaoPreventiva.deleteMany({ where: { despesaId: id } })
      }
    } else {
      await tx.manutencaoVeiculo.deleteMany({ where: { despesaId: id } })
      await tx.manutencaoPreventiva.deleteMany({ where: { despesaId: id } })
    }

    // Financeiro: espelha custos de frota (não combustível só).
    // INVESTIMENTO não vira custo/financeiro — é CAPEX, só fica no cadastro de despesas.
    // Linhas de NF-e usam o título único NFE_RECEBIDA_TRANSPORTE — evita duplicar.
    const temTituloNfe = Boolean(data.notaFiscalId)
    const omitirLinhaFin =
      Boolean(dado.omitirFinanceiro) ||
      temTituloNfe ||
      ehCategoriaInvestimento(categoria)
    if (!omitirLinhaFin && valor > 0) {
      const statusFin = data.fechado ? 'PAGO' : 'PENDENTE'
      const catFin = syncCombustivel ? 'COMBUSTIVEL' : 'CUSTO_FROTA'
      const descBase = syncCombustivel
        ? `Abastecimento ${placa} — ${tipoCombustivel}`
        : `Custo frota ${placa} — ${detalhe}`
      const descFin = (ratearParaFazenda ? `${descBase} · rateio fazenda` : descBase).slice(0, 180)
      await upsertPorOrigem(
        {
          contaId,
          origemTipo: ORIGEM_DESPESA_TRANSPORTE,
          origemId: id,
          descricao: descFin,
          tipo: 'PAGAR',
          categoria: catFin,
          valor,
          dataVencimento: data.data,
          dataPagamento: statusFin === 'PAGO' ? data.data : null,
          status: statusFin,
          centroCustoId: centroCustoFinanceiroId,
        },
        tx,
      )
    } else {
      await deletePorOrigem(
        { contaId, origemTipo: ORIGEM_DESPESA_TRANSPORTE, origemId: id },
        tx,
      )
    }

    // Custo vindo de NF-e: um título único = soma das linhas (Pago se todas pagas)
    if (data.notaFiscalId) {
      const irmas = await tx.despesaTransporte.findMany({
        where: { notaFiscalId: data.notaFiscalId, contaId },
        select: { fechado: true, valor: true, reciboNf: true },
      })
      const todasPagas = irmas.length > 0 && irmas.every((d) => d.fechado)
      const totalNfe = irmas.reduce((s, d) => s + (d.valor || 0), 0)
      const statusFin = todasPagas ? 'PAGO' : 'PENDENTE'
      const descNfe =
        data.reciboNf?.includes('NFe')
          ? `NF-e frota (${placa}) · ${irmaisLabel(irmas.length)}`
          : `Custo frota NF (${placa}) · ${irmaisLabel(irmas.length)}`
      if (totalNfe > 0) {
        await upsertPorOrigem(
          {
            contaId,
            origemTipo: ORIGEM_NFE_TRANSPORTE,
            origemId: data.notaFiscalId,
            descricao: descNfe,
            tipo: 'PAGAR',
            categoria: 'CUSTO_FROTA',
            valor: totalNfe,
            dataVencimento: data.data,
            dataPagamento: statusFin === 'PAGO' ? data.data : null,
            status: statusFin,
            centroCustoId: centroCustoFrotaId,
          },
          tx,
        )
      }
    }

    return item
  }).then(async (item) => {
    const { sincronizarDespesaNaFolha } = await import('@/lib/rh-folha-motorista')
    await sincronizarDespesaNaFolha({
      contaId: item.contaId,
      despesaId: item.id,
      data: item.data,
      categoria: item.categoria,
      detalhe: item.detalheDespesa,
      valor: item.valor,
      motoristaId: item.motoristaId,
      motoristaNome: item.motoristaNome,
      veiculoPlaca: item.veiculoPlaca,
      fechado: item.fechado,
    })
    return item
  })
}

/** Sincroniza custos de frota da conta → Financeiro (Pago / A pagar). */
export async function sincronizarCustosFrotaNoFinanceiro(contaId: string) {
  const cid = contaId || 'default'
  const despesas = await prisma.despesaTransporte.findMany({
    where: { contaId: cid },
    orderBy: { data: 'desc' },
  })
  let sincronizados = 0
  for (const d of despesas) {
    await upsertDespesaTransporte({
      id: d.id,
      data: d.data,
      detalheDespesa: d.detalheDespesa,
      qtd: d.qtd,
      valor: d.valor,
      hodometroKm: d.hodometroKm,
      veiculoPlaca: d.veiculoPlaca,
      motoristaId: d.motoristaId,
      motoristaNome: d.motoristaNome,
      comprovante: d.comprovante,
      reciboArquivo: d.reciboArquivo,
      ordemServicoArquivo: d.ordemServicoArquivo,
      reciboNf: d.reciboNf,
      categoria: d.categoria,
      tipoManutencao: d.tipoManutencao,
      fechado: d.fechado,
      codigoViagem: d.codigoViagem,
      chaveAcessoNfe: d.chaveAcessoNfe,
      notaFiscalId: d.notaFiscalId,
      ratearParaFazenda: d.ratearParaFazenda,
      centroCustoFazendaId: d.centroCustoFazendaId,
      safraId: d.safraId,
      contaId: cid,
      // NF-e: não duplica linha; avulso/manual: gera título
      omitirFinanceiro: Boolean(d.notaFiscalId),
    })
    sincronizados += 1
  }
  return { processados: despesas.length, sincronizados }
}

export async function excluirDespesaTransporte(id: string, contaId?: string) {
  const {
    cancelarItemFolhaPorOrigem,
    ORIGEM_VALE_MOTORISTA,
    ORIGEM_DIARIA_VIAGEM,
    ORIGEM_FOLHA_DESPESA,
    ORIGEM_COMISSAO_DESPESA,
  } = await import('@/lib/rh-folha-motorista')
  return prisma.$transaction(async (tx) => {
    const where = contaId ? { id, contaId } : { id }
    const existente = await tx.despesaTransporte.findFirst({
      where,
      select: { id: true, contaId: true },
    })
    if (!existente) throw new Error('Despesa não encontrada nesta conta.')
    await limparEspelhosDespesa(tx, id, contaId || existente.contaId)
    return tx.despesaTransporte.delete({ where: { id } })
  }).then(async (deleted) => {
    const conta = contaId || deleted.contaId
    await cancelarItemFolhaPorOrigem(ORIGEM_VALE_MOTORISTA, id, conta)
    await cancelarItemFolhaPorOrigem(ORIGEM_DIARIA_VIAGEM, id, conta)
    await cancelarItemFolhaPorOrigem(ORIGEM_FOLHA_DESPESA, id, conta)
    await cancelarItemFolhaPorOrigem(ORIGEM_COMISSAO_DESPESA, id, conta)
    return deleted
  })
}

// ——— Planilha 2026: Preventivas ———

export async function listarPreventivas(filtro?: {
  contaId?: string | null
  placa?: string | null
  sistema?: string | null
  soAlertas?: boolean
}) {
  const contaId = filtro?.contaId || 'default'
  const where: { contaId: string; placa?: string; sistema?: string } = { contaId }
  if (filtro?.placa) where.placa = placaNorm(filtro.placa)
  if (filtro?.sistema) where.sistema = filtro.sistema
  const [itens, veiculos] = await Promise.all([
    prisma.manutencaoPreventiva.findMany({
      where,
      orderBy: [{ placa: 'asc' }, { sistema: 'asc' }, { data: 'desc' }],
    }),
    prisma.veiculo.findMany({
      where: { contaId },
      select: { placa: true, hodometroAtual: true },
    }),
  ])
  const hodometroPorPlaca = new Map(veiculos.map((v) => [placaNorm(v.placa), v.hodometroAtual]))
  const enriquecidos = itens.map((item) => {
    const hodometroAtual = hodometroPorPlaca.get(placaNorm(item.placa)) ?? 0
    const calc = calcularAlertaPreventiva({
      kmTroca: item.kmTroca,
      validadeEm: item.validadeEm,
      hodometroAtual,
    })
    return {
      ...item,
      hodometroAtual,
      alerta: calc.alerta,
      kmRestante: calc.kmRestante,
      diasRestantes: calc.diasRestantes,
      rotuloRestante: calc.rotuloRestante,
      urgencia: calc.urgencia,
    }
  })
  if (filtro?.soAlertas) {
    return ordenarPreventivasPorUrgencia(enriquecidos.filter((p) => p.alerta !== 'OK'))
  }
  return enriquecidos
}

export async function upsertPreventiva(dado: {
  id?: string
  contaId?: string
  data: string | Date
  hodometro: number
  oficina?: string | null
  doc?: string | null
  placa: string
  sistema: string
  itemServico: string
  qtd?: number
  kmTroca?: number | null
  validadeEm?: string | Date | null
  fechado?: boolean
}) {
  const id = dado.id || idNovo()
  const contaId = dado.contaId || 'default'
  const placa = placaNorm(dado.placa)
  const hodometro = Number(dado.hodometro) || 0
  const data = {
    data: dataOuAgora(dado.data),
    hodometro,
    oficina: dado.oficina || '',
    doc: dado.doc || '',
    placa,
    sistema: String(dado.sistema).toUpperCase(),
    itemServico: String(dado.itemServico).trim(),
    qtd: Number(dado.qtd) || 1,
    kmTroca: dado.kmTroca == null ? null : Number(dado.kmTroca),
    validadeEm: dataValidadeOuNull(dado.validadeEm),
    fechado: dado.fechado !== false,
    contaId,
  }
  return prisma.$transaction(async (tx) => {
    if (dado.id) {
      const existente = await tx.manutencaoPreventiva.findFirst({
        where: { id, contaId },
        select: { id: true },
      })
      if (!existente) throw new Error('Preventiva não encontrada nesta conta.')
    }
    const item = await tx.manutencaoPreventiva.upsert({
      where: { id },
      create: { id, ...data },
      update: data,
    })
    const veiculo = await tx.veiculo.findFirst({ where: { placa, contaId } })
    if (veiculo && hodometro > veiculo.hodometroAtual) {
      await tx.veiculo.update({ where: { id: veiculo.id }, data: { hodometroAtual: hodometro } })
    }
    return item
  })
}

export async function excluirPreventiva(id: string, contaId?: string) {
  if (contaId) {
    const existente = await prisma.manutencaoPreventiva.findFirst({
      where: { id, contaId },
      select: { id: true },
    })
    if (!existente) throw new Error('Preventiva não encontrada nesta conta.')
  }
  return prisma.manutencaoPreventiva.delete({ where: { id } })
}

// ——— Planilha 2026: Documentos / frota ———

function statusAet(vencimento?: Date | string | null) {
  if (!vencimento) return 'SEM_DATA' as const
  const hoje = new Date()
  hoje.setHours(0, 0, 0, 0)
  const lim = typeof vencimento === 'string' ? dataCalendarioLocal(vencimento) : new Date(vencimento)
  if (!lim) return 'SEM_DATA' as const
  lim.setHours(0, 0, 0, 0)
  const diffDias = Math.ceil((lim.getTime() - hoje.getTime()) / 86_400_000)
  if (diffDias < 0) return 'VENCIDO' as const
  if (diffDias <= 30) return 'PROXIMO' as const
  return 'OK' as const
}

function mapDocumentoFrota(item: {
  id: string
  motoristaId: string | null
  motoristaNome: string
  cavaloPlaca: string
  carreta1Placa: string | null
  dollyPlaca: string | null
  carreta2Placa: string | null
  cnhArquivo: string | null
  crlvCavalo: string | null
  crlvCarreta1: string | null
  crlvDolly: string | null
  crlvCarreta2: string | null
  vencimentoAetFed: Date | null
  aetFederalArquivo: string | null
  vencimentoAetEst: Date | null
  aetsEstaduaisJson: string | null
  apoliceSeguro: string | null
  apoliceSeguroVencimento: Date | null
  apoliceSeguroArquivo: string | null
  contratoServico: string | null
  contratoServicoArquivo: string | null
}) {
  const aets = parseAetsEstaduais(item.aetsEstaduaisJson, item.vencimentoAetEst).map((a) => ({
    ...a,
    vencimento: a.vencimento || null,
    arquivo: a.arquivo || null,
    alerta: statusAet(a.vencimento),
  }))
  return {
    ...item,
    aetFederalArquivo: item.aetFederalArquivo,
    aetsEstaduais: aets,
    apoliceSeguroVencimento: item.apoliceSeguroVencimento,
    apoliceSeguroArquivo: item.apoliceSeguroArquivo,
    contratoServicoArquivo: item.contratoServicoArquivo,
    alertaAetFed: statusAet(item.vencimentoAetFed),
    alertaAetEst: statusAet(aets[0]?.vencimento || item.vencimentoAetEst),
    alertaApolice: statusAet(item.apoliceSeguroVencimento),
  }
}

export async function listarDocumentosFrota(contaId?: string) {
  if (!contaId) {
    const itens = await prisma.documentoFrota.findMany({ orderBy: { cavaloPlaca: 'asc' } })
    return itens.map(mapDocumentoFrota)
  }
  const itens = await prisma.documentoFrota.findMany({
    where: {
      OR: [{ contaId }, { contaId: 'default' }],
    },
    orderBy: { cavaloPlaca: 'asc' },
  })
  // Filtra pela frota da conta (placas/motoristas) mantendo conjuntos com contaId
  const [placas, motoristas] = await Promise.all([
    prisma.veiculo.findMany({ where: { contaId }, select: { placa: true } }),
    prisma.motorista.findMany({ where: { contaId }, select: { id: true } }),
  ])
  const placaSet = new Set(placas.map((v) => v.placa))
  const motoristaSet = new Set(motoristas.map((m) => m.id))
  const filtrados = itens.filter(
    (item) =>
      item.contaId === contaId ||
      placaSet.has(item.cavaloPlaca) ||
      (item.motoristaId ? motoristaSet.has(item.motoristaId) : false),
  )
  return filtrados.map(mapDocumentoFrota)
}

export async function upsertDocumentoFrota(dado: {
  id?: string
  motoristaId?: string | null
  motoristaNome?: string
  cavaloPlaca: string
  carreta1Placa?: string | null
  dollyPlaca?: string | null
  carreta2Placa?: string | null
  cnhArquivo?: string | null
  crlvCavalo?: string | null
  crlvCarreta1?: string | null
  crlvDolly?: string | null
  crlvCarreta2?: string | null
  vencimentoAetFed?: string | Date | null
  aetFederalArquivo?: string | null
  vencimentoAetEst?: string | Date | null
  aetsEstaduais?: Array<{
    id?: string
    uf: string
    vencimento?: string | null
    arquivo?: string | null
  }> | null
  apoliceSeguro?: string | null
  apoliceSeguroVencimento?: string | Date | null
  apoliceSeguroArquivo?: string | null
  contaId?: string
  contratoServico?: string | null
  contratoServicoArquivo?: string | null
}) {
  const id = dado.id || idNovo()
  const contaId = dado.contaId || 'default'
  const motorista = await resolverMotorista(prisma, dado.motoristaId, dado.motoristaNome, contaId)
  if (!motorista.motoristaNome) throw new Error('Informe o motorista.')
  const { serializarAetsEstaduais, parseAetsEstaduais } = await import('@/lib/conjunto-aet')
  const aets =
    dado.aetsEstaduais != null
      ? dado.aetsEstaduais.map((a) => ({
          id: a.id || `aet-${a.uf}`,
          uf: a.uf,
          vencimento: a.vencimento || null,
          arquivo: a.arquivo || null,
        }))
      : parseAetsEstaduais(null, dado.vencimentoAetEst || null)
  const primeiroVenc = aets[0]?.vencimento || dado.vencimentoAetEst || null
  const data = {
    motoristaId: motorista.motoristaId,
    motoristaNome: motorista.motoristaNome,
    cavaloPlaca: placaNorm(dado.cavaloPlaca),
    carreta1Placa: dado.carreta1Placa ? placaNorm(dado.carreta1Placa) : null,
    dollyPlaca: dado.dollyPlaca ? placaNorm(dado.dollyPlaca) : null,
    carreta2Placa: dado.carreta2Placa ? placaNorm(dado.carreta2Placa) : null,
    cnhArquivo: dado.cnhArquivo ? String(dado.cnhArquivo) : null,
    crlvCavalo: dado.crlvCavalo ? String(dado.crlvCavalo) : null,
    crlvCarreta1: dado.crlvCarreta1 ? String(dado.crlvCarreta1) : null,
    crlvDolly: dado.crlvDolly ? String(dado.crlvDolly) : null,
    crlvCarreta2: dado.crlvCarreta2 ? String(dado.crlvCarreta2) : null,
    vencimentoAetFed: dado.vencimentoAetFed ? dataCalendarioLocal(dado.vencimentoAetFed) : null,
    aetFederalArquivo: dado.aetFederalArquivo ? String(dado.aetFederalArquivo) : null,
    vencimentoAetEst: primeiroVenc ? dataCalendarioLocal(primeiroVenc) : null,
    aetsEstaduaisJson: serializarAetsEstaduais(aets),
    apoliceSeguro: dado.apoliceSeguro ? String(dado.apoliceSeguro) : null,
    apoliceSeguroVencimento: dado.apoliceSeguroVencimento
      ? dataCalendarioLocal(dado.apoliceSeguroVencimento)
      : null,
    apoliceSeguroArquivo: dado.apoliceSeguroArquivo ? String(dado.apoliceSeguroArquivo) : null,
    contratoServico: dado.contratoServico ? String(dado.contratoServico) : null,
    contratoServicoArquivo: dado.contratoServicoArquivo
      ? String(dado.contratoServicoArquivo)
      : null,
    contaId,
  }
  const item = await prisma.documentoFrota.upsert({
    where: { id },
    create: { id, ...data },
    update: data,
  })
  const { sincronizarConjuntoComDocumentos } = await import('@/lib/conjunto-documentos-sync')
  await sincronizarConjuntoComDocumentos(item.id, contaId)
  return item
}

export async function excluirDocumentoFrota(id: string, contaId?: string) {
  if (contaId) {
    const doc = await prisma.documentoFrota.findUnique({ where: { id } })
    if (!doc) throw new Error('Documento não encontrado.')
    const placaOk = await prisma.veiculo.findFirst({
      where: { contaId, placa: doc.cavaloPlaca },
      select: { id: true },
    })
    const motoristaOk =
      doc.motoristaId &&
      (await prisma.motorista.findFirst({
        where: { id: doc.motoristaId, contaId },
        select: { id: true },
      }))
    const contaOk = doc.contaId === contaId
    if (!placaOk && !motoristaOk && !contaOk) throw new Error('Documento não pertence a esta conta.')
  }
  await prisma.documento.deleteMany({
    where: {
      origemConjuntoKey: { startsWith: `conjunto_${id}_` },
      ...(contaId ? { contaId } : {}),
    },
  })
  return prisma.documentoFrota.delete({ where: { id } })
}

// ——— Planilha 2026: Dashboard ———

export async function dashboardTransportes(filtro?: {
  contaId?: string
  de?: string | null
  ate?: string | null
  veiculoPlaca?: string | null
  motoristaNome?: string | null
  categoria?: string | null
}) {
  const contaId = filtro?.contaId || 'default'
  const [receitas, despesasTodas] = await Promise.all([
    listarReceitasFrete(filtro),
    listarDespesasTransporte(filtro),
  ])

  const categoriaFiltro = filtro?.categoria ? String(filtro.categoria).toUpperCase() : ''
  const despesas = categoriaFiltro
    ? despesasTodas.filter((d) => categoriaNormDespesa(d.categoria) === categoriaFiltro)
    : despesasTodas

  // Custos operacionais: INVESTIMENTO nunca entra em despesaTotal / resultado
  const despesasCusto = despesas.filter(
    (d) => !ehCategoriaInvestimento(categoriaNormDespesa(d.categoria)),
  )
  const investimentos = despesasTodas.filter((d) =>
    ehCategoriaInvestimento(categoriaNormDespesa(d.categoria)),
  )

  const receitasComerciais = receitas.filter(
    (r) => String(r.tipoOperacao || 'COMERCIAL').toUpperCase() !== 'PROPRIO_FAZENDA',
  )
  const fretesInternos = receitas.filter(
    (r) => String(r.tipoOperacao || '').toUpperCase() === 'PROPRIO_FAZENDA',
  )
  const receitaTotal = receitasComerciais.reduce((acc, item) => acc + (item.freteTotal || 0), 0)
  const atendimentoInternoTotal = fretesInternos.reduce(
    (acc, item) => acc + (Number(item.custoRateioInterno) || item.freteTotal || 0),
    0,
  )
  const despesaTotal = despesasCusto.reduce((acc, item) => acc + (item.valor || 0), 0)
  const investimentoTotal = investimentos.reduce((acc, item) => acc + (item.valor || 0), 0)

  // KPIs de abastecimento usam diesel do mesmo filtro de data/placa (sem forçar categoria)
  const baseCombustivel = despesasTodas
  const diesels = baseCombustivel.filter((d) => ehCategoriaDiesel(d.categoria))
  const arlas = baseCombustivel.filter((d) => ehCategoriaArla(d.categoria, d.detalheDespesa))

  // Média/custo por km: só trechos tanque cheio → tanque cheio (parciais no meio entram nos litros)
  const porPlacaFills = new Map<
    string,
    { data: Date; hodometro: number; litros: number; valor: number; tanqueCheio: boolean }[]
  >()
  for (const d of diesels) {
    const placa = placaNorm(d.veiculoPlaca)
    const fills = porPlacaFills.get(placa) || []
    const tanqueCheio =
      'tanqueCheio' in d && typeof (d as { tanqueCheio?: boolean }).tanqueCheio === 'boolean'
        ? Boolean((d as { tanqueCheio?: boolean }).tanqueCheio)
        : true
    fills.push({
      data: d.data,
      hodometro: Number(d.hodometroKm) || 0,
      litros: Number(d.qtd) || 0,
      valor: Number(d.valor) || 0,
      tanqueCheio,
    })
    porPlacaFills.set(placa, fills)
  }

  let kmPercorrido = 0
  let litrosConsumoKm = 0
  let valorConsumoKm = 0
  for (const fills of porPlacaFills.values()) {
    const c = consumoEntreTanquesCheios(fills)
    kmPercorrido += c.kmPercorrido
    litrosConsumoKm += c.litrosConsumo
    valorConsumoKm += c.valorConsumo
  }

  const litrosDiesel = diesels.reduce((acc, d) => acc + (Number(d.qtd) || 0), 0)
  const litrosArla = arlas.reduce((acc, d) => acc + (Number(d.qtd) || 0), 0)
  const totalAbastecidoDiesel = diesels.reduce((acc, d) => acc + (Number(d.valor) || 0), 0)
  const valorArla = arlas.reduce((acc, d) => acc + (Number(d.valor) || 0), 0)
  const totalAbastecido = totalAbastecidoDiesel + valorArla
  const totalLitrosCombustivel = litrosDiesel // total comprado no filtro (pode incluir fora do trecho)

  // Média e custo diesel/km: mesma base do trecho cheio→cheio
  const mediaFielKmL =
    litrosConsumoKm > 0 && kmPercorrido > 0 ? kmPercorrido / litrosConsumoKm : null
  const custoDieselPorKm =
    kmPercorrido > 0 && valorConsumoKm > 0 ? valorConsumoKm / kmPercorrido : null
  // Custo total/km: custos operacionais da frota ÷ km (sem CAPEX e sem compra de milho/carga)
  const despesaFrotaParaKm = despesasCusto
    .filter((d) => !ehCategoriaCargaCommodity(categoriaNormDespesa(d.categoria)))
    .reduce((acc, item) => acc + (item.valor || 0), 0)
  const custoTotalPorKm =
    kmPercorrido > 0 && despesaFrotaParaKm > 0 ? despesaFrotaParaKm / kmPercorrido : null
  const mediaPorLitro = litrosDiesel > 0 ? totalAbastecidoDiesel / litrosDiesel : null
  const consumoArlaPct = litrosDiesel > 0 ? (litrosArla / litrosDiesel) * 100 : null

  const porCategoria: Record<string, number> = {}
  const metaCategoria = new Map<string, { valor: number; qtd: number; litros: number }>()
  for (const d of despesas) {
    const cat = categoriaNormDespesa(d.categoria)
    porCategoria[cat] = (porCategoria[cat] || 0) + (d.valor || 0)
    const meta = metaCategoria.get(cat) || { valor: 0, qtd: 0, litros: 0 }
    meta.valor += Number(d.valor) || 0
    meta.qtd += 1
    if (ehCategoriaDiesel(cat) || ehCategoriaArla(cat, d.detalheDespesa)) {
      meta.litros += Number(d.qtd) || 0
    }
    metaCategoria.set(cat, meta)
  }

  const categorias = [...metaCategoria.entries()]
    .map(([categoria, meta]) => ({
      categoria,
      valor: meta.valor,
      qtd: meta.qtd,
      litros: meta.litros,
      // % sobre custos (investimento fica 0% na coluna — não é custo)
      percentual:
        ehCategoriaInvestimento(categoria) || despesaTotal <= 0
          ? 0
          : (meta.valor / despesaTotal) * 100,
    }))
    .sort((a, b) => {
      const aInv = ehCategoriaInvestimento(a.categoria) ? 1 : 0
      const bInv = ehCategoriaInvestimento(b.categoria) ? 1 : 0
      if (aInv !== bInv) return aInv - bInv
      return b.valor - a.valor
    })

  const alertasPreventivasRaw = await listarPreventivas({
    contaId,
    placa: filtro?.veiculoPlaca || undefined,
    soAlertas: true,
  })
  const alertasPreventivasLista: AlertaPreventivaResumoDto[] = alertasPreventivasRaw.map((p) => ({
    id: p.id,
    placa: p.placa,
    sistema: p.sistema,
    itemServico: p.itemServico,
    alerta: p.alerta === 'PROXIMO' ? 'PROXIMO' : 'VENCIDO',
    kmRestante: p.kmRestante ?? null,
    diasRestantes: p.diasRestantes ?? null,
    rotuloRestante: p.rotuloRestante || (p.alerta === 'VENCIDO' ? 'Vencido' : 'Próximo'),
    hodometroAtual: p.hodometroAtual ?? 0,
    kmTroca: p.kmTroca,
    validadeEm: p.validadeEm ? p.validadeEm.toISOString() : null,
  }))
  const documentos = await listarDocumentosFrota()
  const alertasAet = documentos.filter(
    (d) =>
      (d.alertaAetFed !== 'OK' && d.alertaAetFed !== 'SEM_DATA') ||
      (d.alertaAetEst !== 'OK' && d.alertaAetEst !== 'SEM_DATA'),
  )

  return {
    receitaTotal,
    atendimentoInternoTotal,
    qtdAtendimentoInterno: fretesInternos.length,
    despesaTotal,
    investimentoTotal,
    // Atendimento interno conta como receita de transportes no resultado
    resultadoLiquido: receitaTotal + atendimentoInternoTotal - despesaTotal,
    mediaFielKmL,
    consumoArlaPct,
    litrosDiesel,
    litrosArla,
    kmTotal: kmPercorrido,
    qtdReceitas: receitasComerciais.length,
    qtdDespesas: despesasCusto.length,
    qtdInvestimentos: investimentos.length,
    porCategoria,
    categorias,
    abastecimento: {
      mediaPorKm: mediaFielKmL,
      custoDieselPorKm,
      custoTotalPorKm,
      custoPorKm: custoDieselPorKm,
      totalAbastecido,
      totalLitros: totalLitrosCombustivel,
      mediaPorLitro,
      kmPercorrido,
      litrosTrecho: litrosConsumoKm,
      valorTrecho: valorConsumoKm,
    },
    valorArla,
    alertasPreventivas: alertasPreventivasLista.length,
    alertasPreventivasLista,
    alertasAet: alertasAet.length,
  }
}
