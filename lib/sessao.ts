import { CHAVES_PESADAS, idbGravar, idbLer } from '@/lib/armazenamento-idb'
import type { Sessao } from '@/lib/auth-client'

export type { Sessao }

/** Prefixo partilhado só para migração; dados vivos ficam por utilizador logado. */
const PREFIXO_APP = 'farmpro:app:'
const PREFIXO_APP_LEGADO = 'agronota:app:'
const cacheItens = new Map<string, string | null>()
let hidratacao: Promise<void> | null = null
let sessaoAtual: Sessao | null = null

export function definirSessaoLocal(sessao: Sessao | null) {
  const mudou = sessaoAtual?.id !== sessao?.id
  sessaoAtual = sessao
  if (mudou) reiniciarArmazenamento()
}

export function lerSessao(): Sessao | null {
  return sessaoAtual
}

/** @deprecated use confirmarESair de auth-client (async + API). */
export function sair() {
  sessaoAtual = null
  reiniciarArmazenamento()
}

export function chaveUsuario(key: string) {
  const id = sessaoAtual?.id ?? 'sem-sessao'
  return `farmpro:${id}:${key}`
}

function chaveUsuarioLegada(key: string) {
  const id = sessaoAtual?.id ?? 'sem-sessao'
  return `agronota:${id}:${key}`
}

/**
 * Prefixo `farmpro:app:` / prefixo legado pré-rebrand — só a conta principal pode ler (migração one-shot).
 * Contas isoladas NÃO herdam esse cache (evita vazamento entre produtores).
 */
function lerLegado(key: string): string | null {
  if (typeof window === 'undefined') return null
  if (sessaoAtual?.contaId && sessaoAtual.contaId !== 'default') return null
  try {
    return (
      localStorage.getItem(`${PREFIXO_APP}${key}`) ||
      localStorage.getItem(`${PREFIXO_APP_LEGADO}${key}`)
    )
  } catch {
    return null
  }
}

export function lerItem(key: string): string | null {
  if (typeof window === 'undefined') return null
  const completa = chaveUsuario(key)
  if (cacheItens.has(completa)) return cacheItens.get(completa) ?? null
  try {
    const direto = localStorage.getItem(completa)
    if (direto != null) {
      cacheItens.set(completa, direto)
      return direto
    }
    const legadaUser = localStorage.getItem(chaveUsuarioLegada(key))
    if (legadaUser != null) {
      cacheItens.set(completa, legadaUser)
      try {
        localStorage.setItem(completa, legadaUser)
        localStorage.removeItem(chaveUsuarioLegada(key))
      } catch {
        // ignore
      }
      return legadaUser
    }
    const legado = lerLegado(key)
    if (legado != null) {
      cacheItens.set(completa, legado)
      try {
        localStorage.setItem(completa, legado)
      } catch {
        // ignore
      }
      return legado
    }
    return null
  } catch {
    return null
  }
}

/** Apaga cache local do utilizador atual (usar ao resetar ambiente isolado). */
export function limparCacheLocalDoUsuario() {
  if (typeof window === 'undefined') return
  const id = sessaoAtual?.id
  if (!id) return
  const prefixos = [`farmpro:${id}:`, `agronota:${id}:`]
  const remover: string[] = []
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (k && prefixos.some((p) => k.startsWith(p))) remover.push(k)
    }
    for (const k of remover) localStorage.removeItem(k)
  } catch {
    // ignore
  }
  for (const k of [...cacheItens.keys()]) {
    if (prefixos.some((p) => k.startsWith(p))) cacheItens.delete(k)
  }
  hidratacao = null
}

export function gravarItem(key: string, valor: string) {
  if (typeof window === 'undefined') return
  const completa = chaveUsuario(key)
  cacheItens.set(completa, valor)
  const pesada = CHAVES_PESADAS.has(key)
  try {
    localStorage.setItem(completa, valor)
    try {
      localStorage.removeItem(chaveUsuarioLegada(key))
    } catch {
      // ignore
    }
  } catch {
    if (pesada) {
      try {
        localStorage.removeItem(completa)
      } catch {
        // quota
      }
    }
  }
  if (pesada) {
    void idbGravar(completa, valor).then(() => {
      if (valor.length > 80_000) {
        try {
          localStorage.removeItem(completa)
        } catch {
          // ignore
        }
      }
    })
  }
}

export function hidratarArmazenamento(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve()
  if (!hidratacao) {
    hidratacao = (async () => {
      for (const logica of CHAVES_PESADAS) {
        const completa = chaveUsuario(logica)
        const legada = chaveUsuarioLegada(logica)
        let doIdb = await idbLer(completa)
        if (doIdb == null) doIdb = await idbLer(legada)
        if (doIdb != null) {
          cacheItens.set(completa, doIdb)
          continue
        }
        let doLs: string | null = null
        try {
          doLs =
            localStorage.getItem(completa) ??
            localStorage.getItem(legada) ??
            lerLegado(logica)
        } catch {
          doLs = null
        }
        if (doLs != null) {
          cacheItens.set(completa, doLs)
          await idbGravar(completa, doLs)
          try {
            localStorage.setItem(completa, doLs)
            localStorage.removeItem(legada)
          } catch {
            // ignore
          }
        }
      }
    })()
  }
  return hidratacao
}

export function reiniciarArmazenamento() {
  cacheItens.clear()
  hidratacao = null
}

/** Mantido para código legado que sincronizava e-mails locais — no-op. */
export function sincronizarEmails() {
  // autenticação agora é no Prisma
}
