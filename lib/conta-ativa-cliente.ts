'use client'

import { buscarSessao, type ContaOpcaoDto, type UsuarioPublico } from '@/lib/auth-client'

export type ContextoContaAtiva = {
  usuario: UsuarioPublico
  ehAdmin: boolean
  contaId: string
  contaHomeId: string
  nomeFazenda: string
  contas: ContaOpcaoDto[]
}

export async function carregarContextoContaAtiva(): Promise<ContextoContaAtiva | null> {
  try {
    const res = await fetch('/api/auth/me', { cache: 'no-store' })
    const json = (await res.json()) as {
      usuario?: UsuarioPublico | null
      contas?: ContaOpcaoDto[]
    }
    const usuario = json.usuario || (await buscarSessao())
    if (!usuario) return null
    const contas = Array.isArray(json.contas) ? json.contas : []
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
