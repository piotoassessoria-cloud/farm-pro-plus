'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { CalendarDays, Filter, Search } from 'lucide-react'
import { digitosIe, ieDaNota, inscricoesDoProdutor } from '@/lib/ie-emitente'
import { buscarNotasContra, carregarNotasContraApi } from '@/lib/notas-contra'
import { formatBRL, situacaoDaNota } from '@/lib/invoices'
import {
  CAD_CLIENTES_KEY,
  CAD_PRODUTORES_KEY,
  CAD_PROPRIEDADES_KEY,
  clientes,
  clientesIniciais,
  loadCadastro,
  nomeCadastro,
  produtores,
  produtoresIniciais,
  propriedades,
  propriedadesIniciais,
  type NotaFiscalEmitida,
  type ProdutorCadastro,
} from '@/components/nota-fiscal/types'
import { consumirAvisoPosTransmissao, lerNotasEmitidas, sincronizarTotaisFiscaisNotas } from '@/components/nota-fiscal/transmitir'
import { cteParaInvoice, cteParaNotaStub, type CteApi } from '@/lib/cte/ui'
import { FiltrarNotasDialog, filtroAtivo, filtroVazio, passaFiltro, type FiltroNotas } from './filtrar-notas-dialog'
import { FiltrarPeriodoDialog, dentroDoPeriodo, periodoPadrao, rotuloPeriodo, type PeriodoFiltro } from './filtrar-periodo-dialog'
import { InvoicesTable, type LinhaNota } from './invoices-table'
import { Box } from '@/components/ui/box'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { BotaoExplicarRejeicaoIa } from '@/components/consultor-fiscal/botao-explicar-rejeicao-ia'
import { ImportKeysButton } from '@/components/import-keys-dialog'

const tabs = [
  { id: 'produtor', label: 'Notas emitidas pelo produtor' },
  { id: 'contra', label: 'Notas emitidas contra o produtor' },
] as const

export function InvoicesPanel() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const abaParam = searchParams.get('aba')
  const cteIdParam = searchParams.get('cteId')
  const deepLinkCteUsado = useRef(false)
  const [tab, setTab] = useState<(typeof tabs)[number]['id']>(() =>
    abaParam === 'cte' || cteIdParam ? 'contra' : 'produtor',
  )
  const [query, setQuery] = useState('')
  const [periodo, setPeriodo] = useState<PeriodoFiltro>(periodoPadrao)
  const [periodoAberto, setPeriodoAberto] = useState(false)
  const [filtro, setFiltro] = useState<FiltroNotas>(filtroVazio)
  const [filtroAberto, setFiltroAberto] = useState(false)
  const [emitenteFiltro, setEmitenteFiltro] = useState('todas')
  const [salvas, setSalvas] = useState<LinhaNota[]>([])
  const [contra, setContra] = useState<LinhaNota[]>([])
  const [buscandoContra, setBuscandoContra] = useState(false)
  const [avisoContra, setAvisoContra] = useState('')
  const [avisoErro, setAvisoErro] = useState(false)
  const [avisoPosTransmissao, setAvisoPosTransmissao] = useState('')
  const [produtoresCad, setProdutoresCad] = useState<ProdutorCadastro[]>([])
  const [agoraMs, setAgoraMs] = useState<number | undefined>(undefined)
  const [filtroModelo, setFiltroModelo] = useState<'todos' | '55' | '57'>(() =>
    abaParam === 'cte' || cteIdParam ? '57' : 'todos',
  )
  const [cteIdParaAbrir, setCteIdParaAbrir] = useState<string | null>(cteIdParam)

  async function carregarCtes(): Promise<{ emitidos: LinhaNota[]; tomados: LinhaNota[] }> {
    try {
      const res = await fetch('/api/cte', { cache: 'no-store' })
      const json = (await res.json()) as { ok?: boolean; ctes?: CteApi[] }
      if (!json.ok || !json.ctes) return { emitidos: [], tomados: [] }
      const emitidos: LinhaNota[] = []
      const tomados: LinhaNota[] = []
      for (const cte of json.ctes) {
        const linha: LinhaNota = {
          ...cteParaInvoice(cte),
          notaEmitida: cteParaNotaStub(cte),
        }
        if (cte.origem === 'EMITIDA') emitidos.push(linha)
        else tomados.push(linha)
      }
      return { emitidos, tomados }
    } catch {
      return { emitidos: [], tomados: [] }
    }
  }

  async function carregarContra() {
    try {
      const [lista, ctes] = await Promise.all([carregarNotasContraApi(), carregarCtes()])
      setContra([...ctes.tomados, ...lista])
    } catch {
      setContra([])
    }
  }

  async function carregarSalvas() {
    const nfe = lerNotasSalvas().map((linha) => ({
      ...linha,
      modeloDocumento: linha.modeloDocumento || ('55' as const),
    }))
    const ctes = await carregarCtes()
    setSalvas([...ctes.emitidos, ...nfe])
    setProdutoresCad(loadCadastro(CAD_PRODUTORES_KEY, produtoresIniciais))
    void carregarContra()
  }

  async function buscarContra() {
    setBuscandoContra(true)
    setAvisoErro(false)
    setAvisoContra('Buscando notas na SEFAZ...')
    const resultado = await buscarNotasContra()
    await carregarContra()
    setAvisoContra(resultado.mensagem)
    // Cooldown / 656 com NSU em dia = aviso informativo (verde), não erro vermelho.
    setAvisoErro(
      Boolean(resultado.erro) &&
        !resultado.bloqueado &&
        resultado.cStat !== 'COOLDOWN',
    )
    setBuscandoContra(false)
  }

  useEffect(() => {
    setAgoraMs(Date.now())
    void carregarSalvas()
    const texto = consumirAvisoPosTransmissao()
    if (texto) setAvisoPosTransmissao(texto)
    function atualizar() {
      void carregarSalvas()
    }
    window.addEventListener('farmpro:notas-atualizadas', atualizar)
    return () => window.removeEventListener('farmpro:notas-atualizadas', atualizar)
  }, [])

  useEffect(() => {
    if (abaParam === 'cte' || cteIdParam) {
      setTab('contra')
      setFiltroModelo('57')
      if (cteIdParam) setCteIdParaAbrir(cteIdParam)
    }
  }, [abaParam, cteIdParam])

  useEffect(() => {
    if (tab !== 'contra') return
    void carregarContra()
  }, [tab])

  function limparDeepLinkCte() {
    if (deepLinkCteUsado.current) return
    deepLinkCteUsado.current = true
    setCteIdParaAbrir(null)
    const path = typeof window !== 'undefined' ? window.location.pathname : '/notas'
    router.replace(path, { scroll: false })
  }

  const daAba = useMemo(() => (tab === 'contra' ? contra : salvas), [salvas, contra, tab])
  const opcoesEmitente = useMemo(() => opcoesDoFiltro(produtoresCad, salvas), [produtoresCad, salvas])
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    return daAba.filter((inv) => {
      const modelo = inv.modeloDocumento || '55'
      if (filtroModelo === '55' && modelo !== '55') return false
      if (filtroModelo === '57' && modelo !== '57') return false
      return (
        combinaEmitente(inv, emitenteFiltro, produtoresCad) &&
        passaFiltro(inv, filtro) &&
        dentroDoPeriodo(inv.dataIso, periodo, agoraMs) &&
        (!q ||
          [inv.cliente, inv.emitente, inv.documento, inv.ie, inv.propriedade, inv.percursoCte, inv.placaCte]
            .join(' ')
            .toLowerCase()
            .includes(q))
      )
    })
  }, [daAba, query, emitenteFiltro, filtro, periodo, agoraMs, produtoresCad, filtroModelo])
  const totais = useMemo(() => {
    const receitas = rows.filter((inv) => inv.tipo === 'receita').reduce((soma, inv) => soma + inv.valor, 0)
    const despesas = rows.filter((inv) => inv.tipo === 'despesa').reduce((soma, inv) => soma + inv.valor, 0)
    return { notas: rows.length, receitas, despesas, saldo: receitas - despesas }
  }, [rows])

  return (
    <Box className="min-w-0 overflow-hidden">
      <div
        role="tablist"
        aria-label="Origem das notas"
        className="flex overflow-x-auto overscroll-x-contain bg-secondary [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {tabs.map((t) => {
          const selected = tab === t.id
          return (
            <button
              key={t.id}
              role="tab"
              type="button"
              aria-selected={selected}
              onClick={() => {
                setTab(t.id)
                setFiltro((atual) => (atual.origem ? { ...atual, origem: t.id } : atual))
              }}
              className={`shrink-0 border-t-2 px-4 py-3 text-left text-xs font-bold transition-colors sm:px-5 sm:py-4 sm:text-base ${
                selected
                  ? 'border-primary bg-card text-primary-hover'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              }`}
            >
              <span className="sm:hidden">{t.id === 'produtor' ? 'Emitidas pelo produtor' : 'Emitidas contra o produtor'}</span>
              <span className="hidden sm:inline">{t.label}</span>
            </button>
          )
        })}
      </div>

      <div className="flex min-w-0 flex-col gap-3 p-3 sm:gap-4 sm:p-5">
        <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
          <label className="relative w-full min-w-0 sm:w-72">
            <span className="sr-only">Pesquisar por cliente, produtor, CPF ou IE</span>
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cliente, produtor, CPF ou IE"
              className="pl-10"
            />
          </label>
          <label className="relative w-full min-w-0 sm:w-80">
            <span className="sr-only">Emitente da nota</span>
            <select
              value={emitenteFiltro}
              onChange={(e) => setEmitenteFiltro(e.target.value)}
              className="h-11 w-full appearance-none rounded-lg border border-input bg-card pr-10 pl-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            >
              <option value="todas">Todas as notas do produtor</option>
              {gruposFiltro.map((grupo) => {
                const itens = opcoesEmitente.filter((item) => item.grupo === grupo)
                if (itens.length === 0) return null
                return (
                  <optgroup key={grupo} label={grupo}>
                    {itens.map((item) => (
                      <option key={item.value} value={item.value}>{item.label}</option>
                    ))}
                  </optgroup>
                )
              })}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:gap-3">
            <Button
              type="button"
              variant="secondary"
              aria-expanded={periodoAberto}
              onClick={() => setPeriodoAberto(true)}
              className="w-full sm:w-auto"
            >
              <CalendarDays className="size-4" aria-hidden="true" />
              <span className="truncate">{rotuloPeriodo(periodo)}</span>
            </Button>
            <Button
              type="button"
              variant={filtroAtivo(filtro) ? 'outline' : 'secondary'}
              aria-expanded={filtroAberto}
              onClick={() => setFiltroAberto(true)}
              className="w-full sm:w-auto"
            >
              <Filter className="size-4" aria-hidden="true" />
              Filtrar
            </Button>
          </div>
          <label className="relative w-full min-w-0 sm:w-56">
            <span className="sr-only">Tipo de documento</span>
            <select
              value={filtroModelo}
              onChange={(e) => setFiltroModelo(e.target.value as 'todos' | '55' | '57')}
              className="h-11 w-full appearance-none rounded-lg border border-input bg-card pr-10 pl-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            >
              <option value="todos">Todos os documentos</option>
              <option value="55">Somente NF-e (55)</option>
              <option value="57">Somente CT-e (57)</option>
            </select>
          </label>
          <div className="hidden sm:block">
            <ImportKeysButton />
          </div>
          {tab === 'contra' && (
            <Button type="button" onClick={() => void buscarContra()} disabled={buscandoContra} className="w-full sm:w-auto">
              {buscandoContra ? 'Buscando...' : 'Buscar na SEFAZ'}
            </Button>
          )}
        </div>
        {avisoPosTransmissao && (
          <div
            role="status"
            className="rounded-xl border border-primary/30 bg-accent px-4 py-3 text-sm font-medium text-accent-foreground"
          >
            <p>{avisoPosTransmissao}</p>
            {/rejeit|cStat|SEFAZ|denegad/i.test(avisoPosTransmissao) ? (
              <div className="mt-2">
                <BotaoExplicarRejeicaoIa motivo={avisoPosTransmissao} modulo="NFE" />
              </div>
            ) : null}
          </div>
        )}
        {tab === 'contra' && avisoContra && (
          <div
            role="status"
            className={`rounded-xl border px-4 py-3 text-sm font-medium ${
              avisoErro
                ? 'border-[#e7b2ac] bg-[#fdeceb] text-[#8a1f15]'
                : 'border-[#d7e8dc] bg-[#f0f8f2] text-[#1d201f]'
            }`}
          >
            <p>{avisoContra}</p>
            {avisoErro ? (
              <div className="mt-2">
                <BotaoExplicarRejeicaoIa motivo={avisoContra} modulo="NFE" />
              </div>
            ) : null}
          </div>
        )}

        <dl className="flex flex-wrap gap-x-4 gap-y-1 px-1 text-xs text-muted-foreground sm:text-sm">
          <Stat label="Notas" value={String(totais.notas)} />
          <Stat label="Receitas" value={formatBRL(totais.receitas)} />
          <Stat label="Despesas" value={formatBRL(totais.despesas)} />
          <Stat label="Saldo" value={formatBRL(totais.saldo)} />
        </dl>

        <InvoicesTable
          rows={rows}
          onChange={carregarSalvas}
          cteIdParaAbrir={cteIdParaAbrir}
          onCteDeepLinkConsumido={limparDeepLinkCte}
          vazio={
            tab === 'contra' && contra.length === 0
              ? 'Nenhuma compra ou despesa recebida da SEFAZ.'
              : undefined
          }
        />
        <FiltrarNotasDialog
          open={filtroAberto}
          filtro={filtro}
          onOpenChange={setFiltroAberto}
          onAplicar={(proximo) => {
            setFiltro(proximo)
            if (proximo.origem) setTab(proximo.origem)
            setFiltroAberto(false)
          }}
        />
        <FiltrarPeriodoDialog
          open={periodoAberto}
          periodo={periodo}
          onOpenChange={setPeriodoAberto}
          onAplicar={(proximo) => {
            setPeriodo(proximo)
            setPeriodoAberto(false)
          }}
        />
      </div>
    </Box>
  )
}

function lerNotasSalvas(): LinhaNota[] {
  if (typeof window === 'undefined') return []
  try {
    const notas = sincronizarTotaisFiscaisNotas(lerNotasEmitidas())
    const clientesCad = loadCadastro(CAD_CLIENTES_KEY, clientesIniciais)
    const produtoresCad = loadCadastro(CAD_PRODUTORES_KEY, produtoresIniciais)
    const propriedadesCad = loadCadastro(CAD_PROPRIEDADES_KEY, propriedadesIniciais)
    return notas.map((nota) => ({
      id: nota.id,
      dataEmissao: new Date(nota.dataEmissao).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' }),
      dataIso: nota.dataEmissao,
      serie: String(nota.serie),
      numero: String(nota.numeroNota),
      cliente: nomeCadastro(nota.clienteId, clientesCad, clientes),
      emitente: nomeCadastro(nota.produtorId, produtoresCad, produtores),
      documento: produtoresCad.find((item) => item.id === nota.produtorId)?.documento || '',
      ie: ieDaNota(nota, produtoresCad.find((item) => item.id === nota.produtorId), propriedadesCad.find((item) => item.id === nota.propriedadeId)),
      propriedade: nomeCadastro(nota.propriedadeId, propriedadesCad, propriedades),
      propriedadeId: nota.propriedadeId,
      clienteId: nota.clienteId,
      tipoDocumento: nota.tipoDocumento || (nota.finalidade === 'devolucao' ? 'devolucao' : nota.finalidade === 'complementar' ? 'venda' : nota.tipo === 'entrada' ? 'compra' : 'venda'),
      tipoOperacao: nota.tipo === 'entrada' ? 'entrada' : 'saida',
      cfops: cfopsDaNota(nota),
      valor: nota.total,
      tipo: 'receita',
      situacao: situacaoDaNota(nota.status, (nota.cartasCorrecao?.length || 0) > 0),
      transporte: null,
      origem: 'produtor',
      conferencia: nota.conferencia === 'conferida' ? 'conferida' : 'pendente',
      produtorId: nota.produtorId,
      notaEmitida: nota,
    }))
  } catch {
    return []
  }
}

const gruposFiltro = ['Em nome do produtor', 'CPF', 'Inscrição estadual'] as const

function opcoesDoFiltro(produtores: ProdutorCadastro[], notas: LinhaNota[]) {
  const vistas = new Set<string>()
  const saida: { grupo: (typeof gruposFiltro)[number]; value: string; label: string }[] = []
  function add(grupo: (typeof gruposFiltro)[number], value: string, label: string) {
    if (!value || vistas.has(value)) return
    vistas.add(value)
    saida.push({ grupo, value, label })
  }
  for (const produtor of produtores) {
    add('Em nome do produtor', `produtor:${produtor.id}`, produtor.nome)
    const documento = produtor.documento.replace(/\D/g, '')
    if (documento) add('CPF', `cpf:${documento}`, produtor.documento)
    for (const ie of inscricoesDoProdutor(produtor)) add('Inscrição estadual', `ie:${digitosIe(ie)}`, `${ie} — ${produtor.nome}`)
  }
  for (const nota of notas) {
    const documento = (nota.documento || '').replace(/\D/g, '')
    if (documento) add('CPF', `cpf:${documento}`, nota.documento || documento)
    const ie = digitosIe(nota.ie || '')
    if (ie) add('Inscrição estadual', `ie:${ie}`, `${nota.ie} — ${nota.emitente}`)
  }
  return saida
}

function cfopsDaNota(nota: NotaFiscalEmitida): string[] {
  const lista = [nota.naturezaId, ...nota.produtos.map((item) => item.cfop || '')]
  return [...new Set(lista.map((item) => item.replace(/\D/g, '')).filter((item) => item.length === 4))]
}

function combinaEmitente(nota: LinhaNota, filtro: string, produtoresCad: ProdutorCadastro[]): boolean {
  if (filtro === 'todas') return true
  const separador = filtro.indexOf(':')
  const tipo = filtro.slice(0, separador)
  const valor = filtro.slice(separador + 1)
  if (tipo === 'produtor') return (nota.produtorId || nota.notaEmitida?.produtorId) === valor
  if (tipo === 'cpf') {
    const docNota = (nota.documentoProdutor || '').replace(/\D/g, '')
    if (docNota === valor) return true
    // Co-proprietário / destinatário sem CPF na grade: mantém se o produtor vinculado bate
    const prodId = nota.produtorId || nota.notaEmitida?.produtorId || ''
    const prod = produtoresCad.find((p) => p.id === prodId)
    return Boolean(prod && prod.documento.replace(/\D/g, '') === valor)
  }
  if (tipo === 'ie') {
    const ieNota = digitosIe(nota.ieProdutor || '')
    if (ieNota && ieNota === valor) return true
    // IE ausente na NFe: não esconde — usa as IEs do produtor vinculado
    const prodId = nota.produtorId || nota.notaEmitida?.produtorId || ''
    const prod = produtoresCad.find((p) => p.id === prodId)
    if (!prod) return false
    return inscricoesDoProdutor(prod).some((ie) => digitosIe(ie) === valor)
  }
  return true
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-1">
      <dt>{label}:</dt>
      <dd className="font-bold text-foreground">{value}</dd>
    </div>
  )
}
