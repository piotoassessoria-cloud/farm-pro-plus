'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { LayoutGrid, Warehouse } from 'lucide-react'
import { carregarContextoContaAtiva, type ContextoContaAtiva } from '@/lib/conta-ativa-cliente'

/** Faixa ADMIN: “Operando: [fazenda]” + atalhos Trocar / Portfólio. */
export function OperandoComoBarra() {
  const [ctx, setCtx] = useState<ContextoContaAtiva | null>(null)

  const carregar = useCallback(async () => {
    const atual = await carregarContextoContaAtiva()
    setCtx(atual?.ehAdmin ? atual : null)
  }, [])

  useEffect(() => {
    void carregar()
    function onConta() {
      void carregar()
    }
    window.addEventListener('agronota:conta-ativa', onConta)
    window.addEventListener('agronota:notas-atualizadas', onConta)
    return () => {
      window.removeEventListener('agronota:conta-ativa', onConta)
      window.removeEventListener('agronota:notas-atualizadas', onConta)
    }
  }, [carregar])

  if (!ctx) return null

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#c8e6d3] bg-[#e8f7ee] px-3 py-2 text-sm sm:px-5">
      <div className="flex min-w-0 items-center gap-2 font-semibold text-[#1a5c32]">
        <Warehouse className="size-4 shrink-0" aria-hidden />
        <span className="truncate">
          Operando: <span className="font-bold">{ctx.nomeFazenda}</span>
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="rounded-full border border-[#1fa34a]/40 bg-white px-3 py-1 text-xs font-bold text-[#1a8f40] hover:bg-[#f4fbf7]"
          onClick={() => {
            // Abre o seletor do cabeçalho clicando no botão da fazenda ativa.
            const btn = document.querySelector<HTMLButtonElement>(
              'header button[title="Conta / fazenda ativa"]',
            )
            btn?.click()
          }}
        >
          Trocar
        </button>
        <Link
          href="/admin/portfolio"
          className="inline-flex items-center gap-1 rounded-full bg-[#1fa34a] px-3 py-1 text-xs font-bold text-white hover:bg-[#188a3e]"
        >
          <LayoutGrid className="size-3.5" aria-hidden />
          Portfólio
        </Link>
      </div>
    </div>
  )
}
