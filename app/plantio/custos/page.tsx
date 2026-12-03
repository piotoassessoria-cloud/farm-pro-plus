'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { Loader2 } from 'lucide-react'
import { PageShell, Panel, Toast } from '@/components/cadastro-ui'
import { InputDataBR, KpiCard, KpiGrid, PageHeader } from '@/components/padrao'
import { PlantioSubnav } from '@/components/plantio/plantio-subnav'
import { formatBRL, formatNumeroBr } from '@/lib/plantio'
import { mensagemDePayload, mensagemErroCatch, mensagemErroResposta } from '@/lib/api-cliente'

type Opt = { id: string; nome: string }
type CentroOpt = { id: string; nome: string; codigo: string; tipo: string; ativo: boolean }

type QuebraCentro = {
  centroCustoId: string | null
  codigo: string | null
  nome: string
  valor: number
  percentual: number
  custoPorHa: number | null
  qtd: number
}

type ExtratoLinha = {
  id: string
  fonte: string
  descricao: string
  valor: number
  data: string
  centroNome: string
  categoria: string
  propriedadeNome: string
  safraNome: string
  operacional: boolean
}

type Dashboard = {
  receitaTotal: number
  custoTotal: number
  resultadoLiquido: number
  areaHa: number
  volumeSacas: number
  custoPorHa: number | null
  custoPorSaca: number | null
  comprasEstoque: number
  porCentro: QuebraCentro[]
  extrato: ExtratoLinha[]
}

const vazio: Dashboard = {
  receitaTotal: 0,
  custoTotal: 0,
  resultadoLiquido: 0,
  areaHa: 0,
  volumeSacas: 0,
  custoPorHa: null,
  custoPorSaca: null,
  comprasEstoque: 0,
  porCentro: [],
  extrato: [],
}

function rotuloFonte(fonte: string) {
  if (fonte === 'INSUMO_APLICADO') return 'Insumo aplicado'
  if (fonte === 'FINANCEIRO') return 'Financeiro'
  if (fonte === 'COMPRA_ESTOQUE') return 'Compra / estoque'
  if (fonte === 'RECEITA') return 'Receita'
  if (fonte === 'FRETE_INTERNO') return 'Frete interno'
  return fonte
}

function fmtData(iso: string) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('pt-BR')
}

export default function CustosResultadoFazendaPage() {
  const [dashboard, setDashboard] = useState<Dashboard>(vazio)
  const [propriedades, setPropriedades] = useState<Opt[]>([])
  const [safras, setSafras] = useState<Opt[]>([])
  const [centros, setCentros] = useState<CentroOpt[]>([])
  const [propriedadeId, setPropriedadeId] = useState('')
  const [safraId, setSafraId] = useState('')
  const [centroCustoId, setCentroCustoId] = useState('')
  const [de, setDe] = useState('')
  const [ate, setAte] = useState('')
  const [carregando, setCarregando] = useState(true)
  const [toast, setToast] = useState({ text: '', tick: 0 })

  const avisar = useCallback((text: string) => setToast({ text, tick: Date.now() }), [])

  const carregarFiltros = useCallback(async () => {
    const [resProp, resSafra, resCentros] = await Promise.all([
      fetch('/api/cadastros/propriedades', { cache: 'no-store' }),
      fetch('/api/plantio/safras', { cache: 'no-store' }),
      fetch('/api/cadastros/centros-custo?tipo=FAZENDA&ativos=1', { cache: 'no-store' }),
    ])
    if (resProp.ok) {
      const json = (await resProp.json()) as unknown
      const lista = Array.isArray(json) ? json : ((json as { itens?: Opt[] }).itens || [])
      setPropriedades(lista.map((p: Opt) => ({ id: p.id, nome: p.nome })))
    }
    if (resSafra.ok) {
      const json = (await resSafra.json()) as { safras?: Opt[] }
      setSafras(json.safras || [])
    }
    if (resCentros.ok) {
      const json = (await resCentros.json()) as { itens?: CentroOpt[] }
      setCentros(json.itens || [])
    }
  }, [])

  const carregar = useCallback(async () => {
    setCarregando(true)
    try {
      const params = new URLSearchParams()
      if (de) params.set('de', de)
      if (ate) params.set('ate', ate)
      if (propriedadeId) params.set('propriedadeId', propriedadeId)
      if (safraId) params.set('safraId', safraId)
      if (centroCustoId) params.set('centroCustoId', centroCustoId)
      const qs = params.toString()
      const res = await fetch(`/api/centro-custos/dashboard${qs ? `?${qs}` : ''}`, {
        cache: 'no-store',
      })
      const dado = (await res.json()) as { ok?: boolean; dashboard?: Dashboard; erro?: string }
      if (!res.ok || dado.ok === false || !dado.dashboard) {
        throw new Error(
          mensagemDePayload(dado) ||
            (await mensagemErroResposta(res, 'Não foi possível carregar o painel.')),
        )
      }
      setDashboard(dado.dashboard)
    } catch (error) {
      avisar(mensagemErroCatch(error, 'Falha ao carregar.'))
    } finally {
      setCarregando(false)
    }
  }, [avisar, de, ate, propriedadeId, safraId, centroCustoId])

  useEffect(() => {
    void carregarFiltros()
  }, [carregarFiltros])

  useEffect(() => {
    void carregar()
  }, [carregar])

  const kpis = [
    { label: 'Receitas da fazenda', valor: formatBRL(dashboard.receitaTotal), tom: 'text-emerald-700' },
    { label: 'Custos totais', valor: formatBRL(dashboard.custoTotal), tom: 'text-amber-700' },
    {
      label: 'Resultado líquido',
      valor: formatBRL(dashboard.resultadoLiquido),
      tom: dashboard.resultadoLiquido >= 0 ? 'text-emerald-700' : 'text-red-700',
    },
    {
      label: 'Custo médio / ha',
      valor: dashboard.custoPorHa != null ? formatBRL(dashboard.custoPorHa) : '—',
      tom: 'text-sky-700',
    },
    {
      label: 'Custo / saca',
      valor: dashboard.custoPorSaca != null ? formatBRL(dashboard.custoPorSaca) : '—',
      tom: 'text-violet-700',
    },
  ]

  return (
    <PageShell>
      <PageHeader
        title="Custos e Resultado da Fazenda"
        description="Consolida centros de custo, safra e extrato operacional da conta ativa."
        actions={
          <Link
            href="/cadastros/centros-custo"
            className="inline-flex h-10 items-center rounded-lg border border-emerald-600/30 bg-white px-4 text-sm font-semibold text-emerald-700 hover:bg-emerald-50"
          >
            Cadastrar centros
          </Link>
        }
      />
      <PlantioSubnav />

      <Panel>
        <p className="mb-3 text-sm text-muted-foreground">
          Receitas vs. custos agrícolas por etapa (centro de custo). Compras de insumos para estoque
          não entram no custo operacional — o consumo conta na baixa das operações de campo.
        </p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <label className="block">
            <span className="text-sm font-semibold">Propriedade</span>
            <select
              value={propriedadeId}
              onChange={(e) => setPropriedadeId(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-lg border border-input bg-card px-3 text-sm font-semibold"
            >
              <option value="">Todas</option>
              {propriedades.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-sm font-semibold">Safra</span>
            <select
              value={safraId}
              onChange={(e) => setSafraId(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-lg border border-input bg-card px-3 text-sm font-semibold"
            >
              <option value="">Todas / período</option>
              {safras.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nome}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-sm font-semibold">Centro de custo</span>
            <select
              value={centroCustoId}
              onChange={(e) => setCentroCustoId(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-lg border border-input bg-card px-3 text-sm font-semibold"
            >
              <option value="">Todos</option>
              {centros.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-sm font-semibold">De</span>
            <div className="mt-1.5">
              <InputDataBR value={de} onChange={setDe} />
            </div>
          </label>
          <label className="block">
            <span className="text-sm font-semibold">Até</span>
            <div className="mt-1.5">
              <InputDataBR value={ate} onChange={setAte} />
            </div>
          </label>
        </div>
      </Panel>

      {carregando ? (
        <div className="mt-6 flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Carregando…
        </div>
      ) : (
        <>
          <KpiGrid className="mt-4 lg:grid-cols-5">
            {kpis.map((card) => (
              <KpiCard
                key={card.label}
                label={card.label}
                value={card.valor}
                tone={
                  card.tom.includes('emerald')
                    ? 'emerald'
                    : card.tom.includes('amber')
                      ? 'amber'
                      : card.tom.includes('red')
                        ? 'rose'
                        : card.tom.includes('violet')
                          ? 'violet'
                          : 'sky'
                }
              />
            ))}
          </KpiGrid>
          <p className="mt-2 text-xs text-muted-foreground">
            Área {formatNumeroBr(dashboard.areaHa, 2)} ha
            {dashboard.volumeSacas > 0
              ? ` · Colheita ${formatNumeroBr(dashboard.volumeSacas, 1)} sc`
              : ''}
            {dashboard.comprasEstoque > 0
              ? ` · Compras/estoque (info) ${formatBRL(dashboard.comprasEstoque)}`
              : ''}
          </p>

          <Panel className="mt-4">
            <p className="mb-3 text-sm font-bold uppercase tracking-wide">
              Quebra por centro de custo
            </p>
            <ul className="space-y-3">
              {dashboard.porCentro.map((c) => (
                <li key={c.codigo || c.centroCustoId || c.nome}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                    <span className="font-semibold">{c.nome}</span>
                    <span className="font-bold">
                      {formatBRL(c.valor)}
                      <span className="ml-2 font-medium text-muted-foreground">
                        {formatNumeroBr(c.percentual, 1)}%
                        {c.custoPorHa != null ? ` · ${formatBRL(c.custoPorHa)}/ha` : ''}
                      </span>
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded bg-muted">
                    <div
                      className="h-full rounded bg-amber-500/80"
                      style={{ width: `${Math.min(100, c.percentual)}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel className="mt-4">
            <p className="mb-3 text-sm font-bold uppercase tracking-wide">
              Extrato unificado
            </p>
            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
                    <th className="py-2 pr-3 font-semibold">Data</th>
                    <th className="py-2 pr-3 font-semibold">Descrição</th>
                    <th className="py-2 pr-3 font-semibold">Fonte</th>
                    <th className="py-2 pr-3 font-semibold">Centro</th>
                    <th className="py-2 text-right font-semibold">Valor</th>
                  </tr>
                </thead>
                <tbody>
                  {dashboard.extrato.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-muted-foreground">
                        Sem lançamentos no filtro.
                      </td>
                    </tr>
                  ) : (
                    dashboard.extrato.map((l) => (
                      <tr key={l.id} className="border-b border-border/60">
                        <td className="py-2.5 pr-3 whitespace-nowrap">{fmtData(l.data)}</td>
                        <td className="py-2.5 pr-3">{l.descricao}</td>
                        <td className="py-2.5 pr-3 text-muted-foreground">{rotuloFonte(l.fonte)}</td>
                        <td className="py-2.5 pr-3">{l.centroNome}</td>
                        <td
                          className={`py-2.5 text-right font-semibold ${
                            l.fonte === 'RECEITA' ? 'text-emerald-700' : ''
                          }`}
                        >
                          {l.fonte === 'RECEITA' ? '+' : '−'}
                          {formatBRL(l.valor)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {/* Mobile cards */}
            <ul className="space-y-3 md:hidden">
              {dashboard.extrato.length === 0 ? (
                <li className="text-sm text-muted-foreground">Sem lançamentos no filtro.</li>
              ) : (
                dashboard.extrato.map((l) => (
                  <li key={l.id} className="rounded-lg border border-border p-3">
                    <div className="flex justify-between gap-2 text-xs text-muted-foreground">
                      <span>{fmtData(l.data)}</span>
                      <span>{rotuloFonte(l.fonte)}</span>
                    </div>
                    <p className="mt-1 text-sm font-semibold">{l.descricao}</p>
                    <div className="mt-2 flex justify-between gap-2 text-sm">
                      <span className="text-muted-foreground">{l.centroNome}</span>
                      <span
                        className={`font-bold ${l.fonte === 'RECEITA' ? 'text-emerald-700' : ''}`}
                      >
                        {l.fonte === 'RECEITA' ? '+' : '−'}
                        {formatBRL(l.valor)}
                      </span>
                    </div>
                  </li>
                ))
              )}
            </ul>
          </Panel>
        </>
      )}

      <Toast message={toast.text} tick={toast.tick} />
    </PageShell>
  )
}
