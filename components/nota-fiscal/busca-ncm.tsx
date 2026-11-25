'use client'

import { useMemo, useState } from 'react'
import { ACERVO_NCMS } from '@/lib/acervo-agricola'

export function BuscaNcm({
  value,
  onChange,
  erro,
}: {
  value: string
  onChange: (codigo: string) => void
  erro?: boolean
}) {
  const [busca, setBusca] = useState('')
  const [aberto, setAberto] = useState(false)
  const catalogo = ACERVO_NCMS.find((item) => item.codigo === value)

  const sugestoes = useMemo(() => {
    const termo = busca.trim().toLowerCase()
    const digitos = termo.replace(/\D/g, '')
    const lista = ACERVO_NCMS.filter((item) => {
      if (!termo) return true
      const casaCodigo = digitos.length > 0 && item.codigo.includes(digitos)
      return casaCodigo || item.descricao.toLowerCase().includes(termo)
    })
    return lista.slice(0, 8)
  }, [busca])

  return (
    <label className="relative block text-sm font-semibold">
      NCM <span className="text-destructive">*</span>
      <input
        inputMode="search"
        value={aberto ? busca : value}
        placeholder="Busque por código ou produto"
        onFocus={() => {
          setBusca(value)
          setAberto(true)
        }}
        onBlur={() => {
          window.setTimeout(() => setAberto(false), 150)
        }}
        onChange={(event) => {
          const texto = event.target.value
          setBusca(texto)
          setAberto(true)
          const digitos = texto.replace(/\D/g, '')
          if (digitos.length > 0 && digitos.length === texto.trim().length) onChange(digitos.slice(0, 8))
        }}
        className={`mt-1.5 h-11 w-full rounded-lg border bg-card px-3 text-sm font-normal outline-none ${erro ? 'border-destructive' : 'border-[#e4e6e4]'}`}
      />
      {catalogo && !aberto && <span className="mt-1 block text-xs font-medium text-[#5b625f]">{catalogo.descricao}</span>}
      {erro && <span className="mt-1 block text-xs font-medium text-destructive">Informe os 8 dígitos. Milho em grãos: 10059010.</span>}
      {aberto && sugestoes.length > 0 && (
        <ul className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-lg border border-[#e4e6e4] bg-white py-1 shadow-lg">
          {sugestoes.map((item) => (
            <li key={item.codigo}>
              <button
                type="button"
                className="block w-full px-3 py-2 text-left text-sm font-normal hover:bg-[#f4f5f4]"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  onChange(item.codigo)
                  setBusca(item.codigo)
                  setAberto(false)
                }}
              >
                <span className="font-semibold">{item.codigo}</span>
                <span className="text-[#5b625f]"> — {item.descricao}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </label>
  )
}
