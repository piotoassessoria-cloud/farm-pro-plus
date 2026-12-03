'use client'

import type { ReactNode } from 'react'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'

export function BottomSheet({
  open,
  onClose,
  title,
  children,
  className,
  tone = 'default',
}: {
  open: boolean
  onClose: () => void
  title?: string
  children: ReactNode
  className?: string
  /** default = handle + título escuro; primary = barra de destaque (âmbar / petróleo) */
  tone?: 'default' | 'primary'
}) {
  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 sm:hidden">
      <button type="button" aria-label="Fechar" className="absolute inset-0 bg-black/45" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title || 'Seleção'}
        className={cn(
          'absolute inset-x-0 bottom-0 flex max-h-[92dvh] flex-col overflow-hidden bg-white shadow-2xl',
          tone === 'default' ? 'rounded-t-2xl' : 'rounded-t-xl',
          'pb-[max(1rem,env(safe-area-inset-bottom))]',
          className,
        )}
      >
        {tone === 'primary' ? (
          <header className="flex shrink-0 items-center justify-between gap-2 bg-primary px-4 py-3 text-white">
            <h2 className="min-w-0 flex-1 truncate text-base font-bold">{title}</h2>
            <button type="button" aria-label="Fechar" onClick={onClose} className="rounded-md p-1.5 hover:bg-white/10">
              <X className="size-5" />
            </button>
          </header>
        ) : (
          <div className="flex shrink-0 flex-col items-center px-4 pt-3">
            <span className="mb-3 h-1.5 w-10 rounded-full bg-[#d7dbd9]" aria-hidden />
            {title ? <h2 className="mb-3 w-full text-center text-base font-bold text-[#1d201f]">{title}</h2> : null}
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-4 pb-4">{children}</div>
      </div>
    </div>
  )
}
