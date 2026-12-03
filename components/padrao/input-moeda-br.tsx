'use client'

import { useEffect, useState } from 'react'
import { AmountInput } from '@/components/ui/amount-input'
import { formatDinheiroBr, numeroBr } from '@/lib/plantio'

/** Campo monetário R$ 0,00; `value`/`onChange` usam number limpo (NaN → 0 no blur). */
export function InputMoedaBR({
  value,
  onChange,
  id,
  disabled,
  error,
  className,
  placeholder = '0,00',
}: {
  value: number | null | undefined
  onChange: (n: number) => void
  id?: string
  disabled?: boolean
  error?: boolean
  className?: string
  placeholder?: string
}) {
  const [texto, setTexto] = useState(() =>
    value == null || !Number.isFinite(value) ? '' : formatDinheiroBr(value),
  )

  useEffect(() => {
    if (value == null || !Number.isFinite(value)) {
      if (texto.trim() === '') return
      return
    }
    const atual = numeroBr(texto)
    if (Math.abs(atual - value) > 0.0001) setTexto(formatDinheiroBr(value))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sync only when value prop changes
  }, [value])

  return (
    <AmountInput
      id={id}
      disabled={disabled}
      error={error}
      className={className}
      placeholder={placeholder}
      value={texto}
      onChange={(v) => {
        setTexto(v)
        const limpo = String(v || '').trim()
        if (!limpo) {
          onChange(0)
          return
        }
        const n = numeroBr(v)
        // Evita gravar 0 transitório enquanto o usuário ainda digita (ex.: "1.")
        if (!Number.isFinite(n)) return
        onChange(n)
      }}
    />
  )
}
