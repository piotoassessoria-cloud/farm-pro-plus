import type {
  ClienteCadastro,
  NotaFiscalEmitida,
  Produto,
  ProdutorCadastro,
  PropriedadeCadastro,
} from '@/components/nota-fiscal/types'
import { chaveUsuario, lerSessao } from '@/lib/sessao'

type Cache = {
  produtores: ProdutorCadastro[]
  propriedades: PropriedadeCadastro[]
  clientes: ClienteCadastro[]
  produtos: Produto[]
  notas: NotaFiscalEmitida[]
  pronto: boolean
}

const cache: Cache = {
  produtores: [],
  propriedades: [],
  clientes: [],
  produtos: [],
  notas: [],
  pronto: false,
}

const ROTAS = {
  produtores: '/api/cadastros/produtores',
  propriedades: '/api/cadastros/propriedades',
  clientes: '/api/cadastros/clientes',
  produtos: '/api/cadastros/produtos',
  notas: '/api/notas',
} as const

type Colecao = keyof typeof ROTAS

function lerLs(key: string): unknown[] {
  try {
    const bruto = localStorage.getItem(chaveUsuario(key))
    if (!bruto) return []
    const parsed = JSON.parse(bruto) as unknown
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { cache: 'no-store' })
  if (!res.ok) throw new Error(`Falha ao ler ${url}`)
  return (await res.json()) as T
}

async function putJson(url: string, body: unknown) {
  const res = await fetch(url, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`Falha ao gravar ${url}`)
}

function avisarNotasAtualizadas() {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event('farmpro:notas-atualizadas'))
}

/** Zera o cache em memória (troca de sessão/conta). */
export function resetarDadosLocais() {
  cache.produtores = []
  cache.propriedades = []
  cache.clientes = []
  cache.produtos = []
  cache.notas = []
  cache.pronto = false
}

export function dadosLocaisProntos() {
  return cache.pronto
}

export function lerProdutoresCache() {
  return cache.produtores
}

export function lerPropriedadesCache() {
  return cache.propriedades
}

export function lerClientesCache() {
  return cache.clientes
}

export function lerProdutosCache() {
  return cache.produtos
}

export function lerNotasCache() {
  return cache.pronto ? cache.notas : []
}

export function lerCadastroCache(key: string): unknown[] | null {
  if (!cache.pronto) return null
  if (key === 'cad_produtores') return cache.produtores
  if (key === 'cad_propriedades') return cache.propriedades
  if (key === 'cad_clientes') return cache.clientes
  if (key === 'cad_produtos') return cache.produtos
  return null
}

export async function hidratarDadosLocais(): Promise<void> {
  if (typeof window === 'undefined') return
  const [produtores, propriedades, clientes, produtos, notas] = await Promise.all([
    getJson<ProdutorCadastro[]>(ROTAS.produtores),
    getJson<PropriedadeCadastro[]>(ROTAS.propriedades),
    getJson<ClienteCadastro[]>(ROTAS.clientes),
    getJson<Produto[]>(ROTAS.produtos),
    getJson<NotaFiscalEmitida[]>(ROTAS.notas),
  ])

  const vazio =
    produtores.length === 0 &&
    propriedades.length === 0 &&
    clientes.length === 0 &&
    produtos.length === 0 &&
    notas.length === 0

  // Migração LS→API só na conta principal. Contas isoladas NUNCA herdam cache local de outro produtor.
  const contaId = lerSessao()?.contaId || 'default'
  if (vazio && contaId === 'default') {
    const migrados = {
      produtores: lerLs('cad_produtores') as ProdutorCadastro[],
      propriedades: lerLs('cad_propriedades') as PropriedadeCadastro[],
      clientes: lerLs('cad_clientes') as ClienteCadastro[],
      produtos: lerLs('cad_produtos') as Produto[],
      notas: lerLs('notas_fiscais') as NotaFiscalEmitida[],
    }
    const temAlgo =
      migrados.produtores.length ||
      migrados.propriedades.length ||
      migrados.clientes.length ||
      migrados.produtos.length ||
      migrados.notas.length
    if (temAlgo) {
      await Promise.all([
        putJson(ROTAS.produtores, migrados.produtores),
        putJson(ROTAS.propriedades, migrados.propriedades),
        putJson(ROTAS.clientes, migrados.clientes),
        putJson(ROTAS.produtos, migrados.produtos),
        putJson(ROTAS.notas, migrados.notas),
      ])
      cache.produtores = migrados.produtores
      cache.propriedades = migrados.propriedades
      cache.clientes = migrados.clientes
      cache.produtos = migrados.produtos
      cache.notas = migrados.notas
      cache.pronto = true
      await alinharTotaisFiscaisCache()
      avisarNotasAtualizadas()
      return
    }
  }

  cache.produtores = produtores
  cache.propriedades = propriedades
  cache.clientes = clientes
  cache.produtos = produtos
  cache.notas = notas
  cache.pronto = true
  await alinharTotaisFiscaisCache()
  avisarNotasAtualizadas()
}

async function alinharTotaisFiscaisCache() {
  const { corrigirTotaisFiscaisNota, totaisFiscaisDiferem } = await import('@/lib/nfe/totais-fiscais')
  let mudou = false
  const corrigidas = cache.notas.map((nota) => {
    const proxima = corrigirTotaisFiscaisNota(nota)
    if (totaisFiscaisDiferem(nota, proxima)) mudou = true
    return proxima
  })
  if (!mudou) return
  cache.notas = corrigidas
  await putJson(ROTAS.notas, corrigidas)
}

/** Atualiza só a memória local (ex.: após GET). Não dispara PUT. */
export function alinharCadastroCache(key: string, items: unknown[]) {
  if (key === 'cad_produtores') {
    cache.produtores = items as ProdutorCadastro[]
    cache.pronto = true
    return
  }
  if (key === 'cad_propriedades') {
    cache.propriedades = items as PropriedadeCadastro[]
    cache.pronto = true
    return
  }
  if (key === 'cad_clientes') {
    cache.clientes = items as ClienteCadastro[]
    cache.pronto = true
    return
  }
  if (key === 'cad_produtos') {
    cache.produtos = items as Produto[]
    cache.pronto = true
  }
}

export function gravarCadastroCache(key: string, items: unknown[]) {
  if (key === 'cad_produtores') {
    cache.produtores = items as ProdutorCadastro[]
    void putJson(ROTAS.produtores, cache.produtores)
    return
  }
  if (key === 'cad_propriedades') {
    cache.propriedades = items as PropriedadeCadastro[]
    void putJson(ROTAS.propriedades, cache.propriedades)
    return
  }
  if (key === 'cad_clientes') {
    cache.clientes = items as ClienteCadastro[]
    void putJson(ROTAS.clientes, cache.clientes)
    return
  }
  if (key === 'cad_produtos') {
    cache.produtos = items as Produto[]
    void putJson(ROTAS.produtos, cache.produtos)
  }
}

export function gravarNotaCache(nota: NotaFiscalEmitida) {
  const indice = cache.notas.findIndex((item) => item.id === nota.id)
  if (indice >= 0) cache.notas[indice] = nota
  else cache.notas.unshift(nota)
  avisarNotasAtualizadas()
  void (async () => {
    const res = await fetch(ROTAS.notas, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(nota),
    })
    if (!res.ok) {
      const detalhe = await res.text().catch(() => '')
      console.error('Falha ao persistir nota na API', res.status, detalhe)
    }
  })()
}

export function substituirNotasCache(notas: NotaFiscalEmitida[]) {
  cache.notas = notas
  void putJson(ROTAS.notas, notas)
}

/** Remove uma nota emitida do cache e do SQLite (DELETE cirúrgico). */
export async function excluirNotaCache(id: string) {
  cache.notas = cache.notas.filter((item) => item.id !== id)
  const res = await fetch(`${ROTAS.notas}/${encodeURIComponent(id)}`, { method: 'DELETE' })
  if (!res.ok) {
    const dado = (await res.json().catch(() => null)) as { erro?: string } | null
    throw new Error(dado?.erro || 'Não foi possível excluir a nota.')
  }
}

export async function recarregarDadosLocais() {
  cache.pronto = false
  await hidratarDadosLocais()
}

export type ColecaoApi = Colecao
