import { prisma } from '@/lib/db'
import { naturezasIniciais, type NaturezaCadastro } from '@/components/nota-fiscal/types'

export type NaturezaDto = {
  id: string
  descricao: string
  cfopPadrao: string
  ativo: boolean
  origemUf: string
  destinoUf: string
  quandoProduto: string
  createdAt?: string | Date
  updatedAt?: string | Date
}

export function naturezaParaCadastro(row: NaturezaDto): NaturezaCadastro {
  return {
    id: row.id,
    cfop: row.cfopPadrao,
    descricao: row.descricao,
    situacao: row.ativo ? 'ativa' : 'inativa',
    origemUf: row.origemUf || undefined,
    destinoUf: row.destinoUf || undefined,
    quandoProduto: row.quandoProduto || undefined,
  }
}

export async function listarNaturezas(incluirInativas = false, contaId = 'default') {
  const base = incluirInativas ? { contaId } : { contaId, ativo: true }
  const rows = await prisma.naturezaOperacao.findMany({
    where: base,
    orderBy: [{ cfopPadrao: 'asc' }, { descricao: 'asc' }],
  })
  if (rows.length === 0) {
    await semearNaturezasPadrao(contaId)
    return prisma.naturezaOperacao.findMany({
      where: base,
      orderBy: [{ cfopPadrao: 'asc' }, { descricao: 'asc' }],
    })
  }
  return rows
}

export async function semearNaturezasPadrao(contaId = 'default') {
  for (const item of naturezasIniciais) {
    const existente = await prisma.naturezaOperacao.findFirst({
      where: { cfopPadrao: item.cfop, contaId },
    })
    if (existente) continue
    await prisma.naturezaOperacao.create({
      data: {
        id: contaId === 'default' ? item.id : `${contaId.slice(0, 8)}-${item.id}`,
        descricao: item.descricao,
        cfopPadrao: item.cfop,
        ativo: item.situacao !== 'inativa',
        origemUf: item.origemUf || '',
        destinoUf: item.destinoUf || '',
        quandoProduto: item.quandoProduto || '',
        contaId,
      },
    })
  }
}

export async function upsertNatureza(dado: {
  id?: string
  contaId: string
  descricao: string
  cfopPadrao: string
  ativo?: boolean
  origemUf?: string
  destinoUf?: string
  quandoProduto?: string
}) {
  const contaId = String(dado.contaId || '').trim()
  if (!contaId) throw new Error('contaId obrigatório.')
  const id = dado.id || crypto.randomUUID()
  const data = {
    descricao: dado.descricao.trim(),
    cfopPadrao: String(dado.cfopPadrao || '').replace(/\D/g, '').slice(0, 4),
    ativo: dado.ativo !== false,
    origemUf: dado.origemUf || '',
    destinoUf: dado.destinoUf || '',
    quandoProduto: dado.quandoProduto || '',
    contaId,
  }
  if (!data.cfopPadrao || data.cfopPadrao.length !== 4) {
    throw new Error('Informe um CFOP com 4 dígitos.')
  }
  if (!data.descricao) throw new Error('Informe a descrição da natureza.')

  if (dado.id) {
    const existente = await prisma.naturezaOperacao.findFirst({
      where: { id, contaId },
      select: { id: true },
    })
    if (!existente) throw new Error('Natureza não encontrada nesta conta.')
  }

  return prisma.naturezaOperacao.upsert({
    where: { id },
    create: { id, ...data },
    update: {
      descricao: data.descricao,
      cfopPadrao: data.cfopPadrao,
      ativo: data.ativo,
      origemUf: data.origemUf,
      destinoUf: data.destinoUf,
      quandoProduto: data.quandoProduto,
    },
  })
}

export async function excluirNatureza(id: string, contaId: string) {
  const existente = await prisma.naturezaOperacao.findFirst({
    where: { id, contaId },
    select: { id: true },
  })
  if (!existente) throw new Error('Natureza não encontrada nesta conta.')
  return prisma.naturezaOperacao.delete({ where: { id } })
}

/** Cache client-side para emissão síncrona (transmitir/PDF) — só dados da API Prisma. */
let cacheClient: NaturezaCadastro[] | null = null

export function naturezasEmCache(): NaturezaCadastro[] {
  return cacheClient ?? []
}

export function definirCacheNaturezas(itens: NaturezaCadastro[]) {
  cacheClient = itens
}

export async function carregarNaturezasApi(incluirInativas = false): Promise<NaturezaCadastro[]> {
  const qs = incluirInativas ? '?todas=1' : ''
  const res = await fetch(`/api/cadastros/naturezas${qs}`, { cache: 'no-store' })
  if (!res.ok) throw new Error('Falha ao carregar naturezas.')
  const json = (await res.json()) as { ok?: boolean; naturezas?: NaturezaCadastro[] }
  const lista = Array.isArray(json.naturezas) ? json.naturezas : []
  definirCacheNaturezas(lista)
  return lista
}
