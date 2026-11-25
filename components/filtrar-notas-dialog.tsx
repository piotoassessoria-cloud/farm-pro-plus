'use client'

import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { ACERVO_CFOPS, TIPOS_NOTA_FISCAL, TIPOS_OPERACAO } from '@/lib/acervo-agricola'
import {
  CAD_CLIENTES_KEY,
  CAD_PRODUTORES_KEY,
  CAD_PROPRIEDADES_KEY,
  clientesIniciais,
  loadCadastro,
  produtoresIniciais,
  propriedadesIniciais,
  type ClienteCadastro,
  type ProdutorCadastro,
  type PropriedadeCadastro,
} from '@/components/nota-fiscal/types'
import type { LinhaNota } from './invoices-table'

export type FiltroNotas = {
  tipoDocumento: string
  tipoNota: string
  cfop: string
  propriedadeId: string
  produtorId: string
  clienteIds: string[]
  origem: '' | 'produtor' | 'contra'
  conferencia: '' | 'pendente' | 'conferida'
}

export const filtroVazio: FiltroNotas = {
  tipoDocumento: '',
  tipoNota: '',
  cfop: '',
  propriedadeId: '',
  produtorId: '',
  clienteIds: [],
  origem: '',
  conferencia: '',
}

export function filtroAtivo(filtro: FiltroNotas): boolean {
  return Boolean(
    filtro.tipoDocumento || filtro.tipoNota || filtro.cfop || filtro.propriedadeId || filtro.produtorId || filtro.clienteIds.length || filtro.origem || filtro.conferencia,
  )
}

export function passaFiltro(nota: LinhaNota, filtro: FiltroNotas): boolean {
  if (filtro.tipoDocumento && nota.tipoDocumento !== filtro.tipoDocumento) return false
  if (filtro.tipoNota && nota.tipoOperacao !== filtro.tipoNota) return false
  if (filtro.cfop && !(nota.cfops || []).includes(filtro.cfop.replace(/\D/g, ''))) return false
  if (filtro.propriedadeId && nota.propriedadeId !== filtro.propriedadeId) return false
  if (filtro.produtorId && nota.produtorId !== filtro.produtorId) return false
  if (filtro.clienteIds.length > 0 && !filtro.clienteIds.includes(nota.clienteId || '')) return false
  if (filtro.origem && nota.origem !== filtro.origem) return false
  if (filtro.conferencia === 'conferida' && nota.conferencia !== 'conferida') return false
  if (filtro.conferencia === 'pendente' && nota.conferencia === 'conferida') return false
  return true
}

export function FiltrarNotasDialog({
  open,
  filtro,
  onOpenChange,
  onAplicar,
}: {
  open: boolean
  filtro: FiltroNotas
  onOpenChange: (aberto: boolean) => void
  onAplicar: (filtro: FiltroNotas) => void
}) {
  const [rascunho, setRascunho] = useState<FiltroNotas>(filtro)
  const [produtores, setProdutores] = useState<ProdutorCadastro[]>([])
  const [propriedades, setPropriedades] = useState<PropriedadeCadastro[]>([])
  const [clientes, setClientes] = useState<ClienteCadastro[]>([])
  const [buscaCfop, setBuscaCfop] = useState('')
  const [cfopAberto, setCfopAberto] = useState(false)
  const [clientesAbertos, setClientesAbertos] = useState(false)

  useEffect(() => {
    if (!open) return
    setRascunho(filtro)
    setProdutores(loadCadastro(CAD_PRODUTORES_KEY, produtoresIniciais))
    setPropriedades(loadCadastro(CAD_PROPRIEDADES_KEY, propriedadesIniciais))
    setClientes(loadCadastro(CAD_CLIENTES_KEY, clientesIniciais))
    setBuscaCfop('')
    setCfopAberto(false)
    setClientesAbertos(false)
  }, [open, filtro])

  useEffect(() => {
    if (!open) return
    function tecla(event: KeyboardEvent) {
      if (event.key === 'Escape') onOpenChange(false)
    }
    document.addEventListener('keydown', tecla)
    return () => document.removeEventListener('keydown', tecla)
  }, [open, onOpenChange])

  const cfops = useMemo(() => {
    const termo = buscaCfop.replace(/\D/g, '')
    const texto = semAcento(buscaCfop)
    return ACERVO_CFOPS.filter((item) => !buscaCfop || item.codigo.includes(termo) || semAcento(item.descricao).includes(texto)).slice(0, 8)
  }, [buscaCfop])

  const nomesClientes = clientes.filter((item) => rascunho.clienteIds.includes(item.id)).map((item) => item.nome)

  function mudar<K extends keyof FiltroNotas>(campo: K, valor: FiltroNotas[K]) {
    setRascunho((atual) => ({ ...atual, [campo]: valor }))
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto" style={{ maxWidth: '52rem' }}>
        <DialogTitle className="text-2xl font-bold">Filtrar</DialogTitle>
        <div className="mt-5 grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo label="Tipo de documento">
              <Selecao
                valor={rascunho.tipoDocumento}
                placeholder="Selecione um tipo de documento"
                onChange={(valor) => mudar('tipoDocumento', valor)}
                opcoes={TIPOS_NOTA_FISCAL.map((item) => ({ value: item.codigo, label: item.descricao }))}
              />
            </Campo>
            <Campo label="Tipo de nota">
              <Selecao
                valor={rascunho.tipoNota}
                placeholder="Selecione um tipo de nota"
                onChange={(valor) => mudar('tipoNota', valor)}
                opcoes={TIPOS_OPERACAO.map((item) => ({ value: item.codigo, label: item.descricao }))}
              />
            </Campo>
          </div>
          <Campo label="CFOP">
            <div className="relative">
              <input
                value={cfopAberto ? buscaCfop : rotuloCfop(rascunho.cfop)}
                onChange={(event) => {
                  const texto = event.target.value
                  const digitos = texto.replace(/\D/g, '')
                  setBuscaCfop(texto)
                  if (!texto.trim()) mudar('cfop', '')
                  else if (digitos.length === 4) mudar('cfop', digitos)
                  setCfopAberto(true)
                }}
                onFocus={() => {
                  setBuscaCfop(rascunho.cfop)
                  setCfopAberto(true)
                }}
                placeholder="Procurar pelo CFOP"
                className={campoClasse}
              />
              <ChevronDown className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground" />
              {cfopAberto && (
                <ul className="absolute z-10 mt-1 max-h-52 w-full overflow-auto rounded-lg border border-[#d7dbd8] bg-white py-1 shadow-lg">
                  <li>
                    <button type="button" className="w-full px-3 py-2 text-left text-sm text-[#5b625f] hover:bg-[#f4f5f4]" onClick={() => { mudar('cfop', ''); setBuscaCfop(''); setCfopAberto(false) }}>
                      Qualquer CFOP
                    </button>
                  </li>
                  {cfops.map((item) => (
                    <li key={item.codigo}>
                      <button type="button" className="w-full px-3 py-2 text-left text-sm hover:bg-[#f4f5f4]" onClick={() => { mudar('cfop', item.codigo); setBuscaCfop(''); setCfopAberto(false) }}>
                        {item.codigo} — {item.descricao}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Campo>
          <Campo label="Propriedade">
            <Selecao
              valor={rascunho.propriedadeId}
              placeholder="Selecione a propriedade"
              onChange={(valor) => mudar('propriedadeId', valor)}
              opcoes={propriedades.filter((item) => item.ativo !== false).map((item) => ({ value: item.id, label: item.nome }))}
            />
          </Campo>
          <Campo label="Produtor">
            <Selecao
              valor={rascunho.produtorId}
              placeholder="Selecione o destinatário"
              onChange={(valor) => mudar('produtorId', valor)}
              opcoes={produtores.filter((item) => item.ativo !== false).map((item) => ({ value: item.id, label: item.nome }))}
            />
          </Campo>
          <Campo label="Cliente/Fornecedor">
            <div className="relative">
              <button type="button" className={`${campoClasse} text-left ${nomesClientes.length ? 'text-foreground' : 'text-muted-foreground'}`} onClick={() => setClientesAbertos((aberto) => !aberto)}>
                {nomesClientes.length === 0 ? 'Selecione um ou mais emitentes' : nomesClientes.length === 1 ? nomesClientes[0] : `${nomesClientes.length} selecionados`}
              </button>
              <ChevronDown className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground" />
              {clientesAbertos && (
                <ul className="absolute z-10 mt-1 max-h-52 w-full overflow-auto rounded-lg border border-[#d7dbd8] bg-white py-1 shadow-lg">
                  {clientes.filter((item) => item.ativo !== false).map((item) => (
                    <li key={item.id}>
                      <label className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-[#f4f5f4]">
                        <input
                          type="checkbox"
                          checked={rascunho.clienteIds.includes(item.id)}
                          onChange={(event) => mudar('clienteIds', event.target.checked ? [...rascunho.clienteIds, item.id] : rascunho.clienteIds.filter((id) => id !== item.id))}
                          className="size-4 accent-[#1fa34a]"
                        />
                        {item.nome}
                      </label>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Campo>
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo label="Origem do documento">
              <Selecao
                valor={rascunho.origem}
                placeholder="Selecione a origem do documento"
                onChange={(valor) => mudar('origem', valor === 'contra' || valor === 'produtor' ? valor : '')}
                opcoes={[
                  { value: 'produtor', label: 'Emitida pelo produtor' },
                  { value: 'contra', label: 'Emitida contra o produtor' },
                ]}
              />
            </Campo>
            <Campo label="Conferência">
              <Selecao
                valor={rascunho.conferencia}
                placeholder="Selecione a situação da conferência"
                onChange={(valor) => mudar('conferencia', valor === 'pendente' || valor === 'conferida' ? valor : '')}
                opcoes={[
                  { value: 'pendente', label: 'Pendente' },
                  { value: 'conferida', label: 'Conferida' },
                ]}
              />
            </Campo>
          </div>
        </div>
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <button type="button" onClick={() => setRascunho(filtroVazio)} className="h-11 rounded-lg border border-[#d7dbd8] bg-[#f4f5f4] px-4 text-sm font-bold text-[#3c4240]">
            Limpar filtros
          </button>
          <div className="flex gap-2">
            <button type="button" onClick={() => onOpenChange(false)} className="h-11 rounded-lg border border-[#d7dbd8] bg-[#f4f5f4] px-4 text-sm font-bold text-[#3c4240]">
              Cancelar
            </button>
            <button type="button" onClick={() => onAplicar(rascunho)} className="h-11 rounded-lg bg-primary px-5 text-sm font-bold text-white">
              Filtrar
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

const campoClasse = 'h-11 w-full appearance-none rounded-lg border border-[#d7dbd8] bg-white px-3 pr-10 text-sm outline-none focus:border-primary'

function Campo({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-semibold text-[#1d201f]">{label}</span>
      {children}
    </label>
  )
}

function Selecao({
  valor,
  placeholder,
  opcoes,
  onChange,
}: {
  valor: string
  placeholder: string
  opcoes: { value: string; label: string }[]
  onChange: (valor: string) => void
}) {
  return (
    <span className="relative block">
      <select value={valor} onChange={(event) => onChange(event.target.value)} className={`${campoClasse} ${valor ? 'text-foreground' : 'text-muted-foreground'}`}>
        <option value="">{placeholder}</option>
        {opcoes.map((item) => (
          <option key={item.value} value={item.value}>{item.label}</option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground" />
    </span>
  )
}

function rotuloCfop(valor: string): string {
  const codigo = valor.replace(/\D/g, '')
  const item = ACERVO_CFOPS.find((cfop) => cfop.codigo === codigo)
  if (item && valor === item.codigo) return `${item.codigo} — ${item.descricao}`
  return valor
}

function semAcento(valor: string): string {
  return valor.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
}
