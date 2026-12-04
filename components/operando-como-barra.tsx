'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { LayoutGrid, Warehouse } from 'lucide-react'
import { carregarContextoContaAtiva, type ContextoContaAtiva } from '@/lib/conta-ativa-cliente'
import {
  EVENTO_ABRIR_SELETOR_CONTA,
  EVENTO_CONTA_ATIVA,
  EVENTO_NOTAS_ATUALIZADAS,
} from '@/lib/farmpro-brand'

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
    window.addEventListener(EVENTO_CONTA_ATIVA, onConta)
    window.addEventListener(EVENTO_NOTAS_ATUALIZADAS, onConta)
    return () => {
      window.removeEventListener(EVENTO_CONTA_ATIVA, onConta)
      window.removeEventListener(EVENTO_NOTAS_ATUALIZADAS, onConta)
    }
  }, [carregar])

  if (!ctx) return null

  return (
    <div className="relative z-10 flex w-full min-w-0 items-center gap-2 border-b border-amber-200 bg-amber-50 px-3 py-2 text-sm sm:px-5">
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
            window.dispatchEvent(new Event(EVENTO_ABRIR_SELETOR_CONTA))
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
