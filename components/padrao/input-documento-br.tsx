'use client'

import { inputControlClass } from '@/components/ui/form-field'
import { cn } from '@/lib/utils'

export type DocumentoBrMode = 'cpf' | 'cnpj' | 'cpfCnpj' | 'placa' | 'chave44'

function soDigitos(v: string) {
  return v.replace(/\D/g, '')
}

function formatCpf(d: string) {
  const x = d.slice(0, 11)
  if (x.length <= 3) return x
  if (x.length <= 6) return `${x.slice(0, 3)}.${x.slice(3)}`
  if (x.length <= 9) return `${x.slice(0, 3)}.${x.slice(3, 6)}.${x.slice(6)}`
  return `${x.slice(0, 3)}.${x.slice(3, 6)}.${x.slice(6, 9)}-${x.slice(9)}`
}

function formatCnpj(d: string) {
  const x = d.slice(0, 14)
  if (x.length <= 2) return x
  if (x.length <= 5) return `${x.slice(0, 2)}.${x.slice(2)}`
  if (x.length <= 8) return `${x.slice(0, 2)}.${x.slice(2, 5)}.${x.slice(5)}`
  if (x.length <= 12) return `${x.slice(0, 2)}.${x.slice(2, 5)}.${x.slice(5, 8)}/${x.slice(8)}`
  return `${x.slice(0, 2)}.${x.slice(2, 5)}.${x.slice(5, 8)}/${x.slice(8, 12)}-${x.slice(12)}`
}

function formatCpfCnpj(d: string) {
  if (d.length <= 11) return formatCpf(d)
  return formatCnpj(d)
}

function formatPlaca(raw: string) {
  const x = raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 7)
  if (x.length <= 3) return x
  return `${x.slice(0, 3)}-${x.slice(3)}`
}

function formatChave44(d: string) {
  return d.slice(0, 44).replace(/(\d{4})(?=\d)/g, '$1 ').trim()
}

function mascarar(mode: DocumentoBrMode, raw: string) {
  if (mode === 'placa') return formatPlaca(raw)
  if (mode === 'chave44') return formatChave44(soDigitos(raw))
  const d = soDigitos(raw)
  if (mode === 'cpf') return formatCpf(d)
  if (mode === 'cnpj') return formatCnpj(d)
  return formatCpfCnpj(d)
}

function valorLimpo(mode: DocumentoBrMode, mascarado: string) {
  if (mode === 'placa') return mascarado.replace(/[^A-Z0-9]/gi, '').toUpperCase()
  return soDigitos(mascarado)
}

export function InputDocumentoBR({
  mode,
  value,
  onChange,
  id,
  disabled,
  error,
  className,
  placeholder,
}: {
  mode: DocumentoBrMode
  /** Valor limpo (só dígitos / placa sem hífen / chave 44). */
  value: string
  onChange: (limpo: string) => void
  id?: string
  disabled?: boolean
  error?: boolean
  className?: string
  placeholder?: string
}) {
  const placeholders: Record<DocumentoBrMode, string> = {
    cpf: '000.000.000-00',
    cnpj: '00.000.000/0000-00',
    cpfCnpj: 'CPF ou CNPJ',
    placa: 'ABC-1D23',
    chave44: '44 dígitos da chave',
  }

  const display = mascarar(mode, value || '')

  return (
    <input
      id={id}
      type="text"
      inputMode={mode === 'placa' ? 'text' : 'numeric'}
      autoComplete="off"
      disabled={disabled}
      placeholder={placeholder ?? placeholders[mode]}
      value={display}
      onChange={(e) => onChange(valorLimpo(mode, e.target.value))}
      className={cn(
        inputControlClass,
        'tabular-nums',
        error && 'border-red-500 focus:border-red-500 focus:ring-red-500',
        className,
      )}
    />
  )
}
