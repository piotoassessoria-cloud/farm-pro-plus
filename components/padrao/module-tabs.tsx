'use client'

import { cn } from '@/lib/utils'

export type ModuleTabItem = {
  id: string
  label: string
  count?: number
}

export function ModuleTabs({
  items,
  value,
  onChange,
  className,
}: {
  items: ModuleTabItem[]
  value: string
  onChange: (id: string) => void
  className?: string
}) {
  return (
    <div
      role="tablist"
      className={cn(
        'flex flex-wrap gap-1 border-b border-slate-200',
        className,
      )}
    >
      {items.map((item) => {
        const active = item.id === value
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.id)}
            className={cn(
              'relative inline-flex items-center gap-2 px-3 py-2.5 text-sm font-semibold transition-colors',
              active
                ? 'border-amber-600 text-amber-700'
                : 'text-slate-500 hover:text-slate-800',
            )}
          >
            {item.label}
            {typeof item.count === 'number' ? (
              <span
                className={cn(
                  'inline-flex min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold tabular-nums',
                  active ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-600',
                )}
              >
                {item.count}
              </span>
            ) : null}
            {active ? (
              <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-amber-600" />
            ) : null}
          </button>
        )
      })}
    </div>
  )
}
