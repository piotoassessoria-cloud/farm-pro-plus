'use client'

import { useEffect, useState } from 'react'
import { formatDataBr, paraInputDate } from '@/lib/plantio'
import { inputControlClass } from '@/components/ui/form-field'
import { cn } from '@/lib/utils'

function soDigitos(v: string) {
  return v.replace(/\D/g, '').slice(0, 8)
}

function mascararDdMmAaaa(digitos: string) {
  const d = soDigitos(digitos)
  if (d.length <= 2) return d
  if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`
  return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4, 8)}`
}

function brParaIso(mascarado: string): string | null {
  const m = mascarado.match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
  if (!m) return null
  const dd = Number(m[1])
  const mm = Number(m[2])
  const yyyy = Number(m[3])
  if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return null
  const dt = new Date(yyyy, mm - 1, dd)
  if (dt.getFullYear() !== yyyy || dt.getMonth() !== mm - 1 || dt.getDate() !== dd) return null
  return `${yyyy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`
}

function isoParaDisplay(iso: string) {
  if (!iso) return ''
  const br = formatDataBr(iso)
  return br === '—' ? '' : br
}

/** Campo de data em dd/mm/aaaa; `value`/`onChange` usam ISO yyyy-mm-dd (ou ''). */
export function InputDataBR({
  value,
  onChange,
  id,
  disabled,
  error,
  className,
  placeholder = 'dd/mm/aaaa',
}: {
  value: string
  onChange: (isoYmd: string) => void
  id?: string
  disabled?: boolean
  error?: boolean
  className?: string
  placeholder?: string
}) {
  const [texto, setTexto] = useState(() => isoParaDisplay(value))

  useEffect(() => {
    setTexto(isoParaDisplay(value))
  }, [value])

  return (
    <input
      id={id}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      disabled={disabled}
      placeholder={placeholder}
      value={texto}
      onChange={(e) => {
        const masked = mascararDdMmAaaa(e.target.value)
        setTexto(masked)
        const iso = brParaIso(masked)
        if (iso) onChange(iso)
        else if (!soDigitos(masked)) onChange('')
      }}
      onBlur={() => {
        const iso = brParaIso(texto) || paraInputDate(value) || ''
        onChange(iso)
        setTexto(isoParaDisplay(iso))
      }}
      className={cn(
        inputControlClass,
        'tabular-nums',
        error && 'border-red-500 focus:border-red-500 focus:ring-red-500',
        className,
      )}
    />
  )
}
