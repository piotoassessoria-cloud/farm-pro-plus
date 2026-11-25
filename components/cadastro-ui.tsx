'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, MoreHorizontal, Pencil, Search, ThumbsUp, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DataTable as DsDataTable, DtTd, DtTh } from '@/components/ui/data-table'
import { FormField, inputControlClass } from '@/components/ui/form-field'
import { Input } from '@/components/ui/input'
import { ModalContainer } from '@/components/ui/modal-container'
import { PageHeader, PageShell } from '@/components/ui/page-shell'
import { cn } from '@/lib/utils'

export { PageShell, PageHeader }
export { AmountInput, QuantityInput } from '@/components/ui/amount-input'
export { StatusBadge } from '@/components/ui/status-badge'
export { EmptyState } from '@/components/ui/empty-state'
export { TableSkeleton } from '@/components/ui/table-skeleton'
export { KpiCard, KpiGrid } from '@/components/ui/kpi-card'
export { DataTableState } from '@/components/ui/data-table'
export { FormField, FormLabel, inputControlClass } from '@/components/ui/form-field'
export { ModalContainer } from '@/components/ui/modal-container'
export { BottomSheet } from '@/components/ui/mobile/bottom-sheet'
export { OutlinedField, SearchList, SearchListItem } from '@/components/ui/mobile/outlined-field'
export { MobileAppHeader, MobileStickyFooter, MobileScreen, MobileSectionCard } from '@/components/ui/mobile/app-screen'
export { FilterChips, FilterChip } from '@/components/ui/mobile/filter-chips'
export {
  ListCard,
  ListCardHeader,
  ListCardMeta,
  ListCardActions,
  ListCardActionButton,
} from '@/components/ui/mobile/list-card'

/** @deprecated Prefira PageHeader; mantido para telas legadas. */
export function PageTitle({ children }: { children: ReactNode }) {
  return <h1 className="text-xl font-bold tracking-tight text-[#1d201f] sm:text-2xl sm:text-slate-800">{children}</h1>
}

export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'min-w-0 rounded-2xl border border-[#e3e6e4] bg-white p-4 shadow-sm sm:rounded-lg sm:border-slate-200 sm:p-5',
        className,
      )}
    >
      {children}
    </div>
  )
}

export function Toolbar({ children }: { children: ReactNode }) {
  return <div className="mb-4 flex flex-col gap-2 sm:gap-3 lg:flex-row lg:items-center">{children}</div>
}

export function SearchField({
  value,
  onChange,
  placeholder,
}: {
  value: string
  onChange: (value: string) => void
  placeholder: string
}) {
  return (
    <label className="relative min-w-0 flex-1">
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
      <Input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="pl-10"
        suppressHydrationWarning
      />
    </label>
  )
}

export function FilterSelect({
  value,
  onChange,
  options,
}: {
  value: string
  onChange: (value: string) => void
  options: { value: string; label: string }[]
}) {
  return (
    <select value={value} onChange={(event) => onChange(event.target.value)} className={cn(inputControlClass, 'h-11 w-auto font-semibold')}>
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  )
}

export function PrimaryButton({
  children,
  onClick,
  disabled,
}: {
  children: ReactNode
  onClick: () => void
  disabled?: boolean
}) {
  return (
    <Button type="button" onClick={onClick} disabled={disabled} className="w-full whitespace-nowrap rounded-full sm:w-auto sm:rounded-lg">
      {children}
    </Button>
  )
}

export function DataTable({ children }: { children: ReactNode }) {
  return <DsDataTable minWidth="720px">{children}</DsDataTable>
}

export function Th({ children, align }: { children: ReactNode; align?: 'left' | 'center' | 'right' }) {
  return <DtTh align={align}>{children}</DtTh>
}

export function Td({
  children,
  className = '',
  align,
  mono,
}: {
  children: ReactNode
  className?: string
  align?: 'left' | 'center' | 'right'
  mono?: boolean
}) {
  return (
    <DtTd align={align} mono={mono} className={className}>
      {children}
    </DtTd>
  )
}

export function RowMenu({
  open,
  onToggle,
  onClose,
  items,
}: {
  open: boolean
  onToggle: () => void
  onClose: () => void
  items: { label: string; onClick: () => void; danger?: boolean }[]
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null)

  useEffect(() => {
    if (!open) return
    function handle(event: MouseEvent) {
      if (!ref.current?.contains(event.target as Node)) onClose()
    }
    function tecla(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('mousedown', handle)
    document.addEventListener('keydown', tecla)
    return () => {
      document.removeEventListener('mousedown', handle)
      document.removeEventListener('keydown', tecla)
    }
  }, [open, onClose])

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label="Ações"
        onClick={() => {
          const rect = ref.current?.getBoundingClientRect()
          if (rect) setCoords({ top: rect.bottom + 4, left: rect.right })
          onToggle()
        }}
        className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100"
      >
        <MoreHorizontal className="size-5" />
      </button>
      {open && <button type="button" aria-label="Fechar ações" className="fixed inset-0 z-30 cursor-default" onClick={onClose} />}
      {open && coords && (
        <div
          className="fixed z-40 min-w-48 -translate-x-full rounded-lg border border-slate-200 bg-white py-1 shadow-lg"
          style={{ top: coords.top, left: coords.left }}
        >
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => {
                item.onClick()
                onClose()
              }}
              className={cn(
                'block w-full px-4 py-2.5 text-left text-sm hover:bg-slate-50',
                item.danger ? 'text-red-600' : 'text-slate-700',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export function Modal({
  title,
  onClose,
  children,
  footer,
}: {
  title: string
  onClose: () => void
  children: ReactNode
  footer: ReactNode
}) {
  return (
    <ModalContainer title={title} onClose={onClose} footer={footer}>
      {children}
    </ModalContainer>
  )
}

export function GhostButton({
  children,
  onClick,
  disabled,
}: {
  children: ReactNode
  onClick: () => void
  disabled?: boolean
}) {
  return (
    <Button type="button" variant="outline" onClick={onClick} disabled={disabled} className="w-full rounded-full sm:w-auto sm:rounded-lg">
      {children}
    </Button>
  )
}

export function NextButton({ children, onClick, disabled }: { children: ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <Button type="button" onClick={onClick} disabled={disabled} className="w-full rounded-full sm:w-auto sm:rounded-lg">
      {children}
    </Button>
  )
}

export function Field({
  label,
  value,
  onChange,
  required,
  error,
  disabled,
  placeholder,
  type = 'text',
  hint,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  required?: boolean
  error?: boolean | string
  disabled?: boolean
  placeholder?: string
  type?: string
  hint?: string
}) {
  return (
    <FormField label={label} required={required} error={error} hint={hint}>
      <Input
        type={type}
        value={value}
        disabled={disabled}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        className={cn(error && 'border-red-500 focus:border-red-500 focus:ring-red-500')}
      />
    </FormField>
  )
}

export function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean
  onChange: (value: boolean) => void
  label: string
}) {
  return (
    <label className="mt-2 flex items-center justify-between gap-4 rounded-xl border border-[#e3e6e4] bg-white px-4 py-3 sm:rounded-lg sm:border-slate-200">
      <span className="text-sm font-semibold text-[#1d201f] sm:font-medium sm:text-slate-700">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cn('relative h-7 w-12 rounded-full transition-colors sm:h-6 sm:w-11', checked ? 'bg-primary' : 'bg-[#cfd5d2]')}
      >
        <span
          className={cn(
            'absolute top-0.5 size-6 rounded-full bg-white transition-transform sm:size-5',
            checked ? 'translate-x-5 sm:left-5 sm:translate-x-0' : 'translate-x-0.5 sm:left-0.5 sm:translate-x-0',
          )}
        />
      </button>
    </label>
  )
}

export function Toast({ message, tick }: { message: string; tick: number }) {
  if (!message || !tick) return null
  return (
    <div
      role="status"
      className="fixed inset-x-3 bottom-[max(1rem,env(safe-area-inset-bottom))] z-[80] rounded-xl border border-[#d7e8dc] bg-white px-4 py-3 text-sm font-semibold text-[#1d201f] shadow-lg sm:inset-x-auto sm:bottom-6 sm:left-28 sm:rounded-lg sm:border-0 sm:bg-slate-900 sm:text-white"
    >
      {message}
    </div>
  )
}

export function RowIconActions({
  onEdit,
  onDelete,
  onConfirm,
  confirmLabel,
  editLabel = 'Editar',
  deleteLabel = 'Excluir',
  confirmIcon = 'check',
}: {
  onEdit?: () => void
  onDelete?: () => void
  onConfirm?: () => void
  confirmLabel?: string
  editLabel?: string
  deleteLabel?: string
  confirmIcon?: 'check' | 'thumbs'
}) {
  const ConfirmIcon = confirmIcon === 'thumbs' ? ThumbsUp : Check
  return (
    <div className="flex justify-center gap-1">
      {onConfirm ? (
        <button
          type="button"
          aria-label={confirmLabel || 'Confirmar'}
          title={confirmLabel || 'Confirmar'}
          onClick={onConfirm}
          className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100"
        >
          <ConfirmIcon className="size-4" />
        </button>
      ) : null}
      {onEdit ? (
        <button
          type="button"
          aria-label={editLabel}
          title={editLabel}
          onClick={onEdit}
          className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100"
        >
          <Pencil className="size-4" />
        </button>
      ) : null}
      {onDelete ? (
        <button
          type="button"
          aria-label={deleteLabel}
          title={deleteLabel}
          onClick={onDelete}
          className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-red-600"
        >
          <Trash2 className="size-4" />
        </button>
      ) : null}
    </div>
  )
}
