'use client'

import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export function FilterChips({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        '-mx-1 flex flex-wrap gap-2 px-1 pb-1 sm:flex-nowrap sm:overflow-x-auto sm:overscroll-x-contain sm:[-ms-overflow-style:none] sm:[scrollbar-width:none] sm:[&::-webkit-scrollbar]:hidden',
        className,
      )}
    >
      {children}
    </div>
  )
}

export function FilterChip({
  active,
  onClick,
  children,
}: {
  active?: boolean
  onClick?: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      suppressHydrationWarning
      className={cn(
        'shrink-0 rounded-full px-3.5 py-2 text-sm font-bold whitespace-nowrap transition-colors',
        active ? 'bg-primary text-white' : 'bg-[#eceeed] text-[#3c4240] hover:bg-[#e0e3e1]',
      )}
    >
      {children}
    </button>
  )
}
