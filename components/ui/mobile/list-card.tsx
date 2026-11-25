'use client'

import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export function ListCard({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <li
      className={cn(
        'flex min-w-0 flex-col rounded-2xl border border-[#e3e6e4] bg-white p-4 shadow-sm',
        className,
      )}
    >
      {children}
    </li>
  )
}

export function ListCardHeader({
  icon,
  title,
  subtitle,
  badge,
}: {
  icon?: ReactNode
  title: ReactNode
  subtitle?: ReactNode
  badge?: ReactNode
}) {
  return (
    <div className="flex min-w-0 items-start gap-2">
      {icon ? <span className="mt-0.5 shrink-0">{icon}</span> : null}
      <div className="min-w-0 flex-1">
        <p className="break-words text-sm font-bold leading-snug text-[#1d201f] [overflow-wrap:anywhere]">{title}</p>
        {subtitle ? (
          <p className="mt-0.5 break-words text-xs leading-snug text-[#5b625f] [overflow-wrap:anywhere]">{subtitle}</p>
        ) : null}
      </div>
      {badge ? <div className="shrink-0">{badge}</div> : null}
    </div>
  )
}

export function ListCardMeta({
  label,
  value,
}: {
  label: string
  value: ReactNode
}) {
  return (
    <div className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 gap-y-0.5 text-xs">
      <dt className="shrink-0 text-[#5b625f]">{label}</dt>
      <dd className="min-w-0 break-words text-right font-semibold text-[#3c4240] [overflow-wrap:anywhere]">
        {value}
      </dd>
    </div>
  )
}

export function ListCardActions({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('mt-3 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap', className)}>
      {children}
    </div>
  )
}

export function ListCardActionButton({
  children,
  onClick,
  danger,
  disabled,
  className,
}: {
  children: ReactNode
  onClick?: () => void
  danger?: boolean
  disabled?: boolean
  className?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-bold sm:min-h-0 sm:rounded-lg sm:px-3 sm:py-2 sm:text-xs disabled:opacity-50',
        danger
          ? 'border-[#e7b2ac] text-[#8a1f15] hover:bg-[#fdeceb]'
          : 'border-[#e3e6e4] text-[#3c4240] hover:bg-[#f5f7f6]',
        className,
      )}
    >
      {children}
    </button>
  )
}
