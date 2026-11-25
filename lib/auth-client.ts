export type UsuarioPublico = {
  id: string
  nome: string
  email: string
  funcao: string
  /** Conta ativa no contexto da sessão (filtros / APIs). */
  contaId: string
  /** Conta permanente do utilizador (só difere para ADMIN com fazenda selecionada). */
  contaHomeId?: string
}

export type ContaOpcaoDto = {
  id: string
  nome: string
}

export type Sessao = UsuarioPublico

export type FuncaoUsuario = 'ADMIN' | 'PRODUTOR' | 'OPERADOR' | 'CONTADOR'

export const FUNCOES_USUARIO: { value: FuncaoUsuario; label: string }[] = [
  { value: 'ADMIN', label: 'Administrador' },
  { value: 'PRODUTOR', label: 'Produtor' },
  { value: 'OPERADOR', label: 'Operador' },
  { value: 'CONTADOR', label: 'Contador' },
]

export type UsuarioGestaoDto = {
  id: string
  nome: string
  email: string
  funcao: string
  ativo: boolean
  contaId?: string
  contaNome?: string
  ambienteIsolado?: boolean
  ultimoAcesso: string | null
  createdAt: string
}

export function rotuloFuncao(funcao: string) {
  switch (funcao) {
    case 'ADMIN':
      return 'Administrador'
    case 'PRODUTOR':
      return 'Produtor'
    case 'CONTADOR':
      return 'Contador'
    case 'OPERADOR':
      return 'Operador'
    default:
      return funcao
  }
}

export function corBadgeFuncao(funcao: string) {
  switch (funcao) {
    case 'ADMIN':
      return 'bg-violet-100 text-violet-900'
    case 'PRODUTOR':
      return 'bg-emerald-100 text-emerald-900'
    case 'OPERADOR':
      return 'bg-sky-100 text-sky-900'
    case 'CONTADOR':
      return 'bg-amber-100 text-amber-950'
    default:
      return 'bg-muted text-foreground'
  }
}

export function ehFuncaoValida(valor: string): valor is FuncaoUsuario {
  return FUNCOES_USUARIO.some((f) => f.value === valor)
}

export async function buscarSessao(): Promise<UsuarioPublico | null> {
  try {
    const res = await fetch('/api/auth/me', { cache: 'no-store' })
    if (!res.ok) return null
    const dado = (await res.json()) as { usuario?: UsuarioPublico | null }
    return dado.usuario ?? null
  } catch {
    return null
  }
}

export async function logoutApi(): Promise<boolean> {
  try {
    const res = await fetch('/api/auth/logout', { method: 'POST' })
    return res.ok
  } catch {
    return false
  }
}

export async function confirmarESair(): Promise<boolean> {
  if (typeof window === 'undefined') return false
  const ok = window.confirm('Sair não apaga notas nem cadastros. Deseja continuar?')
  if (!ok) return false
  await logoutApi()
  return true
}
