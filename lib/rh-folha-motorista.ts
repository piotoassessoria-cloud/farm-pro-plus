import { prisma } from '@/lib/db'
import { idCentroPorCodigo } from '@/lib/centros-custo'
import { ORIGEM, upsertPorOrigem } from '@/lib/lancamentos-sync'
import { dataCalendarioOuAgora } from '@/lib/plantio'
import {
  rotuloTipoFolha,
  type BaseComissao,
  type ItemFolhaDto,
  type TipoRemuneracao,
} from '@/lib/rh'

export const ORIGEM_COMISSAO_FRETE = ORIGEM.COMISSAO_FRETE
export const ORIGEM_VALE_MOTORISTA = ORIGEM.VALE_MOTORISTA
export const ORIGEM_DIARIA_VIAGEM = ORIGEM.DIARIA_VIAGEM
export const ORIGEM_FOLHA_DESPESA = ORIGEM.FOLHA_DESPESA
export const ORIGEM_COMISSAO_DESPESA = ORIGEM.COMISSAO_DESPESA
export const ORIGEM_FECHAMENTO_FOLHA_MOT = ORIGEM.FECHAMENTO_FOLHA_MOT

const ORIGENS_DESPESA_FOLHA = [
  ORIGEM_VALE_MOTORISTA,
  ORIGEM_DIARIA_VIAGEM,
  ORIGEM_FOLHA_DESPESA,
  ORIGEM_COMISSAO_DESPESA,
] as const

export type { BaseComissao, ItemFolhaDto, TipoRemuneracao }

function idNovo() {
  return crypto.randomUUID()
}

function soCpf(valor: string | null | undefined) {
  return String(valor || '').replace(/\D/g, '')
}

export function competenciaDe(data: Date | string) {
  const d = typeof data === 'string' ? dataCalendarioOuAgora(data) : data
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  return `${y}-${m}`
}

export function temComissao(tipoRemuneracao: string | null | undefined, percentual: number | null | undefined) {
  const tipo = String(tipoRemuneracao || '').toUpperCase()
  const pct = Number(percentual) || 0
  return pct > 0 && (tipo === 'COMISSAO_FRETE' || tipo === 'MISTO')
}

/** Garante Funcionario MOTORISTA + vínculo no Motorista (mesma conta / CPF). */
export async function sincronizarMotoristaComRh(opcoes: {
  contaId: string
  motoristaId: string
  nome: string
  cpf: string
  tipoRemuneracao?: string | null
  salarioBase?: number | null
  percentualComissao?: number | null
  baseComissao?: string | null
  telefone?: string | null
}) {
  const contaId = opcoes.contaId || 'default'
  const cpf = soCpf(opcoes.cpf)
  if (cpf.length !== 11) return null
  const centroFrota = await idCentroPorCodigo(contaId, 'FROTA')
  const tipoRem =
    String(opcoes.tipoRemuneracao || 'COMISSAO_FRETE').toUpperCase() as TipoRemuneracao
  const pct = Number(opcoes.percentualComissao) || 0
  const salario = Number(opcoes.salarioBase) || 0
  const base =
    String(opcoes.baseComissao || 'FRETE_BRUTO').toUpperCase() === 'FRETE_LIQUIDO'
      ? 'FRETE_LIQUIDO'
      : 'FRETE_BRUTO'

  let funcionario = await prisma.funcionario.findUnique({
    where: { contaId_cpf: { contaId, cpf } },
  })
  if (funcionario) {
    funcionario = await prisma.funcionario.update({
      where: { id: funcionario.id },
      data: {
        nome: opcoes.nome.trim() || funcionario.nome,
        cargo: 'MOTORISTA',
        tipoRemuneracao: tipoRem,
        salarioFixo: salario || funcionario.salarioFixo || 0,
        percentualComissao: pct,
        baseComissao: base,
        centroCustoId: funcionario.centroCustoId || centroFrota,
        tipoContrato:
          tipoRem === 'DIARISTA'
            ? 'DIARISTA'
            : tipoRem === 'FIXO_CLT' || tipoRem === 'MISTO'
              ? 'CLT'
              : funcionario.tipoContrato || 'PRESTADOR',
      },
    })
  } else {
    funcionario = await prisma.funcionario.create({
      data: {
        id: idNovo(),
        nome: opcoes.nome.trim(),
        cpf,
        cargo: 'MOTORISTA',
        tipoContrato:
          tipoRem === 'DIARISTA' ? 'DIARISTA' : tipoRem === 'FIXO_CLT' || tipoRem === 'MISTO' ? 'CLT' : 'PRESTADOR',
        valorDiaria: 0,
        salarioFixo: salario,
        tipoRemuneracao: tipoRem,
        percentualComissao: pct,
        baseComissao: base,
        centroCustoId: centroFrota,
        contaId,
      },
    })
  }

  await prisma.motorista.update({
    where: { id: opcoes.motoristaId },
    data: {
      funcionarioId: funcionario.id,
      tipoRemuneracao: tipoRem,
      salarioBase: salario,
      percentualComissao: pct,
      baseComissao: base,
    },
  })
  return funcionario
}

/** Se cargo MOTORISTA no RH, garante Motorista em Transportes. */
export async function sincronizarFuncionarioMotorista(opcoes: {
  contaId: string
  funcionarioId: string
  nome: string
  cpf: string
  cargo: string
  tipoRemuneracao?: string | null
  salarioFixo?: number | null
  percentualComissao?: number | null
  baseComissao?: string | null
}) {
  if (String(opcoes.cargo || '').toUpperCase() !== 'MOTORISTA') return null
  const contaId = opcoes.contaId || 'default'
  const cpf = soCpf(opcoes.cpf)
  if (cpf.length !== 11) return null
  const tipoRem = String(opcoes.tipoRemuneracao || 'COMISSAO_FRETE').toUpperCase()
  const pct = Number(opcoes.percentualComissao) || 0
  const salario = Number(opcoes.salarioFixo) || 0
  const base =
    String(opcoes.baseComissao || 'FRETE_BRUTO').toUpperCase() === 'FRETE_LIQUIDO'
      ? 'FRETE_LIQUIDO'
      : 'FRETE_BRUTO'

  const existente = await prisma.motorista.findUnique({
    where: { contaId_cpf: { contaId, cpf } },
  })
  if (existente) {
    return prisma.motorista.update({
      where: { id: existente.id },
      data: {
        nome: opcoes.nome.trim() || existente.nome,
        funcionarioId: opcoes.funcionarioId,
        tipoRemuneracao: tipoRem,
        salarioBase: salario,
        percentualComissao: pct,
        baseComissao: base,
        ativo: true,
      },
    })
  }
  return prisma.motorista.create({
    data: {
      id: idNovo(),
      nome: opcoes.nome.trim(),
      cpf,
      cnh: '',
      categoriaCnh: 'E',
      telefone: '',
      ativo: true,
      funcionarioId: opcoes.funcionarioId,
      tipoRemuneracao: tipoRem,
      salarioBase: salario,
      percentualComissao: pct,
      baseComissao: base,
      contaId,
    },
  })
}

export async function upsertItemFolha(dado: {
  contaId: string
  funcionarioId: string
  motoristaId?: string | null
  tipo: string
  descricao: string
  data: Date | string
  valor: number
  natureza: 'CREDITO' | 'DESCONTO'
  status?: string
  freteId?: string | null
  veiculoPlaca?: string | null
  despesaId?: string | null
  clienteRota?: string | null
  origemTipo: string
  origemId: string
}) {
  const valor = Math.abs(Number(dado.valor) || 0)
  const data = typeof dado.data === 'string' ? dataCalendarioOuAgora(dado.data) : dado.data
  const competencia = competenciaDe(data)
  if (!(valor > 0)) {
    await prisma.itemFolhaMotorista.deleteMany({
      where: { origemTipo: dado.origemTipo, origemId: dado.origemId },
    })
    return null
  }
  return prisma.itemFolhaMotorista.upsert({
    where: {
      origemTipo_origemId: { origemTipo: dado.origemTipo, origemId: dado.origemId },
    },
    create: {
      id: idNovo(),
      contaId: dado.contaId,
      funcionarioId: dado.funcionarioId,
      motoristaId: dado.motoristaId || null,
      tipo: dado.tipo,
      descricao: dado.descricao.slice(0, 240),
      data,
      valor,
      natureza: dado.natureza,
      status: dado.status || 'PENDENTE',
      competencia,
      freteId: dado.freteId || null,
      veiculoPlaca: dado.veiculoPlaca || null,
      despesaId: dado.despesaId || null,
      clienteRota: dado.clienteRota || null,
      origemTipo: dado.origemTipo,
      origemId: dado.origemId,
    },
    update: {
      funcionarioId: dado.funcionarioId,
      motoristaId: dado.motoristaId || null,
      tipo: dado.tipo,
      descricao: dado.descricao.slice(0, 240),
      data,
      valor,
      natureza: dado.natureza,
      ...(dado.status ? { status: dado.status } : {}),
      competencia,
      freteId: dado.freteId || null,
      veiculoPlaca: dado.veiculoPlaca || null,
      despesaId: dado.despesaId || null,
      clienteRota: dado.clienteRota || null,
    },
  })
}

export async function cancelarItemFolhaPorOrigem(
  origemTipo: string,
  origemId: string,
  contaId?: string,
) {
  await prisma.itemFolhaMotorista.deleteMany({
    where: {
      origemTipo,
      origemId,
      ...(contaId ? { contaId } : {}),
    },
  })
}

/** Calcula e grava/estorna comissão do frete na pré-folha. */
export async function sincronizarComissaoFrete(opcoes: {
  contaId: string
  freteId: string
  codigoViagem: string
  data: Date
  veiculoPlaca: string
  motoristaId: string | null
  origem: string
  destino: string
  freteTotal: number
  valorPedagio: number
  status: string
  tipoOperacao: string
  fechado: boolean
}) {
  const origemId = opcoes.freteId
  const cancelar =
    !opcoes.fechado ||
    opcoes.status === 'CANCELADA' ||
    String(opcoes.tipoOperacao || '').toUpperCase() === 'PROPRIO_FAZENDA' ||
    !(opcoes.freteTotal > 0) ||
    !opcoes.motoristaId

  if (cancelar) {
    await cancelarItemFolhaPorOrigem(ORIGEM_COMISSAO_FRETE, origemId, opcoes.contaId)
    return null
  }

  const motorista = await prisma.motorista.findFirst({
    where: { id: opcoes.motoristaId!, contaId: opcoes.contaId },
  })
  if (!motorista) {
    await cancelarItemFolhaPorOrigem(ORIGEM_COMISSAO_FRETE, origemId, opcoes.contaId)
    return null
  }

  let funcionarioId = motorista.funcionarioId
  if (!funcionarioId) {
    const sync = await sincronizarMotoristaComRh({
      contaId: opcoes.contaId,
      motoristaId: motorista.id,
      nome: motorista.nome,
      cpf: motorista.cpf,
      tipoRemuneracao: motorista.tipoRemuneracao,
      salarioBase: motorista.salarioBase,
      percentualComissao: motorista.percentualComissao,
      baseComissao: motorista.baseComissao,
    })
    funcionarioId = sync?.id || null
  }
  if (!funcionarioId) return null

  const funcionario = await prisma.funcionario.findUnique({ where: { id: funcionarioId } })
  const tipoRem = funcionario?.tipoRemuneracao || motorista.tipoRemuneracao
  const pct = Number(funcionario?.percentualComissao ?? motorista.percentualComissao) || 0
  if (!temComissao(tipoRem, pct)) {
    await cancelarItemFolhaPorOrigem(ORIGEM_COMISSAO_FRETE, origemId, opcoes.contaId)
    return null
  }

  const base =
    String(funcionario?.baseComissao || motorista.baseComissao || 'FRETE_BRUTO').toUpperCase() ===
    'FRETE_LIQUIDO'
      ? Math.max(0, opcoes.freteTotal - (Number(opcoes.valorPedagio) || 0))
      : opcoes.freteTotal
  const valor = Math.round(base * (pct / 100) * 100) / 100
  if (!(valor > 0)) {
    await cancelarItemFolhaPorOrigem(ORIGEM_COMISSAO_FRETE, origemId, opcoes.contaId)
    return null
  }

  return upsertItemFolha({
    contaId: opcoes.contaId,
    funcionarioId,
    motoristaId: motorista.id,
    tipo: 'COMISSAO_FRETE',
    descricao: `Comissão Frete #${opcoes.codigoViagem} · ${opcoes.veiculoPlaca}`,
    data: opcoes.data,
    valor,
    natureza: 'CREDITO',
    freteId: opcoes.freteId,
    veiculoPlaca: opcoes.veiculoPlaca,
    clienteRota: `${opcoes.origem} → ${opcoes.destino}`,
    origemTipo: ORIGEM_COMISSAO_FRETE,
    origemId,
  })
}

async function cancelarTodasOrigensDespesa(despesaId: string, contaId?: string) {
  for (const origem of ORIGENS_DESPESA_FOLHA) {
    await cancelarItemFolhaPorOrigem(origem, despesaId, contaId)
  }
}

async function resolverMotoristaFolha(opcoes: {
  contaId: string
  motoristaId?: string | null
  motoristaNome?: string | null
  detalhe?: string | null
}) {
  const contaId = opcoes.contaId
  if (opcoes.motoristaId) {
    const porId = await prisma.motorista.findFirst({
      where: { id: opcoes.motoristaId, contaId },
    })
    if (porId) return porId
  }
  const nome = String(opcoes.motoristaNome || '').trim()
  if (nome) {
    const porNome = await prisma.motorista.findFirst({
      where: { contaId, nome: { equals: nome } },
    })
    if (porNome) return porNome
    const porContem = await prisma.motorista.findFirst({
      where: { contaId, nome: { contains: nome } },
    })
    if (porContem) return porContem
  }
  const detalhe = String(opcoes.detalhe || '').trim()
  if (detalhe) {
    const candidatos = await prisma.motorista.findMany({
      where: { contaId, ativo: true },
      select: { id: true, nome: true, cpf: true, funcionarioId: true, tipoRemuneracao: true, salarioBase: true, percentualComissao: true, baseComissao: true, telefone: true },
    })
    const upper = detalhe.toUpperCase()
    const hit = candidatos.find((m) => m.nome && upper.includes(m.nome.toUpperCase()))
    if (hit) {
      return prisma.motorista.findFirst({ where: { id: hit.id, contaId } })
    }
  }
  return null
}

async function garantirFuncionarioDoMotorista(
  contaId: string,
  motorista: {
    id: string
    nome: string
    cpf: string
    funcionarioId: string | null
    tipoRemuneracao: string
    salarioBase: number | null
    percentualComissao: number | null
    baseComissao: string
  },
) {
  if (motorista.funcionarioId) return motorista.funcionarioId
  const sync = await sincronizarMotoristaComRh({
    contaId,
    motoristaId: motorista.id,
    nome: motorista.nome,
    cpf: motorista.cpf,
    tipoRemuneracao: motorista.tipoRemuneracao,
    salarioBase: motorista.salarioBase,
    percentualComissao: motorista.percentualComissao,
    baseComissao: motorista.baseComissao,
  })
  return sync?.id || null
}

/** Honorários / gestão do sistema (ex.: HONORARIOS LUIS) — não entram na folha do motorista. */
export function ehDespesaGestaoSistema(detalhe: string, categoria?: string) {
  const d = String(detalhe || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
  const cat = String(categoria || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
  if (cat === 'GESTAO' || cat === 'SISTEMA' || cat === 'HONORARIOS' || cat === 'SOFTWARE') return true
  return (
    /HONORAR/.test(d) ||
    /\bGESTAO\b/.test(d) ||
    /\bSISTEMA\b/.test(d) ||
    /ASSINATURA/.test(d) ||
    /SOFTWARE|LICENCA|LICENÇA/.test(d) ||
    /AGRONOTA|FARM\s*PRO/.test(d)
  )
}

function tipoFolhaDeDespesa(categoria: string, detalhe: string) {
  const cat = categoria.toUpperCase()
  const d = detalhe.toUpperCase()
  if (cat === 'COMISSOES') return 'COMISSAO_AVULSA' as const
  if (cat === 'DIARIA_VIAGEM' || cat === 'DIARIA') return 'DIARIA' as const
  if (cat === 'ADIANTAMENTO_VALE' || cat === 'VALE') return 'ADIANTAMENTO_VALE' as const
  if (/SALARIO|SALÁRIO/.test(d)) return 'SALARIO_CLT' as const
  if (/DIARIA/.test(d)) return 'DIARIA' as const
  if (/\bVALE\b/.test(d) && !/PAGAMENTO|SALARIO|SALÁRIO/.test(d)) return 'ADIANTAMENTO_VALE' as const
  return 'OUTRO' as const
}

/** Folha / comissão / vale / diária a partir de DespesaTransporte. */
export async function sincronizarDespesaNaFolha(opcoes: {
  contaId: string
  despesaId: string
  data: Date
  categoria: string
  detalhe: string
  valor: number
  motoristaId: string | null
  motoristaNome?: string | null
  veiculoPlaca: string
  fechado?: boolean
}) {
  const cat = String(opcoes.categoria || '').toUpperCase()
  const isVale = cat === 'ADIANTAMENTO_VALE' || cat === 'VALE'
  const isDiaria = cat === 'DIARIA_VIAGEM' || cat === 'DIARIA'
  const isFolha = cat === 'FOLHA'
  const isComissao = cat === 'COMISSOES'
  if (!isVale && !isDiaria && !isFolha && !isComissao) {
    await cancelarTodasOrigensDespesa(opcoes.despesaId, opcoes.contaId)
    return null
  }
  // Honorários / gestão do sistema não são folha de motorista
  if (ehDespesaGestaoSistema(opcoes.detalhe, cat)) {
    await cancelarTodasOrigensDespesa(opcoes.despesaId, opcoes.contaId)
    return null
  }
  if (!(opcoes.valor > 0)) {
    await cancelarTodasOrigensDespesa(opcoes.despesaId, opcoes.contaId)
    return null
  }

  const motorista = await resolverMotoristaFolha({
    contaId: opcoes.contaId,
    motoristaId: opcoes.motoristaId,
    motoristaNome: opcoes.motoristaNome,
    detalhe: opcoes.detalhe,
  })
  if (!motorista) {
    await cancelarTodasOrigensDespesa(opcoes.despesaId, opcoes.contaId)
    return null
  }

  const funcionarioId = await garantirFuncionarioDoMotorista(opcoes.contaId, motorista)
  if (!funcionarioId) {
    await cancelarTodasOrigensDespesa(opcoes.despesaId, opcoes.contaId)
    return null
  }

  const tipo = tipoFolhaDeDespesa(cat, opcoes.detalhe)
  const origemTipo =
    tipo === 'ADIANTAMENTO_VALE'
      ? ORIGEM_VALE_MOTORISTA
      : tipo === 'DIARIA'
        ? ORIGEM_DIARIA_VIAGEM
        : isComissao || tipo === 'COMISSAO_AVULSA'
          ? ORIGEM_COMISSAO_DESPESA
          : ORIGEM_FOLHA_DESPESA

  // limpa outras origens do mesmo despesaId
  for (const o of ORIGENS_DESPESA_FOLHA) {
    if (o !== origemTipo) await cancelarItemFolhaPorOrigem(o, opcoes.despesaId, opcoes.contaId)
  }

  const natureza = tipo === 'ADIANTAMENTO_VALE' ? 'DESCONTO' : 'CREDITO'
  // Já pago no caixa da frota (fechado) → PAGO no extrato; vale continua PENDENTE para abater a folha
  const status =
    tipo === 'ADIANTAMENTO_VALE'
      ? 'PENDENTE'
      : opcoes.fechado === false
        ? 'PENDENTE'
        : 'PAGO'

  const rotulo =
    tipo === 'SALARIO_CLT'
      ? 'Salário CLT'
      : tipo === 'COMISSAO_AVULSA'
        ? 'Comissão'
        : tipo === 'DIARIA'
          ? 'Diária de viagem'
          : tipo === 'ADIANTAMENTO_VALE'
            ? 'Adiantamento/Vale'
            : 'Pagamento folha'

  return upsertItemFolha({
    contaId: opcoes.contaId,
    funcionarioId,
    motoristaId: motorista.id,
    tipo,
    descricao: `${rotulo} · ${opcoes.detalhe || opcoes.veiculoPlaca}`,
    data: opcoes.data,
    valor: opcoes.valor,
    natureza,
    status,
    despesaId: opcoes.despesaId,
    veiculoPlaca: opcoes.veiculoPlaca,
    origemTipo,
    origemId: opcoes.despesaId,
  })
}

/** Importa despesas FOLHA/COMISSOES/vale/diária existentes para a pré-folha (idempotente). */
export async function backfillFolhaDeDespesas(contaId: string) {
  const cid = contaId || 'default'
  const despesas = await prisma.despesaTransporte.findMany({
    where: {
      contaId: cid,
      categoria: { in: ['FOLHA', 'COMISSOES', 'ADIANTAMENTO_VALE', 'DIARIA_VIAGEM', 'VALE', 'DIARIA'] },
    },
    orderBy: { data: 'asc' },
  })
  let sincronizados = 0
  for (const d of despesas) {
    const item = await sincronizarDespesaNaFolha({
      contaId: cid,
      despesaId: d.id,
      data: d.data,
      categoria: d.categoria,
      detalhe: d.detalheDespesa,
      valor: d.valor,
      motoristaId: d.motoristaId,
      motoristaNome: d.motoristaNome,
      veiculoPlaca: d.veiculoPlaca,
      fechado: d.fechado,
    })
    if (item) sincronizados += 1
  }
  return { processados: despesas.length, sincronizados }
}

/** Lançamento manual na pré-folha (salário, comissão avulsa, diária, vale). */
export async function lancarItemFolhaManual(opcoes: {
  contaId: string
  funcionarioId: string
  motoristaId?: string | null
  tipo: 'SALARIO_CLT' | 'COMISSAO_AVULSA' | 'DIARIA' | 'ADIANTAMENTO_VALE' | 'OUTRO'
  descricao: string
  data: string | Date
  valor: number
  id?: string
}) {
  const contaId = opcoes.contaId || 'default'
  const funcionario = await prisma.funcionario.findFirst({
    where: { id: opcoes.funcionarioId, contaId },
  })
  if (!funcionario) throw new Error('Funcionário não encontrado nesta conta.')
  const valor = Math.abs(Number(opcoes.valor) || 0)
  if (!(valor > 0)) throw new Error('Informe um valor maior que zero.')
  const natureza = opcoes.tipo === 'ADIANTAMENTO_VALE' ? 'DESCONTO' : 'CREDITO'
  const data = typeof opcoes.data === 'string' ? dataCalendarioOuAgora(opcoes.data) : opcoes.data
  const origemId = opcoes.id || idNovo()
  const origemTipo = `MANUAL_${opcoes.tipo}`
  return upsertItemFolha({
    contaId,
    funcionarioId: funcionario.id,
    motoristaId: opcoes.motoristaId || null,
    tipo: opcoes.tipo,
    descricao: opcoes.descricao.trim() || rotuloTipoFolha(opcoes.tipo),
    data,
    valor,
    natureza,
    status: 'PENDENTE',
    origemTipo,
    origemId,
  })
}

export { rotuloTipoFolha }

export async function listarExtratoFolhaMotorista(filtro: {
  contaId: string
  funcionarioId?: string | null
  motoristaId?: string | null
  competencia?: string | null
  de?: string | null
  ate?: string | null
  status?: string | null
}) {
  const where: Record<string, unknown> = { contaId: filtro.contaId }
  if (filtro.funcionarioId) where.funcionarioId = filtro.funcionarioId
  if (filtro.motoristaId) where.motoristaId = filtro.motoristaId
  if (filtro.competencia) where.competencia = filtro.competencia
  if (filtro.status && filtro.status !== 'Todos') {
    where.status = filtro.status === 'Pago' ? 'PAGO' : filtro.status === 'A Pagar' ? 'PENDENTE' : filtro.status
  }
  if (filtro.de || filtro.ate) {
    const data: { gte?: Date; lte?: Date } = {}
    if (filtro.de) data.gte = dataCalendarioOuAgora(filtro.de)
    if (filtro.ate) data.lte = dataCalendarioOuAgora(filtro.ate)
    where.data = data
  }

  const itens = await prisma.itemFolhaMotorista.findMany({
    where,
    orderBy: [{ data: 'asc' }, { createdAt: 'asc' }],
    include: {
      funcionario: { select: { id: true, nome: true } },
      motorista: { select: { id: true, nome: true } },
    },
  })

  const dto: ItemFolhaDto[] = itens.map((i) => ({
    id: i.id,
    funcionarioId: i.funcionarioId,
    motoristaId: i.motoristaId,
    tipo: i.tipo,
    descricao: i.descricao,
    data: i.data.toISOString(),
    valor: i.valor,
    natureza: i.natureza === 'DESCONTO' ? 'DESCONTO' : 'CREDITO',
    status: i.status,
    competencia: i.competencia,
    freteId: i.freteId,
    veiculoPlaca: i.veiculoPlaca,
    despesaId: i.despesaId,
    clienteRota: i.clienteRota,
    funcionarioNome: i.funcionario?.nome,
    motoristaNome: i.motorista?.nome,
  }))

  let totalSalario = 0
  let totalComissoes = 0
  let qtdFretesComissao = 0
  let totalDiarias = 0
  let totalAdiantamentos = 0
  let liquido = 0
  for (const i of dto) {
    if (i.status === 'CANCELADO') continue
    const sinal = i.natureza === 'DESCONTO' ? -1 : 1
    const v = i.valor * sinal
    liquido += v
    if (i.tipo === 'SALARIO_CLT' || i.tipo === 'OUTRO') totalSalario += i.valor
    if (i.tipo === 'COMISSAO_FRETE' || i.tipo === 'COMISSAO_AVULSA') {
      totalComissoes += i.valor
      if (i.tipo === 'COMISSAO_FRETE') qtdFretesComissao += 1
    }
    if (i.tipo === 'DIARIA') totalDiarias += i.valor
    if (i.tipo === 'ADIANTAMENTO_VALE') totalAdiantamentos += i.valor
  }

  return {
    itens: dto,
    resumo: {
      totalSalario,
      totalComissoes,
      qtdFretesComissao,
      totalDiarias,
      totalAdiantamentos,
      liquido,
    },
  }
}

/** Fecha folha do período: marca itens pendentes como PAGO e lança consolidado no Financeiro (Frota). */
export async function fecharFolhaMotorista(opcoes: {
  contaId: string
  funcionarioId: string
  competencia: string
  dataPagamento?: string | Date
}) {
  const contaId = opcoes.contaId
  const competencia = opcoes.competencia
  const pendentes = await prisma.itemFolhaMotorista.findMany({
    where: {
      contaId,
      funcionarioId: opcoes.funcionarioId,
      competencia,
      status: 'PENDENTE',
    },
  })
  if (pendentes.length === 0) {
    throw new Error('Não há itens pendentes para fechar nesta competência.')
  }

  let liquido = 0
  for (const i of pendentes) {
    const v = Number(i.valor)
    if (!Number.isFinite(v)) continue
    liquido += i.natureza === 'DESCONTO' ? -v : v
  }
  // Vales já saíram no caixa da estrada: líquido a pagar = créditos − vales.
  // Se negativo, registra o saldo residual como RECEBER (ajuste) para não sumir do financeiro.
  const saldoNegativo = liquido < 0
  const valorAbs = Math.abs(liquido)
  if (!Number.isFinite(valorAbs)) {
    throw new Error('Valor líquido inválido no fechamento da folha.')
  }

  const fechamentoId = idNovo()
  const dataPag = opcoes.dataPagamento
    ? typeof opcoes.dataPagamento === 'string'
      ? dataCalendarioOuAgora(opcoes.dataPagamento)
      : opcoes.dataPagamento
    : new Date()
  const centroFrota = await idCentroPorCodigo(contaId, 'FROTA')
  const funcionario = await prisma.funcionario.findFirst({
    where: { id: opcoes.funcionarioId, contaId },
  })
  if (!funcionario) throw new Error('Funcionário não encontrado nesta conta.')

  await prisma.$transaction(async (tx) => {
    await tx.itemFolhaMotorista.updateMany({
      where: { id: { in: pendentes.map((p) => p.id) } },
      data: { status: 'PAGO', fechamentoId },
    })
    if (valorAbs > 0) {
      await upsertPorOrigem(
        {
          id: fechamentoId,
          contaId,
          origemTipo: ORIGEM_FECHAMENTO_FOLHA_MOT,
          origemId: `${opcoes.funcionarioId}:${competencia}`,
          descricao: saldoNegativo
            ? `Ajuste folha motorista ${funcionario.nome} · ${competencia} (vales > créditos)`
            : `Folha motorista ${funcionario.nome} · ${competencia}`,
          tipo: saldoNegativo ? 'RECEBER' : 'PAGAR',
          categoria: 'FOLHA_PAGAMENTO',
          valor: valorAbs,
          dataVencimento: dataPag,
          dataPagamento: dataPag,
          status: 'PAGO',
          centroCustoId: centroFrota,
        },
        tx,
      )
    }
  })

  return { fechamentoId, liquido, itens: pendentes.length }
}
