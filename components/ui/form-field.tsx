import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export function FormLabel({
  children,
  required,
  htmlFor,
}: {
  children: ReactNode
  required?: boolean
  htmlFor?: string
}) {
  return (
    <label
      htmlFor={htmlFor}
      className="mb-1 flex items-center gap-1 text-sm font-medium text-slate-700 max-sm:absolute max-sm:-top-2 max-sm:left-3 max-sm:z-10 max-sm:mb-0 max-sm:bg-white max-sm:px-1 max-sm:text-xs max-sm:font-semibold max-sm:text-[#5b625f] sm:static sm:bg-transparent"
    >
      {children}
      {required ? <span className="text-red-600">*</span> : null}
    </label>
  )
}

export function FormHint({ children, error }: { children?: ReactNode; error?: boolean }) {
  if (!children) return null
  return <p className={cn('mt-1 text-xs', error ? 'text-red-600' : 'text-slate-500')}>{children}</p>
}

export const inputControlClass =
  'w-full rounded-xl border border-[#d9dddb] bg-white px-3 py-3 text-sm font-semibold text-[#1d201f] transition-all placeholder:font-normal placeholder:text-slate-400 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500 sm:rounded-md sm:border-slate-300 sm:py-2 sm:font-normal sm:text-slate-800 sm:focus:border-emerald-500 sm:focus:ring-emerald-500'

export function FormField({
  label,
  required,
  error,
  hint,
  children,
  className,
}: {
  label: string
  required?: boolean
  error?: boolean | string
  hint?: string
  children: ReactNode
  className?: string
}) {
  const erroMsg = typeof error === 'string' ? error : error ? 'Obrigatório' : null
  return (
    <div className={cn('relative block max-sm:pt-2', className)}>
      <FormLabel required={required}>{label}</FormLabel>
      {children}
      <FormHint error={Boolean(erroMsg)}>{erroMsg || hint}</FormHint>
    </div>
  )
}
