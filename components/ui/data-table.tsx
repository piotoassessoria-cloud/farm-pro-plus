import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { EmptyState } from '@/components/ui/empty-state'
import { TableSkeleton } from '@/components/ui/table-skeleton'

export function DataTableFrame({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        'max-w-full min-w-0 overflow-x-auto overscroll-x-contain rounded-lg border border-slate-200 bg-white shadow-sm [-webkit-overflow-scrolling:touch]',
        className,
      )}
    >
      {children}
    </div>
  )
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
    <DataTableFrame>
      <table className={cn('w-full text-left text-sm', className)} style={{ minWidth }}>
        {children}
      </table>
    </DataTableFrame>
  )
}

export function DtHead({ children }: { children: ReactNode }) {
  return (
    <thead className="border-b border-slate-200 bg-slate-50">
      <tr>{children}</tr>
    </thead>
  )
}

export function DtTh({
  children,
  align = 'left',
  className,
}: {
  children: ReactNode
  align?: 'left' | 'center' | 'right'
  className?: string
}) {
  return (
    <th
      className={cn(
        'px-4 py-3 text-xs font-semibold tracking-wider text-slate-500 uppercase',
        align === 'center' && 'text-center',
        align === 'right' && 'text-right',
        align === 'left' && 'text-left',
        className,
      )}
    >
      {children}
    </th>
  )
}

export function DtBody({ children }: { children: ReactNode }) {
  return <tbody>{children}</tbody>
}

export function DtRow({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <tr
      className={cn(
        'border-b border-slate-100 transition-colors last:border-b-0 hover:bg-slate-50/80',
        className,
      )}
    >
      {children}
    </tr>
  )
}

export function DtTd({
  children,
  align = 'left',
  className,
  mono,
}: {
  children: ReactNode
  align?: 'left' | 'center' | 'right'
  className?: string
  mono?: boolean
}) {
  return (
    <td
      className={cn(
        'px-4 py-3.5 text-sm text-slate-700',
        align === 'center' && 'text-center',
        align === 'right' && 'text-right',
        align === 'left' && 'text-left',
        mono && 'font-mono tabular-nums',
        className,
      )}
    >
      {children}
    </td>
  )
}

export function DataTableState({
  loading,
  empty,
  emptyTitle,
  emptyDescription,
  emptyAction,
  skeletonCols = 5,
  children,
}: {
  loading?: boolean
  empty?: boolean
  emptyTitle?: string
  emptyDescription?: string
  emptyAction?: ReactNode
  skeletonCols?: number
  children: ReactNode
}) {
  if (loading) return <TableSkeleton cols={skeletonCols} />
  if (empty) {
    return (
      <DataTableFrame>
        <EmptyState title={emptyTitle} description={emptyDescription} action={emptyAction} />
      </DataTableFrame>
    )
  }
  return <>{children}</>
}
