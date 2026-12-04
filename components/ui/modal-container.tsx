'use client'

import type { ReactNode } from 'react'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'

export function ModalContainer({
  title,
  onClose,
  children,
  footer,
  size = 'md',
  className,
}: {
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  size?: 'sm' | 'md' | 'lg' | 'xl'
  className?: string
}) {
  const widths = {
    sm: 'sm:max-w-md',
    md: 'sm:max-w-xl',
    lg: 'sm:max-w-2xl',
    xl: 'sm:max-w-4xl',
  }
  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center overflow-x-hidden overflow-y-auto bg-slate-900/45 sm:items-center sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cn(
          'flex w-full max-w-full flex-col overflow-hidden bg-white shadow-2xl',
          // Mobile app: tela cheia (padrão emissão)
          'my-0 h-full max-h-full rounded-none border-0',
          // Desktop: card centralizado
          'sm:my-auto sm:h-auto sm:max-h-[min(92dvh,920px)] sm:rounded-xl sm:border sm:border-slate-200 sm:pt-0 sm:pb-0',
          widths[size],
          className,
        )}
      >
        {/* Mobile: header verde estilo app */}
        <header
          className="flex shrink-0 items-center gap-2 bg-primary px-3 text-white sm:hidden"
          style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))', paddingBottom: '0.75rem' }}
        >
          <span className="w-9" aria-hidden />
          <h2 className="min-w-0 flex-1 truncate text-center text-sm font-bold">{title}</h2>
          <button type="button" aria-label="Fechar" onClick={onClose} className="rounded-md p-2 hover:bg-white/10">
            <X className="size-5" />
          </button>
        </header>

        {/* Desktop: header clássico */}
        <div className="hidden shrink-0 items-start justify-between gap-4 border-b border-slate-200 px-6 py-4 sm:flex">
          <h2 className="min-w-0 text-lg font-bold text-slate-800">{title}</h2>
          <button
            type="button"
            aria-label="Fechar"
            onClick={onClose}
            className="shrink-0 rounded-md p-1 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="size-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain bg-[#f4f6f5] px-4 py-4 sm:max-h-[min(70vh,640px)] sm:bg-white sm:px-6 sm:py-4">
          <div className="space-y-4">{children}</div>
        </div>

        {footer ? (
          <div
            className="sticky bottom-0 z-[1] flex shrink-0 flex-col-reverse flex-wrap gap-2 border-t border-[#e3e6e4] bg-white px-4 py-3 shadow-[0_-4px_16px_rgba(0,0,0,0.06)] [&>*]:w-full sm:flex-row sm:justify-end sm:gap-2 sm:border-slate-200 sm:px-6 sm:py-3 sm:shadow-none sm:[&>*]:w-auto"
            style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
          >
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  )
}
