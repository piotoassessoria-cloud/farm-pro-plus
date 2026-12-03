import type { ReactNode } from 'react'
import { Search } from 'lucide-react'
import {
  DataTable as DataTableBase,
  DataTableFrame,
  DataTableState,
  DtBody,
  DtHead,
  DtRow,
  DtTd,
  DtTh,
} from '@/components/ui/data-table'
import { EmptyState } from '@/components/ui/empty-state'
import { cn } from '@/lib/utils'

export {
  DataTableFrame,
  DataTableState,
  DtBody,
  DtHead,
  DtRow,
  DtTd,
  DtTh,
  EmptyState,
}

export function DataTable({
  children,
  className,
  minWidth = '720px',
}: {
  children: ReactNode
  className?: string
  minWidth?: string
}) {
  return (
    <DataTableBase className={className} minWidth={minWidth}>
      {children}
    </DataTableBase>
  )
}

export function DataTableToolbar({
  search,
  onSearchChange,
  searchPlaceholder = 'Buscar…',
  filters,
  className,
}: {
  search?: string
  onSearchChange?: (value: string) => void
  searchPlaceholder?: string
  filters?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('mb-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center', className)}>
      {onSearchChange ? (
        <label className="relative min-w-0 flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search ?? ''}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={searchPlaceholder}
            className="h-10 w-full rounded-lg border border-slate-300 bg-white pr-3 pl-9 text-sm text-slate-800 placeholder:text-slate-400 focus:border-amber-600 focus:ring-2 focus:ring-amber-600/20 focus:outline-none"
          />
        </label>
      ) : null}
      {filters ? <div className="flex flex-wrap items-center gap-2">{filters}</div> : null}
    </div>
  )
}

export function DtTdMoney({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <DtTd align="right" mono className={cn('tabular-nums', className)}>
      {children}
    </DtTd>
  )
}
