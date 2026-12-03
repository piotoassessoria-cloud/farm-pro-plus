'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronDown, Warehouse } from 'lucide-react'
import { type ContaOpcaoDto, type UsuarioPublico } from '@/lib/auth-client'
import { definirSessaoLocal, hidratarArmazenamento } from '@/lib/sessao'
import { hidratarDadosLocais, resetarDadosLocais } from '@/lib/dados-locais'
import { fetchJson } from '@/lib/api-cliente'
import {
  EVENTO_ABRIR_SELETOR_CONTA,
  EVENTO_CONTA_ATIVA,
  EVENTO_NOTAS_ATUALIZADAS,
} from '@/lib/farmpro-brand'

type MePayload = {
  ok?: boolean
  usuario?: UsuarioPublico | null
  contas?: ContaOpcaoDto[]
  erro?: string
}

type TrocaPayload = {
  ok?: boolean
  usuario?: UsuarioPublico
  erro?: string
}

export function ContaAtivaSeletor() {
  const router = useRouter()
  const [usuario, setUsuario] = useState<UsuarioPublico | null>(null)
  const [contas, setContas] = useState<ContaOpcaoDto[]>([])
  const [aberto, setAberto] = useState(false)
  const [trocando, setTrocando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  const carregar = useCallback(async () => {
    const res = await fetchJson<MePayload>('/api/auth/me', { cache: 'no-store' }, 'Falha ao ler sessão.')
    if (!res.ok) {
      setUsuario(null)
      setContas([])
      return
    }
    const atual = res.data.usuario || null
    if (!atual || atual.funcao !== 'ADMIN') {
      setUsuario(null)
      setContas([])
      return
    }
    setUsuario(atual)
    setContas(Array.isArray(res.data.contas) ? res.data.contas : [])
  }, [])

  useEffect(() => {
    void carregar()
  }, [carregar])

  useEffect(() => {
    function onAbrir() {
      setAberto(true)
      setErro(null)
    }
    window.addEventListener(EVENTO_ABRIR_SELETOR_CONTA, onAbrir)
    return () => window.removeEventListener(EVENTO_ABRIR_SELETOR_CONTA, onAbrir)
  }, [])

  if (!usuario || usuario.funcao !== 'ADMIN') return null

  const ativa = contas.find((c) => c.id === usuario.contaId)
  const rotulo =
    ativa?.nome ||
    (usuario.contaId === 'default' ? 'Conta principal' : usuario.contaId)

  async function trocar(contaId: string) {
    if (trocando || contaId === usuario?.contaId) {
      setAberto(false)
      return
    }
    setTrocando(true)
    setAberto(false)
    setErro(null)
    try {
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
      setUsuario(res.data.usuario)
      resetarDadosLocais()
      await hidratarArmazenamento()
      await hidratarDadosLocais()
      window.dispatchEvent(new Event(EVENTO_NOTAS_ATUALIZADAS))
      window.dispatchEvent(new Event(EVENTO_CONTA_ATIVA))
      router.refresh()
      // Recarrega telas que montaram com a conta anterior.
      window.location.reload()
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Não foi possível trocar a fazenda.'
      setErro(msg)
      await carregar()
    } finally {
      setTrocando(false)
    }
  }

  return (
    <div className="relative z-[60] flex h-full items-center border-l border-[#e3e6e4]">
      <button
        type="button"
        disabled={trocando}
        onClick={() => {
          setErro(null)
          setAberto((v) => !v)
        }}
        className="flex h-full max-w-[220px] items-center gap-2 px-3 text-left text-sm font-bold text-[#3c4240] transition-colors hover:bg-[#f5f7f6] disabled:opacity-60 sm:px-4"
        title="Conta / fazenda ativa"
        aria-expanded={aberto}
        data-farmpro-seletor-conta="1"
      >
        <Warehouse className="size-4 shrink-0 text-[#1fa34a]" aria-hidden />
        <span className="min-w-0 truncate">
          <span className="block text-[10px] font-semibold uppercase tracking-wide text-[#8b928f]">
            Fazenda ativa
          </span>
          <span className="block truncate">{trocando ? 'Trocando…' : rotulo}</span>
        </span>
        <ChevronDown className="size-4 shrink-0 opacity-60" aria-hidden />
      </button>
      {erro ? (
        <p className="absolute top-full right-0 z-[70] mt-1 max-w-72 rounded-md border border-red-200 bg-red-50 px-2 py-1 text-xs font-medium text-red-800 shadow">
          {erro}
        </p>
      ) : null}
      {aberto ? (
        <>
          <button
            type="button"
            className="fixed inset-0 z-[65] cursor-default"
            aria-label="Fechar seletor"
            onClick={() => setAberto(false)}
          />
          <div className="absolute top-full right-0 z-[70] mt-0 max-h-80 w-72 overflow-auto rounded-b-lg border border-[#e3e6e4] bg-white py-1 shadow-lg">
            {contas.length === 0 ? (
              <p className="px-3 py-2.5 text-sm text-[#8b928f]">Nenhuma fazenda cadastrada.</p>
            ) : (
              contas.map((conta) => {
                const selecionada = conta.id === usuario.contaId
                return (
                  <button
                    key={conta.id}
                    type="button"
                    onClick={() => void trocar(conta.id)}
                    className={`flex w-full items-center justify-between px-3 py-2.5 text-left text-sm hover:bg-[#f4f5f4] ${
                      selecionada ? 'bg-[#e8f7ee] font-bold text-[#1a8f40]' : 'font-medium text-[#2b2f2d]'
                    }`}
                  >
                    <span className="truncate">{conta.nome}</span>
                    {conta.id === (usuario.contaHomeId || 'default') ? (
                      <span className="ml-2 shrink-0 text-[10px] font-bold uppercase text-[#8b928f]">
                        casa
                      </span>
                    ) : null}
                  </button>
                )
              })
            )}
          </div>
        </>
      ) : null}
    </div>
  )
}
