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
    window.addEventListener('farmpro:conta-ativa', onConta)
    window.addEventListener('farmpro:notas-atualizadas', onConta)
    return () => {
      window.removeEventListener('farmpro:conta-ativa', onConta)
      window.removeEventListener('farmpro:notas-atualizadas', onConta)
    }
  }, [carregar])

  if (!ctx) return null

  return (
    <div className="flex w-full min-w-0 items-center gap-2 border-b border-amber-200 bg-amber-50 px-3 py-2 text-sm sm:px-5">
      <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden font-semibold text-amber-950">
        <Warehouse className="size-4 shrink-0 text-amber-800" aria-hidden />
        <p className="min-w-0 truncate" title={`Operando: ${ctx.nomeFazenda}`}>
          Operando: <span className="font-bold">{ctx.nomeFazenda}</span>
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          className="rounded-lg border border-amber-300 bg-white px-3 py-1 text-xs font-bold text-amber-900 hover:bg-amber-100"
          onClick={() => {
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
          className="inline-flex items-center gap-1 rounded-lg bg-[#0F2537] px-3 py-1 text-xs font-bold text-white hover:bg-[#16334B]"
        >
          <LayoutGrid className="size-3.5 shrink-0" aria-hidden />
          Portfólio
        </Link>
      </div>
    </div>
  )
}
