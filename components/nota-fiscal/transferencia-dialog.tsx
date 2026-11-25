'use client'

import { useState } from 'react'
import { ChevronDown, Plus, X } from 'lucide-react'
import type { PropriedadeCadastro } from './types'

function linhas(item: PropriedadeCadastro) {
  const ie = item.inscricaoEstadual.replace(/\D/g, '') || 'sem IE'
  return {
    titulo: `IE: ${ie} - ${item.nome}`,
    detalhe: item.municipioUf,
  }
}

export function TransferenciaDialog({
  open,
  propriedades,
  origemInicial,
  destinoInicial,
  onOpenChange,
  onConfirm,
}: {
  open: boolean
  propriedades: PropriedadeCadastro[]
  origemInicial: string | null
  destinoInicial: string | null
  onOpenChange: (aberto: boolean) => void
  onConfirm: (origem: string, destino: string) => void
}) {
  const [origem, setOrigem] = useState(origemInicial)
  const [destino, setDestino] = useState(destinoInicial)
  const [lista, setLista] = useState<'origem' | 'destino' | null>(null)

  if (!open) return null

  const ativas = propriedades.filter((item) => item.ativo !== false)
  const mesma = Boolean(origem && destino && origem === destino)

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 p-4 pt-16">
      <div className="w-full max-w-3xl rounded-2xl bg-card p-6 text-card-foreground shadow-2xl">
        <div className="mb-6 flex items-start justify-between gap-4">
          <h2 className="text-2xl font-bold tracking-tight">Enviar uma transferência de produto</h2>
          <button type="button" aria-label="Fechar" onClick={() => onOpenChange(false)} className="rounded-md p-1 text-muted-foreground hover:bg-muted">
            <X className="size-5" />
          </button>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <EnderecoSelect
            id="origem-transferencia"
            label="Endereço de origem dos produtos"
            propriedades={ativas}
            value={origem}
            aberto={lista === 'origem'}
            onToggle={() => setLista((atual) => (atual === 'origem' ? null : 'origem'))}
            onChange={(id) => {
              setOrigem(id)
              setLista(null)
            }}
          />
          <div className="flex items-end gap-2">
            <div className="min-w-0 flex-1">
              <EnderecoSelect
                id="destino-transferencia"
                label="Endereço de destino dos produtos"
                propriedades={ativas}
                value={destino}
                aberto={lista === 'destino'}
                onToggle={() => setLista((atual) => (atual === 'destino' ? null : 'destino'))}
                onChange={(id) => {
                  setDestino(id)
                  setLista(null)
                }}
              />
            </div>
            <button
              type="button"
              aria-label="Cadastrar propriedade"
              onClick={() => window.open('/cadastros/propriedades', '_blank')}
              className="mb-0.5 grid size-11 shrink-0 place-items-center rounded-lg border border-[#e4e6e4] text-foreground hover:bg-muted"
            >
              <Plus className="size-4" />
            </button>
          </div>
        </div>
        {mesma && <p className="mt-3 text-sm text-[#8a1f15]">A origem e o destino precisam ser propriedades diferentes.</p>}
        <div className="mt-6 flex justify-end">
          <button
            type="button"
            disabled={!origem || !destino || mesma}
            onClick={() => {
              if (!origem || !destino || mesma) return
              onConfirm(origem, destino)
            }}
            className="h-11 rounded-lg bg-primary px-4 text-sm font-bold text-white hover:bg-primary-hover disabled:opacity-50"
          >
            Continuar
          </button>
        </div>
      </div>
    </div>
  )
}

function EnderecoSelect({
  id,
  label,
  propriedades,
  value,
  aberto,
  onToggle,
  onChange,
}: {
  id: string
  label: string
  propriedades: PropriedadeCadastro[]
  value: string | null
  aberto: boolean
  onToggle: () => void
  onChange: (id: string) => void
}) {
  const escolhida = propriedades.find((item) => item.id === value)
  const texto = escolhida ? linhas(escolhida).titulo : ''

  return (
    <div className="relative">
      <label htmlFor={id} className="mb-2 block text-sm font-semibold">
        {label}
        <span className="text-destructive"> *</span>
      </label>
      <button
        id={id}
        type="button"
        onClick={onToggle}
        className="flex h-11 w-full items-center rounded-lg border border-[#1fa34a] bg-[#f4f5f4] px-3 text-left text-sm"
      >
        <span className="min-w-0 flex-1 truncate">{texto || 'Selecione o endereço'}</span>
        <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
      </button>
      {aberto && (
        <div className="absolute top-full right-0 left-0 z-30 mt-1 max-h-64 overflow-auto rounded-lg bg-card shadow-lg ring-1 ring-black/10">
          {propriedades.length === 0 && <p className="px-3 py-3 text-sm text-muted-foreground">Nenhuma propriedade cadastrada.</p>}
          {propriedades.map((item) => {
            const endereco = linhas(item)
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChange(item.id)}
                className={`block w-full px-3 py-2 text-left hover:bg-[#e7f6ec] ${item.id === value ? 'bg-[#e7f6ec]' : ''}`}
              >
                <span className="block text-sm">{endereco.titulo}</span>
                {endereco.detalhe && <span className="block text-xs text-muted-foreground">{endereco.detalhe}</span>}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
