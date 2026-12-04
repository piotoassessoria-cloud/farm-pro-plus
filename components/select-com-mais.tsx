'use client'

import { Plus } from 'lucide-react'
import { cn } from '@/lib/utils'

type Option = { value: string; label: string }
type OptionGroup = { label: string; options: Option[] }

export function SelectComMais({
  label,
  value,
  onChange,
  options,
  groups,
  placeholder = 'Selecione',
  required,
  error,
  disabled,
  onNovo,
  novoLabel = 'Cadastrar',
  className,
}: {
  label?: string
  value: string
  onChange: (value: string) => void
  options?: Option[]
  /** Quando informado, renderiza <optgroup> (categorias por módulo). */
  groups?: OptionGroup[]
  placeholder?: string
  required?: boolean
  error?: boolean
  disabled?: boolean
  onNovo?: () => void
  novoLabel?: string
  className?: string
}) {
  return (
    <label className={cn('block', className)}>
      {label ? (
        <span className="text-sm font-semibold">
          {label} {required ? <span className="text-destructive">*</span> : null}
        </span>
      ) : null}
      <span className={cn('flex w-full items-center gap-2', label ? 'mt-1.5' : '')}>
        <select
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
          className={cn(
            'h-10 min-w-0 flex-1 rounded-lg border bg-card px-3 text-sm font-semibold outline-none focus:border-primary disabled:opacity-60',
            error ? 'border-destructive' : 'border-input',
          )}
        >
          <option value="">{placeholder}</option>
          {groups?.length
            ? groups.map((g) => (
                <optgroup key={g.label} label={g.label}>
                  {g.options.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </optgroup>
              ))
            : (options || []).map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
        </select>
        {onNovo ? (
          <button
            type="button"
            aria-label={novoLabel}
            title={novoLabel}
            onClick={onNovo}
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg border border-input bg-card text-foreground hover:bg-muted"
          >
            <Plus className="size-4" />
          </button>
        ) : null}
      </span>
    </label>
  )
}
