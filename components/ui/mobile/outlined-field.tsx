'use client'

import { ChevronDown, Pencil } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export function OutlinedField({
  label,
  value,
  placeholder,
  subtext,
  onClick,
  onEdit,
  active,
  className,
}: {
  label: string
  value?: ReactNode
  placeholder?: string
  subtext?: ReactNode
  onClick?: () => void
  onEdit?: () => void
  active?: boolean
  className?: string
}) {
  const vazio = value == null || value === ''
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'relative w-full rounded-xl border bg-white px-3 py-3 text-left shadow-sm transition-colors',
        active ? 'border-primary ring-2 ring-primary/15' : 'border-[#d9dddb]',
        className,
      )}
    >
      <span className="absolute -top-2 left-3 bg-white px-1 text-xs font-semibold text-[#5b625f]">{label}</span>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className={cn('text-sm font-semibold', vazio ? 'text-primary' : 'text-[#1d201f]')}>
            {vazio ? placeholder || 'Selecionar' : value}
          </div>
          {subtext && !vazio ? <div className="mt-0.5 text-xs text-[#5b625f]">{subtext}</div> : null}
        </div>
        <span className="flex shrink-0 items-center gap-1.5">
          <span className="inline-flex size-9 items-center justify-center rounded-lg bg-[#eaf7ef] text-primary">
            <ChevronDown className="size-4" />
          </span>
          {onEdit ? (
            <span
              role="button"
              tabIndex={0}
              aria-label={`Editar ${label}`}
              onClick={(e) => {
                e.stopPropagation()
                onEdit()
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  e.stopPropagation()
                  onEdit()
                }
              }}
              className="inline-flex size-9 items-center justify-center rounded-lg border border-[#e3e6e4] text-[#5b625f]"
            >
              <Pencil className="size-4" />
            </span>
          ) : null}
        </span>
      </div>
    </button>
  )
}

export function SearchList({
  busca,
  onBusca,
  placeholder = 'Digite para buscar',
  actionLabel,
  onAction,
  children,
}: {
  busca: string
  onBusca: (v: string) => void
  placeholder?: string
  actionLabel?: string
  onAction?: () => void
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-3">
      <input
        value={busca}
        onChange={(e) => onBusca(e.target.value)}
        placeholder={placeholder}
        className="h-12 w-full rounded-xl border border-primary px-4 text-sm outline-none focus:ring-2 focus:ring-primary/20"
      />
      {actionLabel && onAction ? (
        <button
          type="button"
          onClick={onAction}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-primary/50 text-sm font-bold text-primary"
        >
          {actionLabel}
        </button>
      ) : null}
      <div className="divide-y divide-[#e8ebe9]">{children}</div>
    </div>
  )
}

export function SearchListItem({
  title,
  subtitle,
  onClick,
}: {
  title: string
  subtitle?: string
  onClick: () => void
}) {
  return (
    <button type="button" onClick={onClick} className="flex w-full flex-col gap-0.5 py-3.5 text-left">
      <span className="text-sm font-bold text-[#1d201f]">{title}</span>
      {subtitle ? <span className="text-xs text-[#5b625f]">{subtitle}</span> : null}
    </button>
  )
}
