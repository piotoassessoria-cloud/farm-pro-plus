'use client'

import { useCallback, useEffect, useState } from 'react'
import { ChevronDown, Warehouse } from 'lucide-react'
import { type ContaOpcaoDto, type UsuarioPublico } from '@/lib/auth-client'
import { definirSessaoLocal, hidratarArmazenamento } from '@/lib/sessao'
import { hidratarDadosLocais, resetarDadosLocais } from '@/lib/dados-locais'
import { mensagemDePayload, mensagemErroResposta } from '@/lib/api-cliente'

export function ContaAtivaSeletor() {
  const [usuario, setUsuario] = useState<UsuarioPublico | null>(null)
  const [contas, setContas] = useState<ContaOpcaoDto[]>([])
  const [aberto, setAberto] = useState(false)
  const [trocando, setTrocando] = useState(false)

  const carregar = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/me', { cache: 'no-store' })
      const json = (await res.json()) as {
        usuario?: UsuarioPublico | null
        contas?: ContaOpcaoDto[]
      }
      if (!json.usuario || json.usuario.funcao !== 'ADMIN') {
        setUsuario(null)
        setContas([])
        return
      }
      setUsuario(json.usuario)
      setContas(Array.isArray(json.contas) ? json.contas : [])
    } catch {
      setUsuario(null)
      setContas([])
    }
  }, [])

  useEffect(() => {
    void carregar()
  }, [carregar])

  if (!usuario || usuario.funcao !== 'ADMIN' || contas.length === 0) return null

  const ativa = contas.find((c) => c.id === usuario.contaId)
  const rotulo = ativa?.nome || 'Conta principal'

  async function trocar(contaId: string) {
    if (trocando || contaId === usuario?.contaId) {
      setAberto(false)
      return
    }
    setTrocando(true)
    setAberto(false)
    try {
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
      if (!res.ok || json.ok === false || !json.usuario) {
        throw new Error(
          mensagemDePayload(json) || (await mensagemErroResposta(res, 'Não foi possível trocar a fazenda.')),
        )
      }
      definirSessaoLocal(json.usuario)
      setUsuario(json.usuario)
      resetarDadosLocais()
      await hidratarArmazenamento()
      await hidratarDadosLocais()
      window.dispatchEvent(new Event('farmpro:notas-atualizadas'))
      window.dispatchEvent(new Event('farmpro:conta-ativa'))
      // Recarrega telas que montaram com a conta anterior.
      window.location.reload()
    } catch {
      await carregar()
    } finally {
      setTrocando(false)
    }
  }

  return (
    <div className="relative flex h-full items-center border-l border-[#e3e6e4]">
      <button
        type="button"
        disabled={trocando}
        onClick={() => setAberto((v) => !v)}
        className="flex h-full max-w-[220px] items-center gap-2 px-3 text-left text-sm font-bold text-[#3c4240] transition-colors hover:bg-[#f5f7f6] disabled:opacity-60 sm:px-4"
        title="Conta / fazenda ativa"
        aria-expanded={aberto}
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
      {aberto ? (
        <>
          <button
            type="button"
            className="fixed inset-0 z-40 cursor-default"
            aria-label="Fechar seletor"
            onClick={() => setAberto(false)}
          />
          <div className="absolute top-full right-0 z-50 mt-0 max-h-80 w-72 overflow-auto rounded-b-lg border border-[#e3e6e4] bg-white py-1 shadow-lg">
            {contas.map((conta) => {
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
            })}
          </div>
        </>
      ) : null}
    </div>
  )
}
