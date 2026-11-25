'use client'

import { useEffect, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { filtrarMunicipios } from '@/lib/nfe/municipios'

export function BuscaMunicipio({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string
  value: string
  onChange: (valor: string) => void
  disabled?: boolean
}) {
  const [aberto, setAberto] = useState(false)
  const [busca, setBusca] = useState('')
  const opcoes = filtrarMunicipios(busca)
  // value interno: "Municipio|UF" — evita "Parauapebas - PA - PA" se o nome já trouxer UF
  const rotulo = (() => {
    if (!value) return ''
    const pipe = value.lastIndexOf('|')
    if (pipe < 0) return value
    let municipio = value.slice(0, pipe).trim()
    const uf = value.slice(pipe + 1).trim().toUpperCase()
    if (uf) {
      municipio = municipio
        .replace(new RegExp(`\\s*[-–/|]\\s*${uf}\\s*$`, 'i'), '')
        .replace(new RegExp(`\\s+${uf}\\s*$`, 'i'), '')
        .trim()
    }
    return uf ? `${municipio} - ${uf}` : municipio
  })()

  useEffect(() => {
    if (!aberto) return
    function tecla(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      event.stopImmediatePropagation()
      setAberto(false)
    }
    function fora(event: MouseEvent) {
      const alvo = event.target as HTMLElement
      if (!alvo.closest('[data-busca-municipio]')) setAberto(false)
    }
    document.addEventListener('keydown', tecla, true)
    document.addEventListener('mousedown', fora)
    return () => {
      document.removeEventListener('keydown', tecla, true)
      document.removeEventListener('mousedown', fora)
    }
  }, [aberto])

  return (
    <label className={`block text-sm font-semibold ${aberto ? 'relative z-30' : ''}`} data-busca-municipio="">
      <span>{label}<span className="text-destructive"> *</span></span>
      <span className={`relative mt-1.5 flex h-11 items-center rounded-lg border bg-white ${aberto ? 'border-[#1fa34a]' : 'border-[#e4e6e4]'}`}>
        <input
          disabled={disabled}
          value={aberto ? busca : rotulo}
          placeholder="Digite o município"
          onFocus={() => {
            setBusca('')
            setAberto(true)
          }}
          onChange={(event) => {
            setBusca(event.target.value)
            setAberto(true)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && aberto) {
              event.stopPropagation()
              setAberto(false)
            }
          }}
          className="h-full min-w-0 flex-1 rounded-lg bg-transparent px-3 text-sm font-normal outline-none disabled:opacity-50"
        />
        <ChevronDown className="mr-3 size-4 shrink-0 text-[#5b625f]" aria-hidden="true" />
        {aberto && (
          <span className="absolute top-full right-0 left-0 z-30 mt-1 max-h-60 overflow-auto rounded-lg border border-[#e4e6e4] bg-white py-1 shadow-lg">
            {busca.trim().length < 2 ? (
              <span className="block px-3 py-2 text-sm font-normal text-[#5b625f]">Digite ao menos 2 letras.</span>
            ) : opcoes.length === 0 ? (
              <span className="block px-3 py-2 text-sm font-normal text-[#5b625f]">Nenhum município encontrado.</span>
            ) : (
              opcoes.map((item) => (
                <button
                  key={item.codigo}
                  type="button"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => {
                    onChange(`${item.nome}|${item.uf}`)
                    setAberto(false)
                  }}
                  className="block w-full px-3 py-2 text-left text-sm font-normal hover:bg-[#f4f5f4]"
                >
                  {item.nome} - {item.uf}
                </button>
              ))
            )}
          </span>
        )}
      </span>
    </label>
  )
}
