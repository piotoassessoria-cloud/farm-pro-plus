'use client'

import { buscarSessao, type ContaOpcaoDto, type UsuarioPublico } from '@/lib/auth-client'
import { fetchJson } from '@/lib/api-cliente'

export type ContextoContaAtiva = {
  usuario: UsuarioPublico
  ehAdmin: boolean
  contaId: string
  contaHomeId: string
  nomeFazenda: string
  contas: ContaOpcaoDto[]
}

type MePayload = {
  ok?: boolean
  usuario?: UsuarioPublico | null
  contas?: ContaOpcaoDto[]
  erro?: string
}

export async function carregarContextoContaAtiva(): Promise<ContextoContaAtiva | null> {
  try {
    const res = await fetchJson<MePayload>('/api/auth/me', { cache: 'no-store' }, 'Falha ao ler sessão.')
    const usuario = (res.ok ? res.data.usuario : null) || (await buscarSessao())
    if (!usuario) return null
    const contas = res.ok && Array.isArray(res.data.contas) ? res.data.contas : []
    const ativa = contas.find((c) => c.id === usuario.contaId)
    return {
      usuario,
      ehAdmin: usuario.funcao === 'ADMIN',
      contaId: usuario.contaId,
      contaHomeId: usuario.contaHomeId || usuario.contaId,
      nomeFazenda: ativa?.nome || (usuario.contaId === 'default' ? 'Conta principal' : usuario.contaId),
      contas,
    }
  } catch {
    return null
  }
}

/** Confirma ação mostrando a fazenda ativa — evita lançamento na conta errada. */
export async function confirmarAcaoNaContaAtiva(acao: string): Promise<boolean> {
  const ctx = await carregarContextoContaAtiva()
  const nome = ctx?.nomeFazenda || 'fazenda ativa'
  return window.confirm(`${acao}\n\nOperando: ${nome}\n\nConfirma continuar nesta fazenda?`)
}
