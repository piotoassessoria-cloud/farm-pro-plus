import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export function PageShell({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <main
      className={cn(
        'mx-auto w-full min-w-0 max-w-none space-y-4 overflow-x-hidden bg-[#f4f6f5] p-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:space-y-6 sm:bg-transparent sm:px-3 sm:py-4 md:px-4 md:py-6',
        className,
      )}
    >
      {children}
    </main>
  )
}

export function PageHeader({
  title,
  description,
  actions,
  className,
}: {
  title: string
  description?: string
  actions?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4', className)}>
      <div className="min-w-0">
        <h1 className="text-xl font-bold tracking-tight text-[#1d201f] sm:text-2xl sm:text-slate-800">{title}</h1>
        {description ? <p className="mt-1 text-sm text-[#5b625f] sm:text-slate-500">{description}</p> : null}
      </div>
      {actions ? (
        <div className="flex w-full shrink-0 flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
          {actions}
        </div>
      ) : null}
    </div>
  )
}
