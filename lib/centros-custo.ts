import { prisma } from '@/lib/db'

export type TipoCentroCusto = 'FAZENDA' | 'FROTA' | 'ADMIN'

/** Etapas padrão da fazenda (tipo FAZENDA). */
export const CENTROS_FAZENDA_PADRAO = [
  { codigo: 'CORRECAO_CALCARIO', nome: 'Correção / Calcário', tipo: 'FAZENDA' as const },
  { codigo: 'PLANTIO_SEMENTES', nome: 'Plantio e Sementes', tipo: 'FAZENDA' as const },
  { codigo: 'ADUBACAO_FERTILIZANTES', nome: 'Adubação / Fertilizantes', tipo: 'FAZENDA' as const },
  { codigo: 'APLICACOES_DEFENSIVOS', nome: 'Aplicações / Defensivos', tipo: 'FAZENDA' as const },
  { codigo: 'COLHEITA', nome: 'Colheita', tipo: 'FAZENDA' as const },
  { codigo: 'MAQUINARIO_AGRICOLA', nome: 'Maquinário Agrícola', tipo: 'FAZENDA' as const },
  { codigo: 'MAO_OBRA_ADMIN', nome: 'Mão de Obra e Administrativo Rural', tipo: 'FAZENDA' as const },
] as const

/** Centros auxiliares para sync de frota/transportes (fora do painel da fazenda). */
export const CENTROS_AUXILIARES = [
  { codigo: 'FROTA', nome: 'Frota / Transportes', tipo: 'FROTA' as const },
] as const

export const CENTROS_CUSTO_PADRAO = [...CENTROS_FAZENDA_PADRAO, ...CENTROS_AUXILIARES] as const

export type CodigoCentroPadrao = (typeof CENTROS_CUSTO_PADRAO)[number]['codigo']

export type CentroCustoDto = {
  id: string
  contaId: string
  nome: string
  tipo: TipoCentroCusto
  codigo: string
  ativo: boolean
}

function idNovo() {
  return crypto.randomUUID()
}

function slugCodigo(nome: string) {
  const base = String(nome || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 40)
  return base || `CENTRO_${Date.now().toString(36).toUpperCase()}`
}

function normalizarTipo(tipo?: string | null): TipoCentroCusto {
  const t = String(tipo || 'FAZENDA').toUpperCase()
  if (t === 'FROTA' || t === 'ADMIN') return t
  return 'FAZENDA'
}

function toDto(item: {
  id: string
  contaId: string
  nome: string
  tipo: string
  codigo: string
  ativo: boolean
}): CentroCustoDto {
  return {
    id: item.id,
    contaId: item.contaId,
    nome: item.nome,
    tipo: normalizarTipo(item.tipo),
    codigo: item.codigo,
    ativo: item.ativo,
  }
}

export async function garantirCentrosPadrao(contaId: string): Promise<CentroCustoDto[]> {
  const cid = contaId || 'default'
  for (const padrao of CENTROS_CUSTO_PADRAO) {
    // upsert evita Unique constraint em (contaId, codigo) sob requisições paralelas
    await prisma.centroCusto.upsert({
      where: { contaId_codigo: { contaId: cid, codigo: padrao.codigo } },
      create: {
        id: idNovo(),
        contaId: cid,
        nome: padrao.nome,
        tipo: padrao.tipo,
        codigo: padrao.codigo,
        ativo: true,
      },
      update: {
        tipo: padrao.tipo,
        nome: padrao.nome,
        ativo: true,
      },
    })
  }
  return listarCentrosCusto(cid)
}

export async function listarCentrosCusto(
  contaId: string,
  opts?: { soAtivos?: boolean; tipo?: TipoCentroCusto | TipoCentroCusto[] },
): Promise<CentroCustoDto[]> {
  const cid = contaId || 'default'
  const tipos = opts?.tipo
    ? Array.isArray(opts.tipo)
      ? opts.tipo
      : [opts.tipo]
    : undefined
  const itens = await prisma.centroCusto.findMany({
    where: {
      contaId: cid,
      ...(opts?.soAtivos ? { ativo: true } : {}),
      ...(tipos ? { tipo: { in: tipos } } : {}),
    },
    orderBy: [{ tipo: 'asc' }, { ativo: 'desc' }, { nome: 'asc' }],
  })
  return itens.map(toDto)
}

/** Garante seed e devolve o id do centro pelo código (ou null). */
export async function idCentroPorCodigo(
  contaId: string,
  codigo: CodigoCentroPadrao | string,
): Promise<string | null> {
  const cid = contaId || 'default'
  await garantirCentrosPadrao(cid)
  const item = await prisma.centroCusto.findUnique({
    where: { contaId_codigo: { contaId: cid, codigo: String(codigo).toUpperCase() } },
  })
  return item?.id || null
}

/** Mapeia tipo de operação de campo → código do centro de custo da fazenda. */
export function codigoCentroPorOperacao(tipoOperacao: string | null | undefined): CodigoCentroPadrao {
  const t = String(tipoOperacao || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
  if (t.includes('CALCAR') || t.includes('CORRECAO') || t === 'CORRECAO') return 'CORRECAO_CALCARIO'
  if (t === 'PLANTIO' || t.includes('SEMENT')) return 'PLANTIO_SEMENTES'
  if (t === 'ADUBACAO' || t.includes('ADUB') || t.includes('FERTIL')) return 'ADUBACAO_FERTILIZANTES'
  if (
    t === 'PULVERIZACAO' ||
    t === 'APLICACAO' ||
    t.includes('DEFENS') ||
    t.includes('PULVER')
  ) {
    return 'APLICACOES_DEFENSIVOS'
  }
  if (t === 'COLHEITA') return 'COLHEITA'
  if (t.includes('MAQUIN') || t.includes('DIESEL') || t.includes('TRATOR')) return 'MAQUINARIO_AGRICOLA'
  if (t.includes('MAO') || t.includes('ADMIN') || t.includes('FOLHA')) return 'MAO_OBRA_ADMIN'
  return 'PLANTIO_SEMENTES'
}

export async function idCentroPorOperacao(
  contaId: string,
  tipoOperacao: string | null | undefined,
): Promise<string | null> {
  return idCentroPorCodigo(contaId, codigoCentroPorOperacao(tipoOperacao))
}

export async function upsertCentroCusto(dado: {
  id?: string
  contaId: string
  nome: string
  tipo?: string
  codigo?: string
  ativo?: boolean
}): Promise<CentroCustoDto> {
  const cid = dado.contaId || 'default'
  const nome = String(dado.nome || '').trim()
  if (!nome) throw new Error('Informe o nome do centro de custo.')
  const tipo = normalizarTipo(dado.tipo)
  let codigo = String(dado.codigo || '').trim().toUpperCase()
  if (!codigo) codigo = slugCodigo(nome)
  if (!/^[A-Z][A-Z0-9_]{0,39}$/.test(codigo)) {
    throw new Error('Código inválido. Use letras, números e underscore.')
  }
  const id = dado.id || idNovo()
  const ativo = dado.ativo !== false

  if (dado.id) {
    const atual = await prisma.centroCusto.findFirst({ where: { id: dado.id, contaId: cid } })
    if (!atual) throw new Error('Centro de custo não encontrado.')
    const item = await prisma.centroCusto.update({
      where: { id: dado.id },
      data: { nome, tipo, ativo },
    })
    return toDto(item)
  }

  const item = await prisma.centroCusto.upsert({
    where: { contaId_codigo: { contaId: cid, codigo } },
    create: { id, contaId: cid, nome, tipo, codigo, ativo },
    update: { nome, tipo, ativo },
  })
  return toDto(item)
}

export async function desativarCentroCusto(id: string, contaId: string) {
  const item = await prisma.centroCusto.findFirst({ where: { id, contaId } })
  if (!item) throw new Error('Centro de custo não encontrado.')
  return prisma.centroCusto.update({ where: { id }, data: { ativo: false } })
}

/** Sugere código de centro a partir da categoria financeira / origem / operação. */
export function codigoCentroSugerido(opts: {
  categoria?: string | null
  origemTipo?: string | null
  tipoOperacao?: string | null
}): CodigoCentroPadrao {
  if (opts.tipoOperacao) return codigoCentroPorOperacao(opts.tipoOperacao)
  const cat = String(opts.categoria || '').toUpperCase()
  const origem = String(opts.origemTipo || '').toUpperCase()
  if (
    cat === 'CUSTO_FROTA' ||
    cat === 'COMBUSTIVEL' ||
    origem.includes('TRANSPORTE') ||
    origem.includes('DESPESA_TRANSPORTE')
  ) {
    return 'FROTA'
  }
  if (cat === 'FOLHA_PAGAMENTO' || origem.includes('FOLHA') || origem.includes('APONTAMENTO')) {
    return 'MAO_OBRA_ADMIN'
  }
  if (cat === 'ADUBO') return 'ADUBACAO_FERTILIZANTES'
  if (cat === 'SEMENTE') return 'PLANTIO_SEMENTES'
  if (cat === 'DEFENSIVO') return 'APLICACOES_DEFENSIVOS'
  if (cat === 'MAO_DE_OBRA') return 'MAO_OBRA_ADMIN'
  if (cat === 'CUSTO_FAZENDA') return 'PLANTIO_SEMENTES'
  return 'PLANTIO_SEMENTES'
}
