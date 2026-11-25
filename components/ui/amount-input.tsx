'use client'

import { formatDinheiroBr, formatNumeroBr, numeroBr } from '@/lib/plantio'
import { cn } from '@/lib/utils'
import { inputControlClass } from '@/components/ui/form-field'

export function AmountInput({
  value,
  onChange,
  placeholder = '0,00',
  disabled,
  error,
  id,
  className,
}: {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  disabled?: boolean
  error?: boolean
  id?: string
  className?: string
}) {
  return (
    <div className={cn('relative', className)}>
      <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm font-medium text-slate-500">
        R$
      </span>
      <input
        id={id}
        inputMode="decimal"
        disabled={disabled}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => {
          const n = numeroBr(value)
          // 3560 → 3.560,00 (evita parse de milhar BR como decimal US)
          if (Number.isFinite(n) && value.trim()) onChange(formatDinheiroBr(n))
        }}
        className={cn(
          inputControlClass,
          'pl-10 tabular-nums',
          error && 'border-red-500 focus:border-red-500 focus:ring-red-500',
        )}
      />
    </div>
  )
}

export function QuantityInput({
  value,
  onChange,
  suffix = '',
  placeholder,
  disabled,
  error,
  id,
  className,
}: {
  value: string
  onChange: (value: string) => void
  suffix?: string
  placeholder?: string
  disabled?: boolean
  error?: boolean
  id?: string
  className?: string
}) {
  return (
    <div className={cn('relative', className)}>
      <input
        id={id}
        inputMode="decimal"
        disabled={disabled}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => {
          const n = numeroBr(value)
          if (Number.isFinite(n) && value.trim()) onChange(formatNumeroBr(n, 3))
        }}
        className={cn(
          inputControlClass,
          suffix ? 'pr-12' : '',
          'tabular-nums',
          error && 'border-red-500 focus:border-red-500 focus:ring-red-500',
        )}
      />
      {suffix ? (
        <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs font-semibold text-slate-500 uppercase">
          {suffix}
        </span>
      ) : null}
    </div>
  )
}
