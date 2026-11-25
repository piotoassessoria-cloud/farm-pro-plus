'use client'

import type { UsuarioPublico } from '@/lib/auth-client'
import { hidratarDadosLocais, resetarDadosLocais } from '@/lib/dados-locais'
import { definirSessaoLocal, hidratarArmazenamento } from '@/lib/sessao'

/**
 * Define a fazenda ativa na sessão (ADMIN) e navega para `destino`.
 * Usa full navigation para garantir que telas montadas na conta anterior limpem o estado.
 */
export async function entrarNaContaEIr(contaId: string, destino: string): Promise<void> {
  const res = await fetch('/api/auth/conta-ativa', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ contaId }),
  })
  const json = (await res.json()) as {
    ok?: boolean
    usuario?: UsuarioPublico
    erro?: string
  }
  if (!res.ok || !json.ok || !json.usuario) {
    throw new Error(json.erro || 'Não foi possível trocar a fazenda.')
  }

  definirSessaoLocal(json.usuario)
  resetarDadosLocais()
  await hidratarArmazenamento()
  await hidratarDadosLocais()
  window.dispatchEvent(new Event('agronota:notas-atualizadas'))
  window.dispatchEvent(new Event('agronota:conta-ativa'))

  const alvo = destino.startsWith('/') ? destino : `/${destino}`
  window.location.assign(alvo)
}
