import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** Grid padrão de formulários de lançamento (2 colunas no desktop). */
export function LancamentoFormGrid({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return <div className={cn('grid grid-cols-1 gap-4 md:grid-cols-2', className)}>{children}</div>
}

/** Cabeçalho thead padronizado para tabelas de lançamentos (raw table). */
export const TH_LANCAMENTO =
  'bg-slate-50 px-4 py-3 text-left text-xs font-semibold tracking-wider text-slate-500 uppercase'

export const TD_LANCAMENTO = 'px-4 py-3.5 text-sm text-slate-700'
export const TD_LANCAMENTO_NUM = 'px-4 py-3.5 text-right text-sm tabular-nums text-slate-700'
export const TD_LANCAMENTO_ACOES = 'w-[7.5rem] px-3 py-3.5 text-right'
