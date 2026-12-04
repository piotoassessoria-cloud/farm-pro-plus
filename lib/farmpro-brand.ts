/** Constantes e helpers de marca Farm Pro + (com migração segura de chaves/eventos legados). */

export const EVENTO_NOTAS_ATUALIZADAS = 'farmpro:notas-atualizadas'
export const EVENTO_CONTA_ATIVA = 'farmpro:conta-ativa'
/** Abre o dropdown de troca de fazenda (ADMIN) a partir da faixa “Operando:”. */
export const EVENTO_ABRIR_SELETOR_CONTA = 'farmpro:abrir-seletor-conta'

/** Legado — ainda escutado para não perder eventos de abas antigas em memória. */
export const EVENTO_NOTAS_ATUALIZADAS_LEGADO = 'agronota:notas-atualizadas'
export const EVENTO_CONTA_ATIVA_LEGADO = 'agronota:conta-ativa'

export const AVISO_POS_TRANSMISSAO_KEY = 'farmpro:aviso-pos-transmissao'
export const AVISO_POS_TRANSMISSAO_KEY_LEGADO = 'agronota:aviso-pos-transmissao'

export const ULTIMO_EMAIL_KEY = 'farmpro_ultimo_email'
export const ULTIMO_EMAIL_KEY_LEGADO = 'agronota_ultimo_email'

export const CATEGORIAS_DESPESA_EXTRA_KEY = 'farmpro_categorias_despesa_extra'
export const CATEGORIAS_DESPESA_EXTRA_KEY_LEGADO = 'agronota_categorias_despesa_extra'

export function dispararNotasAtualizadas() {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event(EVENTO_NOTAS_ATUALIZADAS))
}

export function dispararContaAtiva() {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event(EVENTO_CONTA_ATIVA))
}

export function ouvirNotasAtualizadas(handler: () => void) {
  if (typeof window === 'undefined') return () => {}
  window.addEventListener(EVENTO_NOTAS_ATUALIZADAS, handler)
  window.addEventListener(EVENTO_NOTAS_ATUALIZADAS_LEGADO, handler)
  return () => {
    window.removeEventListener(EVENTO_NOTAS_ATUALIZADAS, handler)
    window.removeEventListener(EVENTO_NOTAS_ATUALIZADAS_LEGADO, handler)
  }
}

export function ouvirContaAtiva(handler: () => void) {
  if (typeof window === 'undefined') return () => {}
  window.addEventListener(EVENTO_CONTA_ATIVA, handler)
  window.addEventListener(EVENTO_CONTA_ATIVA_LEGADO, handler)
  return () => {
    window.removeEventListener(EVENTO_CONTA_ATIVA, handler)
    window.removeEventListener(EVENTO_CONTA_ATIVA_LEGADO, handler)
  }
}

/** Lê localStorage na chave nova; se só existir a legada, migra. */
export function lerStorageComMigracao(nova: string, legada: string): string | null {
  if (typeof window === 'undefined') return null
  try {
    const atual = localStorage.getItem(nova)
    if (atual != null) return atual
    const old = localStorage.getItem(legada)
    if (old == null) return null
    localStorage.setItem(nova, old)
    try {
      localStorage.removeItem(legada)
    } catch {
      /* ignore */
    }
    return old
  } catch {
    return null
  }
}

export function gravarStorage(nova: string, valor: string, legada?: string) {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(nova, valor)
    if (legada) localStorage.removeItem(legada)
  } catch {
    /* ignore */
  }
}

export function lerSessionComMigracao(nova: string, legada: string): string | null {
  if (typeof window === 'undefined') return null
  try {
    const atual = sessionStorage.getItem(nova)
    if (atual != null) return atual
    const old = sessionStorage.getItem(legada)
    if (old == null) return null
    sessionStorage.setItem(nova, old)
    try {
      sessionStorage.removeItem(legada)
    } catch {
      /* ignore */
    }
    return old
  } catch {
    return null
  }
}
