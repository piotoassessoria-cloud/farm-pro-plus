'use client'

import { useEffect, useRef, useState } from 'react'
import { CalendarDays, ChevronDown } from 'lucide-react'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'

const PRESETS = [
  { id: '30d', label: 'Últimos 30 dias' },
  { id: '3m', label: 'Últimos 3 meses' },
  { id: '6m', label: 'Últimos 6 meses' },
  { id: '12m', label: 'Últimos 12 meses' },
] as const

const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'] as const

export type PresetPeriodo = (typeof PRESETS)[number]['id']

export type PeriodoFiltro =
  | { tipo: 'preset'; valor: PresetPeriodo }
  | { tipo: 'meses'; ano: number; meses: number[] }
  | { tipo: 'personalizado'; de: string; ate: string }

export const periodoPadrao: PeriodoFiltro = { tipo: 'preset', valor: '12m' }

export function rotuloPeriodo(periodo: PeriodoFiltro): string {
  if (periodo.tipo === 'preset') return PRESETS.find((item) => item.id === periodo.valor)?.label || 'Período'
  if (periodo.tipo === 'meses') {
    if (periodo.meses.length === 0) return `Ano ${periodo.ano}`
    if (periodo.meses.length === 1) return `${MESES[periodo.meses[0] - 1]}/${periodo.ano}`
    if (periodo.meses.length <= 3) return `${periodo.meses.map((mes) => MESES[mes - 1]).join(', ')}/${periodo.ano}`
    return `${periodo.meses.length} meses/${periodo.ano}`
  }
  if (periodo.de && periodo.ate) return `${formatarData(periodo.de)} – ${formatarData(periodo.ate)}`
  if (periodo.de) return `A partir de ${formatarData(periodo.de)}`
  if (periodo.ate) return `Até ${formatarData(periodo.ate)}`
  return 'Período personalizado'
}

export function dentroDoPeriodo(iso: string | undefined, periodo: PeriodoFiltro, agoraMs?: number): boolean {
  if (!iso) return true
  const data = new Date(iso)
  if (Number.isNaN(data.getTime())) return true

  if (periodo.tipo === 'preset') {
    // Sem "agora" (pré-hidratação) não corta por preset — evita new Date() no prerender.
    if (agoraMs == null) return true
    const limite = new Date(agoraMs)
    if (periodo.valor === '30d') limite.setDate(limite.getDate() - 30)
    else if (periodo.valor === '3m') limite.setMonth(limite.getMonth() - 3)
    else if (periodo.valor === '6m') limite.setMonth(limite.getMonth() - 6)
    else limite.setMonth(limite.getMonth() - 12)
    return data >= limite
  }

  if (periodo.tipo === 'meses') {
    if (periodo.meses.length === 0) return data.getFullYear() === periodo.ano
    return data.getFullYear() === periodo.ano && periodo.meses.includes(data.getMonth() + 1)
  }

  if (periodo.de) {
    const inicio = new Date(`${periodo.de}T00:00:00`)
    if (!Number.isNaN(inicio.getTime()) && data < inicio) return false
  }
  if (periodo.ate) {
    const fim = new Date(`${periodo.ate}T23:59:59.999`)
    if (!Number.isNaN(fim.getTime()) && data > fim) return false
  }
  return true
}

export function FiltrarPeriodoDialog({
  open,
  periodo,
  onOpenChange,
  onAplicar,
}: {
  open: boolean
  periodo: PeriodoFiltro
  onOpenChange: (aberto: boolean) => void
  onAplicar: (periodo: PeriodoFiltro) => void
}) {
  const [aba, setAba] = useState<'rapido' | 'personalizado'>('rapido')
  const [preset, setPreset] = useState<PresetPeriodo>('12m')
  const [ano, setAno] = useState(0)
  const [meses, setMeses] = useState<number[]>([])
  const [de, setDe] = useState('')
  const [ate, setAte] = useState('')
  const [erroPersonalizado, setErroPersonalizado] = useState('')
  const [presetAberto, setPresetAberto] = useState(false)

  useEffect(() => {
    if (!open) return
    const anoAtual = new Date().getFullYear()
    setPresetAberto(false)
    setErroPersonalizado('')
    if (periodo.tipo === 'preset') {
      setAba('rapido')
      setPreset(periodo.valor)
      setMeses([])
      setAno(anoAtual)
      setDe('')
      setAte('')
      return
    }
    if (periodo.tipo === 'meses') {
      setAba('rapido')
      setPreset('12m')
      setAno(periodo.ano)
      setMeses([...periodo.meses].sort((a, b) => a - b))
      setDe('')
      setAte('')
      return
    }
    setAba('personalizado')
    setDe(isoParaBr(periodo.de))
    setAte(isoParaBr(periodo.ate))
    setMeses([])
    setAno(anoAtual)
    setPreset('12m')
  }, [open, periodo])

  useEffect(() => {
    if (!open) return
    function tecla(event: KeyboardEvent) {
      if (event.key === 'Escape') onOpenChange(false)
    }
    document.addEventListener('keydown', tecla)
    return () => document.removeEventListener('keydown', tecla)
  }, [open, onOpenChange])

  function alternarMes(mes: number) {
    setMeses((atual) => (atual.includes(mes) ? atual.filter((item) => item !== mes) : [...atual, mes].sort((a, b) => a - b)))
  }

  function aplicar() {
    if (aba === 'personalizado') {
      const inicio = brParaIso(de)
      const fim = brParaIso(ate)
      if (!inicio || !fim) {
        setErroPersonalizado('Informe a data inicial e a data final.')
        return
      }
      if (inicio > fim) {
        setErroPersonalizado('A data inicial precisa ser anterior à data final.')
        return
      }
      setErroPersonalizado('')
      onAplicar({ tipo: 'personalizado', de: inicio, ate: fim })
      return
    }
    setErroPersonalizado('')
    if (meses.length > 0) {
      onAplicar({ tipo: 'meses', ano, meses: [...meses] })
      return
    }
    onAplicar({ tipo: 'preset', valor: preset })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto" style={{ maxWidth: '34rem' }}>
        <DialogTitle className="text-2xl font-bold">Filtrar por período</DialogTitle>

        <div className="mt-5 grid grid-cols-2 overflow-hidden rounded-lg border border-[#d7dbd8]">
          <button
            type="button"
            onClick={() => { setAba('rapido'); setErroPersonalizado('') }}
            className={`h-11 text-sm font-bold ${aba === 'rapido' ? 'bg-primary text-white' : 'bg-white text-[#5b625f]'}`}
          >
            Filtro rápido
          </button>
          <button
            type="button"
            onClick={() => { setAba('personalizado'); setErroPersonalizado('') }}
            className={`h-11 text-sm font-bold ${aba === 'personalizado' ? 'bg-primary text-white' : 'bg-white text-[#5b625f]'}`}
          >
            Filtro personalizado
          </button>
        </div>

        {aba === 'rapido' ? (
          <div className="mt-5 space-y-4">
            <div className="relative">
              <button
                type="button"
                onClick={() => setPresetAberto((aberto) => !aberto)}
                className="flex h-11 w-full items-center justify-between rounded-lg bg-primary px-4 text-sm font-bold text-white"
              >
                {meses.length > 0 ? rotuloPeriodo({ tipo: 'meses', ano, meses }) : PRESETS.find((item) => item.id === preset)?.label}
                <ChevronDown className="size-4" />
              </button>
              {presetAberto && (
                <ul className="absolute z-10 mt-1 w-full overflow-hidden rounded-lg border border-[#d7dbd8] bg-white py-1 shadow-lg">
                  {PRESETS.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        className="w-full px-4 py-2.5 text-left text-sm hover:bg-[#f4f5f4]"
                        onClick={() => {
                          setPreset(item.id)
                          setMeses([])
                          setPresetAberto(false)
                        }}
                      >
                        {item.label}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-semibold text-[#1d201f]">Meses de {ano}</span>
              <div className="flex gap-1">
                <button type="button" className="h-9 rounded-lg border border-[#d7dbd8] px-3 text-sm font-bold text-[#3c4240]" onClick={() => setAno((atual) => atual - 1)}>
                  ←
                </button>
                <button type="button" className="h-9 rounded-lg border border-[#d7dbd8] px-3 text-sm font-bold text-[#3c4240]" onClick={() => setAno((atual) => atual + 1)}>
                  →
                </button>
              </div>
            </div>

            <div className="grid grid-cols-6 gap-2">
              {MESES.map((nome, indice) => {
                const mes = indice + 1
                const ativo = meses.includes(mes)
                return (
                  <button
                    key={nome}
                    type="button"
                    onClick={() => alternarMes(mes)}
                    className={`h-11 rounded-lg text-sm font-bold ${ativo ? 'bg-primary text-white' : 'bg-[#f4f5f4] text-[#3c4240]'}`}
                  >
                    {nome}
                  </button>
                )
              })}
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-3">
            <div className="grid gap-4 sm:grid-cols-2">
              <CampoData label="Data inicial" valor={de} onChange={(valor) => { setDe(valor); setErroPersonalizado('') }} />
              <CampoData label="Data final" valor={ate} onChange={(valor) => { setAte(valor); setErroPersonalizado('') }} />
            </div>
            {erroPersonalizado && <p className="text-sm font-medium text-[#c62828]">{erroPersonalizado}</p>}
          </div>
        )}

        <div className="mt-6 flex justify-end gap-2">
          <button type="button" onClick={() => onOpenChange(false)} className="h-11 rounded-lg border border-[#d7dbd8] bg-[#f4f5f4] px-4 text-sm font-bold text-[#3c4240]">
            Cancelar
          </button>
          <button type="button" onClick={aplicar} className="h-11 rounded-lg bg-primary px-5 text-sm font-bold text-white">
            Filtrar
          </button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

const campoClasse = 'h-11 w-full rounded-lg border border-[#d7dbd8] bg-white px-3 pr-10 text-sm outline-none focus:border-primary'

function CampoData({ label, valor, onChange }: { label: string; valor: string; onChange: (valor: string) => void }) {
  const nativo = useRef<HTMLInputElement>(null)
  const iso = brParaIso(valor)

  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-semibold text-[#1d201f]">
        {label} <span className="text-[#e53935]">*</span>
      </span>
      <span className="relative block">
        <input
          type="text"
          inputMode="numeric"
          value={valor}
          onChange={(event) => onChange(mascaraData(event.target.value))}
          placeholder="DD/MM/AAAA"
          className={campoClasse}
        />
        <button
          type="button"
          tabIndex={-1}
          aria-label={`Abrir calendário de ${label.toLowerCase()}`}
          onClick={() => {
            const campo = nativo.current
            if (!campo) return
            if (typeof campo.showPicker === 'function') campo.showPicker()
            else campo.click()
          }}
          className="absolute top-1/2 right-3 -translate-y-1/2 text-muted-foreground"
        >
          <CalendarDays className="size-4" />
        </button>
        <input
          ref={nativo}
          type="date"
          value={iso || ''}
          onChange={(event) => onChange(isoParaBr(event.target.value))}
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
        />
      </span>
    </label>
  )
}

function mascaraData(valor: string): string {
  const digitos = valor.replace(/\D/g, '').slice(0, 8)
  if (digitos.length <= 2) return digitos
  if (digitos.length <= 4) return `${digitos.slice(0, 2)}/${digitos.slice(2)}`
  return `${digitos.slice(0, 2)}/${digitos.slice(2, 4)}/${digitos.slice(4)}`
}

function brParaIso(valor: string): string {
  const partes = valor.match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
  if (!partes) return ''
  const dia = Number(partes[1])
  const mes = Number(partes[2])
  const ano = Number(partes[3])
  const data = new Date(ano, mes - 1, dia)
  if (data.getFullYear() !== ano || data.getMonth() !== mes - 1 || data.getDate() !== dia) return ''
  return `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`
}

function isoParaBr(iso: string): string {
  const [ano, mes, dia] = iso.split('-')
  if (!ano || !mes || !dia) return ''
  return `${dia}/${mes}/${ano}`
}

function formatarData(iso: string): string {
  return isoParaBr(iso) || iso
}
