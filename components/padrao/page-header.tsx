import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { cn } from '@/lib/utils'

export function PageHeader({
  title,
  description,
  actions,
  primaryAction,
  className,
}: {
  title: string
  description?: string
  /** Ações secundárias (outline cinza/verde). */
  actions?: ReactNode
  /** Botão principal único (CTA). */
  primaryAction?: ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        'flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4',
        className,
      )}
    >
      <div className="min-w-0">
        <h1 className="text-2xl font-bold tracking-tight text-[#1d201f]">{title}</h1>
        {description ? <p className="mt-1 text-sm text-slate-500">{description}</p> : null}
      </div>
      {actions || primaryAction ? (
        <div className="flex w-full shrink-0 flex-wrap items-stretch gap-2 sm:w-auto sm:items-center sm:justify-end [&>*]:min-w-0 [&>*]:grow sm:[&>*]:grow-0">
          {actions}
          {primaryAction}
        </div>
      ) : null}
    </div>
  )
}

export function BtnOutline({
  children,
  className,
  tone = 'slate',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: 'slate' | 'emerald' | 'amber' }) {
  return (
    <button
      type="button"
      className={cn(
        'inline-flex h-10 items-center justify-center gap-2 rounded-lg border px-4 text-sm font-semibold transition-colors disabled:opacity-50',
        tone === 'emerald' || tone === 'amber'
          ? 'border-amber-300 bg-white text-amber-900 hover:bg-amber-50'
          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50',
        className,
      )}
      {...props}
    >
      {children}
    </button>
  )
}

export function BtnPrimary({
  children,
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={cn(
        'inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-amber-600 px-4 text-sm font-bold text-white hover:bg-amber-700 disabled:opacity-50',
        className,
      )}
      {...props}
    >
      {children}
    </button>
  )
}
