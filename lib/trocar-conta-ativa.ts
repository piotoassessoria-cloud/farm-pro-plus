'use client'

import type { UsuarioPublico } from '@/lib/auth-client'
import { fetchJson } from '@/lib/api-cliente'
import { hidratarDadosLocais, resetarDadosLocais } from '@/lib/dados-locais'
import { EVENTO_CONTA_ATIVA, EVENTO_NOTAS_ATUALIZADAS } from '@/lib/farmpro-brand'
import { definirSessaoLocal, hidratarArmazenamento } from '@/lib/sessao'

type TrocaPayload = {
  ok?: boolean
  usuario?: UsuarioPublico
  erro?: string
}

/**
 * Define a fazenda ativa na sessão (ADMIN) e navega para `destino`.
 * Usa full navigation para garantir que telas montadas na conta anterior limpem o estado.
 */
export async function entrarNaContaEIr(contaId: string, destino: string): Promise<void> {
  const res = await fetchJson<TrocaPayload>(
    '/api/auth/conta-ativa',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contaId }),
    },
    'Não foi possível trocar a fazenda.',
  )
  if (!res.ok || !res.data.usuario) {
    throw new Error(res.ok ? 'Resposta incompleta ao trocar a fazenda.' : res.erro)
  }

  definirSessaoLocal(res.data.usuario)
  resetarDadosLocais()
  await hidratarArmazenamento()
  await hidratarDadosLocais()
  window.dispatchEvent(new Event(EVENTO_NOTAS_ATUALIZADAS))
  window.dispatchEvent(new Event(EVENTO_CONTA_ATIVA))

  const alvo = destino.startsWith('/') ? destino : `/${destino}`
  window.location.assign(alvo)
}
