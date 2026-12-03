'use client'

import { useEffect, useState } from 'react'
import { ChevronDown, Info, Plus, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { BuscaMunicipio } from './busca-municipio'
import { loadCadastro, saveCadastro, type ClienteCadastro, type ProdutorCadastro } from './types'

const UFS = ['RO', 'AC', 'AM', 'RR', 'PA', 'AP', 'TO', 'MA', 'PI', 'CE', 'RN', 'PB', 'PE', 'AL', 'SE', 'BA', 'MG', 'ES', 'RJ', 'SP', 'PR', 'SC', 'RS', 'MS', 'MT', 'GO', 'DF']
const CAD_PROPRIETARIOS_KEY = 'cad_proprietarios_veiculo'

const TIPOS_RODADO = [
  { value: '01', label: 'Caminhão truck (3-4 eixos)' },
  { value: '02', label: 'Caminhão toco (2 eixos)' },
  { value: '03', label: 'Cavalo (2-3 eixos e acopla carroceria)' },
  { value: '04', label: 'VAN (2 eixos)' },
  { value: '05', label: 'Utilitários (2 eixos)' },
  { value: '06', label: 'Outros' },
]

const TIPOS_CARROCERIA = [
  { value: '00', label: 'Não aplicável' },
  { value: '01', label: 'Aberta' },
  { value: '02', label: 'Fechada/Baú' },
  { value: '03', label: 'Graneleira' },
  { value: '04', label: 'Porta container' },
  { value: '05', label: 'Sider' },
]

const INDICADORES_IE = [
  { value: '1', label: 'Contribuinte ICMS' },
  { value: '2', label: 'Contribuinte isento de inscrição' },
  { value: '9', label: 'Não contribuinte' },
]

const TIPOS_TAC = [
  { value: '0', label: 'TAC Agregado' },
  { value: '1', label: 'TAC Independente' },
  { value: '2', label: 'Outros' },
]

export type ProprietarioSalvo = {
  id: string
  nome: string
  documento: string
  indicadorIe: string
  inscricaoEstadual: string
  rntrc: string
  tpProp: string
  cidade: string
  telefone: string
  email: string
}

export type VeiculoCadastro = {
  id: string
  tipo: 'tracao' | 'reboque'
  placa: string
  uf: string
  taraKg: number
  capKg?: number
  tpRod: string
  tpCar: string
  proprietarioNome: string
  proprietarioDocumento: string
  proprietarioRntrc: string
  proprietarioTpProp: string
  proprietarioUf: string
  proprietarioIe: string
}

export function VeiculoDialog({
  tipo,
  inicial,
  produtores,
  clientes,
  onClose,
  onSalvar,
}: {
  tipo: 'tracao' | 'reboque'
  inicial?: VeiculoCadastro
  produtores: ProdutorCadastro[]
  clientes: ClienteCadastro[]
  onClose: () => void
  onSalvar: (item: VeiculoCadastro) => void | Promise<void>
}) {
  const [proprietarios, setProprietarios] = useState<ProprietarioSalvo[]>(() => loadCadastro(CAD_PROPRIETARIOS_KEY, []))
  const [placa, setPlaca] = useState(inicial?.placa || '')
  const [uf, setUf] = useState(inicial?.uf || '')
  const [donoId, setDonoId] = useState('')
  const [tpRod, setTpRod] = useState(inicial?.tpRod || '')
  const [tpCar, setTpCar] = useState(inicial?.tpCar || '')
  const [peso, setPeso] = useState(inicial?.taraKg ? String(inicial.taraKg).replace('.', ',') : '')
  const [capacidade, setCapacidade] = useState(inicial?.capKg ? String(inicial.capKg).replace('.', ',') : '')
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [lista, setLista] = useState<string | null>(null)
  const [etapaDono, setEtapaDono] = useState<'documento' | 'ficha' | null>(null)
  const [documentoNovo, setDocumentoNovo] = useState('')
  const titulo = `${inicial ? 'Editar' : 'Adicionar'} ${tipo === 'reboque' ? 'reboque' : 'veículo tração'}`
  const donos = opcoesDono(proprietarios, produtores, clientes)
  const dono = donos.find((item) => item.id === donoId)

  useEffect(() => {
    if (!inicial?.proprietarioDocumento || donoId) return
    const digitos = inicial.proprietarioDocumento.replace(/\D/g, '')
    const achado = donos.find((item) => item.documento.replace(/\D/g, '') === digitos)
    if (achado) setDonoId(achado.id)
  }, [inicial, donoId, donos])

  useEffect(() => {
    function tecla(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      if (lista) {
        setLista(null)
        return
      }
      if (etapaDono) {
        setEtapaDono(null)
        return
      }
      onClose()
    }
    function fora(event: MouseEvent) {
      const alvo = event.target as HTMLElement
      if (!alvo.closest('[data-busca]')) setLista(null)
    }
    document.addEventListener('keydown', tecla)
    document.addEventListener('mousedown', fora)
    return () => {
      document.removeEventListener('keydown', tecla)
      document.removeEventListener('mousedown', fora)
    }
  }, [lista, etapaDono, onClose])

  async function salvar() {
    if (salvando) return
    const placaLimpa = placa.replace(/[^a-zA-Z0-9]/g, '').toUpperCase()
    const taraKg = lerNumero(peso)
    const capKg = lerNumero(capacidade)
    if (placaLimpa.length !== 7) {
      setErro('A placa precisa ter 7 caracteres.')
      return
    }
    if (!uf) {
      setErro('Informe o estado do veículo.')
      return
    }
    if (!dono) {
      setErro('Selecione o proprietário do veículo.')
      return
    }
    if (tipo === 'tracao' && !tpRod) {
      setErro('Informe o tipo de rodado.')
      return
    }
    if (!(taraKg > 0)) {
      setErro('Informe o peso bruto total do veículo.')
      return
    }
    if (tipo === 'reboque' && (!(capKg > 0) || capKg > 999_999)) {
      setErro('Informe a capacidade de carga do reboque em quilos, até 999.999.')
      return
    }
    if (!tpCar) {
      setErro('Informe o tipo de carroceria.')
      return
    }
    setErro('')
    setSalvando(true)
    try {
      await onSalvar({
        // Sem id em cadastro novo — a API gera o UUID.
        id: inicial?.id || '',
        tipo,
        placa: placaLimpa,
        uf,
        taraKg,
        capKg: tipo === 'reboque' ? capKg : undefined,
        tpRod: tipo === 'tracao' ? tpRod : '00',
        tpCar,
        proprietarioNome: dono.nome,
        proprietarioDocumento: dono.documento,
        proprietarioRntrc: dono.rntrc,
        proprietarioTpProp: dono.tpProp || '2',
        proprietarioUf: dono.uf || uf,
        proprietarioIe: dono.ie,
      })
    } catch (error) {
      setErro(error instanceof Error ? error.message : 'Falha ao salvar veículo.')
    } finally {
      setSalvando(false)
    }
  }

  function guardarDono(item: ProprietarioSalvo) {
    const semEste = proprietarios.filter((atual) => atual.documento !== item.documento)
    const next = [item, ...semEste]
    setProprietarios(next)
    saveCadastro(CAD_PROPRIETARIOS_KEY, next)
    setDonoId(item.id)
    setEtapaDono(null)
    setDocumentoNovo('')
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      onMouseDown={() => {
        if (!salvando) onClose()
      }}
    >
      <div className="max-h-[90vh] w-full max-w-3xl overflow-auto rounded-2xl bg-white p-6 shadow-2xl" role="dialog" aria-label={titulo} onMouseDown={(event) => event.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-xl font-semibold">{titulo}</h3>
          <button
            type="button"
            aria-label="Fechar cadastro"
            onClick={() => {
              if (!salvando) onClose()
            }}
            className="rounded-sm opacity-70 hover:opacity-100"
          >
            <X className="size-4" />
          </button>
        </div>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <Campo label="Placa" required value={placa} onChange={(valor) => setPlaca(valor.toUpperCase())} />
          <Busca
            nome="uf"
            label="Estado"
            required
            placeholder=""
            aberto={lista === 'uf'}
            valor={uf}
            onAbrir={() => setLista('uf')}
            onEscolher={(valor) => { setUf(valor); setLista(null) }}
            onFechar={() => setLista(null)} opcoes={UFS.map((item) => ({ value: item, label: item }))}
          />
          <div className="sm:col-span-2">
            <span className="text-sm font-semibold">Registro na ANTT (proprietário do veículo)<span className="text-destructive"> *</span></span>
            <div className="mt-1.5 flex gap-2">
              <div className="min-w-0 flex-1">
                <Busca
                  nome="dono"
                  label=""
                  placeholder="Buscar nome, CPF ou CNPJ"
                  aberto={lista === 'dono'}
                  valor={dono ? `${dono.nome} - ${dono.documento}` : ''}
                  onAbrir={() => setLista('dono')}
                  onEscolher={(valor) => { setDonoId(valor); setLista(null) }}
                  onFechar={() => setLista(null)} opcoes={donos.map((item) => ({ value: item.id, label: `${item.nome} - ${item.documento}` }))}
                />
              </div>
              <button type="button" aria-label="Adicionar proprietário do veículo" onClick={() => { setErro(''); setEtapaDono('documento') }} className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg border border-[#e4e6e4] bg-white">
                <Plus className="size-4" />
              </button>
            </div>
          </div>
          {tipo === 'tracao' && (
            <Busca
              nome="rodado"
              label="Tipo de rodado"
              required
              aberto={lista === 'rodado'}
              valor={TIPOS_RODADO.find((item) => item.value === tpRod)?.label || ''}
              onAbrir={() => setLista('rodado')}
              onEscolher={(valor) => { setTpRod(valor); setLista(null) }}
              onFechar={() => setLista(null)} opcoes={TIPOS_RODADO}
            />
          )}
          <CampoPeso value={peso} onChange={setPeso} />
          {tipo === 'reboque' && (
            <CampoPeso
              label="Capacidade de carga"
              dica="Capacidade máxima de carga do reboque, em quilos. A SEFAZ exige esse valor separado do peso do próprio veículo."
              value={capacidade}
              onChange={setCapacidade}
            />
          )}
          <Busca
            nome="carroceria"
            label="Tipo de carroceria"
            required
            aberto={lista === 'carroceria'}
            valor={TIPOS_CARROCERIA.find((item) => item.value === tpCar)?.label || ''}
            onAbrir={() => setLista('carroceria')}
            onEscolher={(valor) => { setTpCar(valor); setLista(null) }}
            onFechar={() => setLista(null)} opcoes={TIPOS_CARROCERIA}
          />
        </div>
        {erro && <p className="mt-3 text-sm font-medium text-[#8a1f15]">{erro}</p>}
        <div className="mt-6 flex justify-end gap-3">
          <Button type="button" variant="secondary" onClick={onClose} disabled={salvando}>Cancelar</Button>
          <Button type="button" onClick={() => void salvar()} disabled={salvando}>
            {salvando ? 'Salvando…' : 'Salvar'}
          </Button>
        </div>
      </div>
      {etapaDono === 'documento' && (
        <DocumentoDono
          onClose={() => setEtapaDono(null)}
          onConfirm={(documento) => { setDocumentoNovo(documento); setEtapaDono('ficha') }}
        />
      )}
      {etapaDono === 'ficha' && (
        <FichaDono
          documento={documentoNovo}
          existente={proprietarios.find((item) => item.documento === documentoNovo)}
          onClose={() => setEtapaDono(null)}
          onAdd={guardarDono}
        />
      )}
    </div>
  )
}

function DocumentoDono({ onClose, onConfirm }: { onClose: () => void; onConfirm: (documento: string) => void }) {
  const [valor, setValor] = useState('')
  const [erro, setErro] = useState('')

  function confirmar() {
    const documento = valor.replace(/\D/g, '')
    if (documento.length !== 11 && documento.length !== 14) {
      setErro('Informe um CPF com 11 dígitos ou um CNPJ com 14.')
      return
    }
    onConfirm(documento)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" onMouseDown={onClose}>
      <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl" role="dialog" aria-label="Adicionar proprietário do veículo" onMouseDown={(event) => event.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-lg font-semibold">Adicionar proprietário do veículo</h3>
          <button type="button" aria-label="Fechar proprietário" onClick={onClose}><X className="size-4" /></button>
        </div>
        <p className="mt-3 text-sm text-[#5b625f]">Informe o CPF ou CNPJ para cadastrar como proprietário do veículo.</p>
        <Campo label="CPF/CNPJ" required value={valor} onChange={setValor} />
        {erro && <p className="mt-3 text-sm font-medium text-[#8a1f15]">{erro}</p>}
        <div className="mt-6 flex justify-end gap-3">
          <Button type="button" variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="button" onClick={confirmar}>Confirmar</Button>
        </div>
      </div>
    </div>
  )
}

function FichaDono({
  documento,
  existente,
  onClose,
  onAdd,
}: {
  documento: string
  existente?: ProprietarioSalvo
  onClose: () => void
  onAdd: (item: ProprietarioSalvo) => void
}) {
  const [nome, setNome] = useState(existente?.nome || '')
  const [indicadorIe, setIndicadorIe] = useState(existente?.indicadorIe || '')
  const [ie, setIe] = useState(existente?.inscricaoEstadual || '')
  const [rntrc, setRntrc] = useState(existente?.rntrc || '')
  const [tpProp, setTpProp] = useState(existente?.tpProp || '')
  const [cidade, setCidade] = useState(existente?.cidade || '')
  const [contato, setContato] = useState(Boolean(existente?.telefone || existente?.email))
  const [telefone, setTelefone] = useState(existente?.telefone || '')
  const [email, setEmail] = useState(existente?.email || '')
  const [aviso, setAviso] = useState('')
  const [erro, setErro] = useState('')
  const [lista, setLista] = useState<string | null>(null)

  useEffect(() => {
    function tecla(event: KeyboardEvent) {
      if (event.key !== 'Escape' || !lista) return
      event.stopImmediatePropagation()
      setLista(null)
    }
    function fora(event: MouseEvent) {
      const alvo = event.target as HTMLElement
      if (!alvo.closest('[data-busca]')) setLista(null)
    }
    document.addEventListener('keydown', tecla, true)
    document.addEventListener('mousedown', fora)
    return () => {
      document.removeEventListener('keydown', tecla, true)
      document.removeEventListener('mousedown', fora)
    }
  }, [lista])

  function adicionar() {
    if (nome.trim().length < 2) {
      setErro('Informe o nome completo.')
      return
    }
    if (!indicadorIe) {
      setErro('Informe o indicador de inscrição estadual.')
      return
    }
    if (indicadorIe === '1' && ie.replace(/\D/g, '').length < 2) {
      setErro('Informe a inscrição estadual do contribuinte.')
      return
    }
    if (!tpProp) {
      setErro('Informe o tipo de transporte autônomo de cargas.')
      return
    }
    const partes = cidade.split('|')
    if (!partes[0] || !partes[1]) {
      setErro('Informe a cidade e a UF.')
      return
    }
    onAdd({
      id: existente?.id || crypto.randomUUID(),
      nome: nome.trim(),
      documento,
      indicadorIe,
      inscricaoEstadual: indicadorIe === '2' ? 'ISENTO' : indicadorIe === '1' ? ie.replace(/\D/g, '') : '',
      rntrc: rntrc.replace(/\D/g, ''),
      tpProp,
      cidade,
      telefone: contato ? telefone : '',
      email: contato ? email : '',
    })
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" onMouseDown={onClose}>
      <div className="max-h-[90vh] w-full max-w-3xl overflow-auto rounded-2xl bg-white p-6 shadow-2xl" role="dialog" aria-label="Adicionar proprietário do veículo" onMouseDown={(event) => event.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-xl font-semibold">Adicionar proprietário do veículo</h3>
          <button type="button" aria-label="Fechar proprietário" onClick={onClose}><X className="size-4" /></button>
        </div>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <Campo label={documento.length === 14 ? 'CNPJ' : 'CPF'} required value={formatarDocumento(documento)} readOnly />
          <Campo label="Nome completo" required value={nome} onChange={setNome} />
          <div className="sm:col-span-2">
            <Busca nome="ie" label="Indicador de Inscrição Estadual" required aberto={lista === 'ie'} valor={INDICADORES_IE.find((item) => item.value === indicadorIe)?.label || ''} onAbrir={() => setLista('ie')} onEscolher={(valor) => { setIndicadorIe(valor); setLista(null) }} onFechar={() => setLista(null)} opcoes={INDICADORES_IE} />
          </div>
          {indicadorIe === '1' && (
            <div className="sm:col-span-2">
              <Campo label="Inscrição estadual" required value={ie} onChange={setIe} />
            </div>
          )}
          <div className="sm:col-span-2">
            <span className="text-sm font-semibold">RNTRC (ANTT)</span>
            <div className="mt-1.5 flex gap-2">
              <input value={rntrc} onChange={(event) => setRntrc(event.target.value)} className="h-11 min-w-0 flex-1 rounded-lg border border-[#e4e6e4] px-3 text-sm outline-none" />
              <button type="button" onClick={() => setAviso('A consulta do RNTRC na ANTT ainda não está disponível. Informe o número do registro.')} className="h-11 shrink-0 rounded-lg border border-[#1fa34a] px-4 text-sm font-semibold text-primary">
                Consultar RNTRC
              </button>
            </div>
          </div>
          <div className="sm:col-span-2">
            <Busca nome="tac" label="TAC - Transporte autônomo de cargas" required aberto={lista === 'tac'} valor={TIPOS_TAC.find((item) => item.value === tpProp)?.label || ''} onAbrir={() => setLista('tac')} onEscolher={(valor) => { setTpProp(valor); setLista(null) }} onFechar={() => setLista(null)} opcoes={TIPOS_TAC} />
          </div>
          <div className="sm:col-span-2">
            <BuscaMunicipio label="Cidade/UF" value={cidade} onChange={setCidade} />
          </div>
        </div>
        <button type="button" role="switch" aria-checked={contato} onClick={() => setContato((atual) => !atual)} className="mt-5 flex items-center gap-3 text-sm font-semibold">
          <span className={`relative h-6 w-11 rounded-full ${contato ? 'bg-primary' : 'bg-[#d5dbd7]'}`}>
            <span className={`absolute top-0.5 size-5 rounded-full bg-white ${contato ? 'left-5' : 'left-0.5'}`} />
          </span>
          Informar contato
        </button>
        {contato && (
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Campo label="Telefone" value={telefone} onChange={setTelefone} />
            <Campo label="E-mail" value={email} onChange={setEmail} />
          </div>
        )}
        {aviso && <p className="mt-3 text-sm text-[#5b625f]">{aviso}</p>}
        {erro && <p className="mt-3 text-sm font-medium text-[#8a1f15]">{erro}</p>}
        <div className="mt-6 flex justify-end gap-3">
          <Button type="button" variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="button" onClick={adicionar}>Adicionar</Button>
        </div>
      </div>
    </div>
  )
}

function Busca({
  nome,
  label,
  required,
  placeholder,
  aberto,
  valor,
  onAbrir,
  onEscolher,
  onFechar,
  opcoes,
}: {
  nome: string
  label?: string
  required?: boolean
  placeholder?: string
  aberto: boolean
  valor: string
  onAbrir: () => void
  onEscolher: (valor: string) => void
  onFechar: () => void
  opcoes: { value: string; label: string }[]
}) {
  const [busca, setBusca] = useState('')
  const texto = semAcento(busca)
  const digitos = busca.replace(/\D/g, '')
  const visiveis = !aberto || !texto
    ? opcoes
    : opcoes.filter((item) => semAcento(item.label).includes(texto) || (digitos.length > 0 && item.label.replace(/\D/g, '').includes(digitos)))

  return (
    <label className={`block text-sm font-semibold ${aberto ? 'relative z-30' : ''}`} data-busca={nome}>
      {label ? <span>{label}{required ? <span className="text-destructive"> *</span> : null}</span> : null}
      <span className={`relative flex h-11 items-center rounded-lg border bg-white ${label ? 'mt-1.5' : ''} ${aberto ? 'border-[#1fa34a]' : 'border-[#e4e6e4]'}`}>
        <input
          value={aberto ? busca : valor}
          placeholder={placeholder}
          onFocus={() => { setBusca(''); onAbrir() }}
          onClick={() => { setBusca(''); onAbrir() }}
          onChange={(event) => { setBusca(event.target.value); onAbrir() }}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && aberto) {
              event.stopPropagation()
              onFechar()
            }
          }}
          className="h-full min-w-0 flex-1 rounded-lg bg-transparent px-3 text-sm font-normal outline-none"
        />
        <ChevronDown className="mr-3 size-4 shrink-0 text-[#5b625f]" />
        {aberto && (
          <span data-lista-aberta="true" className="absolute top-full right-0 left-0 z-30 mt-1 max-h-60 overflow-auto rounded-lg border border-[#e4e6e4] bg-white py-1 shadow-lg">
            {visiveis.length === 0 ? <span className="block px-3 py-2 text-sm font-normal text-[#5b625f]">Nenhum resultado.</span> : visiveis.map((item) => (
              <button key={item.value} type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => onEscolher(item.value)} className="block w-full px-3 py-2 text-left text-sm font-normal hover:bg-[#f4f5f4]">
                {item.label}
              </button>
            ))}
          </span>
        )}
      </span>
    </label>
  )
}

function Campo({ label, value, onChange, required, readOnly }: { label: string; value: string; onChange?: (valor: string) => void; required?: boolean; readOnly?: boolean }) {
  return (
    <label className="block text-sm font-semibold">
      <span>{label}</span>
      {required ? <span className="text-destructive"> *</span> : null}
      <input readOnly={readOnly} value={value} onChange={(event) => onChange?.(event.target.value)} className={`mt-1.5 h-11 w-full rounded-lg border border-[#e4e6e4] px-3 text-sm font-normal outline-none ${readOnly ? 'bg-[#f4f5f4] text-[#5b625f]' : 'bg-white'}`} />
    </label>
  )
}

function CampoPeso({
  value,
  onChange,
  label = 'Peso bruto total do veículo',
  dica = 'Informe o peso do próprio veículo, acrescido de todos os equipamentos. Este valor está presente no documento do DAER e também em uma placa identificada dentro do veículo',
}: {
  value: string
  onChange: (valor: string) => void
  label?: string
  dica?: string
}) {
  return (
    <label className="block text-sm font-semibold">
      <span className="inline-flex items-center gap-1">
        {label}
        <span className="text-destructive">*</span>
        <span className="group relative">
          <Info className="size-3.5 text-[#8b938f]" aria-label={label} />
          <span className="pointer-events-none absolute bottom-full left-1/2 z-30 mb-2 hidden w-64 -translate-x-1/2 rounded-md bg-[#3a3f3d] px-3 py-2 text-xs font-normal text-white group-hover:block">
            {dica}
          </span>
        </span>
      </span>
      <span className="mt-1.5 flex h-11 overflow-hidden rounded-lg border border-[#e4e6e4] bg-white focus-within:border-[#1fa34a]">
        <input value={value} onChange={(event) => onChange(event.target.value)} className="min-w-0 flex-1 px-3 text-sm font-normal outline-none" />
        <span className="flex items-center px-3 text-sm font-normal text-[#5b625f]">kg</span>
      </span>
    </label>
  )
}

function opcoesDono(proprietarios: ProprietarioSalvo[], produtores: ProdutorCadastro[], clientes: ClienteCadastro[]) {
  const lista = [
    ...proprietarios.map((item) => ({ id: item.id, nome: item.nome, documento: item.documento, rntrc: item.rntrc, tpProp: item.tpProp, uf: item.cidade.split('|')[1] || '', ie: item.inscricaoEstadual })),
    ...produtores.map((item) => ({ id: `produtor:${item.id}`, nome: item.nome, documento: item.documento.replace(/\D/g, ''), rntrc: '', tpProp: '2', uf: item.uf || '', ie: item.inscricaoEstadual.replace(/\D/g, '') })),
    ...clientes.map((item) => ({ id: `cliente:${item.id}`, nome: item.nome, documento: item.documento.replace(/\D/g, ''), rntrc: '', tpProp: '2', uf: ufDe(item.municipioUf), ie: item.inscricaoEstadual.replace(/\D/g, '') })),
  ]
  const vistos = new Set<string>()
  return lista.filter((item) => {
    const chave = item.documento.replace(/\D/g, '')
    if (!chave || vistos.has(chave)) return false
    vistos.add(chave)
    return true
  })
}

function ufDe(valor: string) {
  const barra = valor.lastIndexOf('/')
  const uf = (barra < 0 ? valor : valor.slice(barra + 1)).trim().toUpperCase()
  return uf.length === 2 ? uf : ''
}

function formatarDocumento(valor: string) {
  const digitos = valor.replace(/\D/g, '')
  if (digitos.length === 11) return digitos.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
  if (digitos.length === 14) return digitos.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5')
  return valor
}

function semAcento(valor: string) {
  return valor.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
}

function lerNumero(valor: string) {
  const numero = Number(valor.trim().replace(/\./g, '').replace(',', '.'))
  return Number.isFinite(numero) ? numero : 0
}
