'use client'

import { useMemo, useState } from 'react'
import { ChevronDown, Search, X } from 'lucide-react'
import type { CfopAcervo } from '@/lib/acervo-agricola'

function semAcento(valor: string) {
  return valor.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
}

export function BuscaNatureza({
  value,
  opcoes,
  onChange,
}: {
  value: string | null
  opcoes: CfopAcervo[]
  onChange: (codigo: string | null) => void
}) {
  const [busca, setBusca] = useState<string | null>(null)
  const [aberto, setAberto] = useState(false)
  const escolhida = opcoes.find((item) => item.codigo === value)

  const sugestoes = useMemo(() => {
    const termo = semAcento((busca ?? '').trim())
    const lista = !termo
      ? opcoes
      : opcoes.filter((item) => semAcento(item.descricao).includes(termo) || item.codigo.includes(termo))
    return lista.slice(0, 12)
  }, [busca, opcoes])

  return (
    <label className="relative block">
      <span className="mb-2 block text-sm font-semibold text-foreground">
        Descrição da natureza de operação
        <span className="text-destructive"> *</span>
      </span>
      <span className="relative block">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <input
          value={busca === null ? escolhida?.descricao || '' : busca}
          placeholder="Busque a natureza da operação"
          onFocus={(event) => {
            setBusca(null)
            setAberto(true)
            const campo = event.currentTarget
            requestAnimationFrame(() => campo.select())
          }}
          onBlur={() => {
            setAberto(false)
            setBusca(null)
          }}
          onClick={() => setAberto(true)}
          onChange={(event) => {
            setBusca(event.target.value)
            setAberto(true)
          }}
          className="h-11 w-full rounded-lg border border-[#1fa34a] bg-[#f4f5f4] pr-16 pl-9 text-sm outline-none focus:ring-2 focus:ring-[#1fa34a]/30"
        />
        {value && (
          <button
            type="button"
            aria-label="Limpar natureza"
            className="absolute top-1/2 right-8 -translate-y-1/2 text-muted-foreground"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              onChange(null)
              setBusca(null)
            }}
          >
            <X className="size-4" />
          </button>
        )}
        <ChevronDown className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground" />
      </span>
      {aberto && (
        <div className="absolute top-full right-0 left-0 z-30 mt-1 max-h-72 overflow-auto rounded-lg bg-card shadow-lg ring-1 ring-black/10">
          <p className="bg-[#e7f6ec] px-3 py-2 text-sm font-semibold text-[#1a7a38]">Recomendações De Naturezas da Operação</p>
          {sugestoes.length === 0 && <p className="px-3 py-3 text-sm text-muted-foreground">Nenhuma natureza encontrada.</p>}
          {sugestoes.map((item) => (
            <button
              key={item.codigo}
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                onChange(item.codigo)
                setBusca(null)
                setAberto(false)
              }}
              className={`block w-full px-3 py-2.5 text-left text-sm hover:bg-[#e7f6ec] ${item.codigo === value ? 'bg-[#e7f6ec]' : ''}`}
            >
              {item.descricao}
            </button>
          ))}
        </div>
      )}
    </label>
  )
}
