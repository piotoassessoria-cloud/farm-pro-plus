'use client'

import type { ReactNode } from 'react'
import { ArrowLeft, X } from 'lucide-react'
import { cn } from '@/lib/utils'

export function MobileAppHeader({
  title,
  onBack,
  onClose,
  className,
}: {
  title: string
  onBack?: () => void
  onClose?: () => void
  className?: string
}) {
  return (
    <header
      className={cn('flex shrink-0 items-center gap-2 bg-primary px-3 text-white sm:hidden', className)}
      style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))', paddingBottom: '0.75rem' }}
    >
      {onBack ? (
        <button type="button" aria-label="Voltar" onClick={onBack} className="rounded-md p-2 hover:bg-white/10">
          <ArrowLeft className="size-5" />
        </button>
      ) : (
        <span className="w-9" aria-hidden />
      )}
      <h1 className="min-w-0 flex-1 truncate text-center text-sm font-bold">{title}</h1>
      {onClose ? (
        <button type="button" aria-label="Fechar" onClick={onClose} className="rounded-md p-2 hover:bg-white/10">
          <X className="size-5" />
        </button>
      ) : (
        <span className="w-9" aria-hidden />
      )}
    </header>
  )
}

export function MobileStickyFooter({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'shrink-0 border-t border-[#e3e6e4] bg-white px-4 pt-3 shadow-[0_-4px_16px_rgba(0,0,0,0.06)] sm:border-0 sm:bg-transparent sm:px-0 sm:pt-0 sm:shadow-none',
        className,
      )}
      style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
    >
      {children}
    </div>
  )
}

export function MobileScreen({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <div className={cn('flex min-h-0 flex-1 flex-col bg-[#f4f6f5] sm:bg-transparent', className)}>
      {children}
    </div>
  )
}

export function MobileSectionCard({
  title,
  children,
  className,
}: {
  title?: string
  children: ReactNode
  className?: string
}) {
  return (
    <section className={cn('rounded-2xl border border-[#e3e6e4] bg-white p-4 shadow-sm', className)}>
      {title ? <h3 className="mb-3 text-sm font-bold text-[#1d201f]">{title}</h3> : null}
      {children}
    </section>
  )
}
