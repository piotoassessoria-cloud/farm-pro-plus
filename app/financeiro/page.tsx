'use client'

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArrowDownLeft, ArrowUpRight, CheckCircle2, Plus, Wallet } from 'lucide-react'
import {
  DataTableState,
  Field,
  PageShell,
  Panel,
  RowIconActions,
  Toast,
} from '@/components/cadastro-ui'
import {
  BtnPrimary,
  DataTable,
  DtBody,
  DtHead,
  DtRow,
  DtTd,
  DtTh,
  InputDataBR,
  InputMoedaBR,
  KpiCard,
  KpiGrid,
  ModalPadrao,
  PageHeader,
  StatusBadge,
} from '@/components/padrao'
import { FormField, inputControlClass } from '@/components/ui/form-field'
import {
  CATEGORIAS_FINANCEIRO,
  TIPOS_LANCAMENTO,
  acaoBaixaLabel,
  opcoesStatusPorTipo,
  rotuloCategoria,
  rotuloStatus,
  rotuloTipo,
  statusFinanceiroNormalizado,
  type LancamentoDto,
  type MetricasFinanceiro,
} from '@/lib/financeiro'
import { mensagemDePayload, mensagemErroResposta } from '@/lib/api-cliente'
import {
  formatBRL,
  formatDataBr,
  formatDinheiroBr,
  formatNumeroBr,
  hojeInputDate,
  numeroBr,
  paraInputDate,
} from '@/lib/plantio'

const metricasVazias: MetricasFinanceiro = {
  aPagar: 0,
  aReceber: 0,
  pagos: 0,
  recebidos: 0,
  vencidos: 0,
  saldoProjetado: 0,
  fluxoMes: 0,
}

function formVazio() {
  return {
    descricao: '',
    tipo: 'PAGAR',
    categoria: 'OUTROS',
    valor: '',
    dataVencimento: hojeInputDate(),
    dataPagamento: '',
    status: 'PENDENTE',
    clienteId: '',
    produtorId: '',
    centroCustoId: '',
  }
}

type Pessoa = { id: string; nome: string }
type CentroOpt = { id: string; nome: string; codigo: string; tipo?: string; ativo: boolean }

function toneStatus(status: string, tipo: string) {
  const s = statusFinanceiroNormalizado(status)
  if (s === 'CANCELADO') return 'cancelado' as const
  if (s === 'PAGO') return tipo === 'RECEBER' ? ('recebido' as const) : ('pago' as const)
  return 'pendente' as const
}

function BadgeCteVinculo({ item }: { item: LancamentoDto }) {
  const cte = item.cteVinculo
  if (!cte && item.origemTipo !== 'CTE_IMPORTADO') return null
  if (!cte) {
    return (
      <span className="mt-1 inline-flex rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800">
        CT-e (sem vínculo)
      </span>
    )
  }
  const label = cte.semXmlTerceiro ? 'CT-e Sem XML' : `CT-e #${cte.numero || '—'}`
  return (
    <Link
      href={`/notas?aba=cte&cteId=${encodeURIComponent(cte.id)}`}
      className="mt-1 inline-flex rounded-md border border-[#0F2537]/25 bg-[#0F2537]/5 px-2 py-0.5 text-[11px] font-bold text-[#0F2537] hover:bg-amber-50 hover:border-amber-300"
      title={cte.emitenteNome ? `${cte.emitenteNome} · série ${cte.serie}` : 'Abrir CT-e nas Notas'}
      onClick={(e) => e.stopPropagation()}
    >
      {label}
    </Link>
  )
}

export default function FinanceiroPage() {
  return (
    <Suspense
      fallback={
        <PageShell>
          <PageHeader title="Financeiro" description="Carregando lançamentos…" />
        </PageShell>
      }
    >
      <FinanceiroConteudo />
    </Suspense>
  )
}

function FinanceiroConteudo() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const lancamentoIdParam = searchParams.get('lancamentoId')
  const deepLinkUsado = useRef(false)
  const [lancamentos, setLancamentos] = useState<LancamentoDto[]>([])
  const [metricas, setMetricas] = useState<MetricasFinanceiro>(metricasVazias)
  const [clientes, setClientes] = useState<Pessoa[]>([])
  const [produtores, setProdutores] = useState<Pessoa[]>([])
  const [centros, setCentros] = useState<CentroOpt[]>([])
  const [filtroTipo, setFiltroTipo] = useState('')
  const [filtroStatus, setFiltroStatus] = useState(lancamentoIdParam ? '' : 'PENDENTE')
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [aberto, setAberto] = useState(false)
  const [editando, setEditando] = useState<LancamentoDto | null>(null)
  const [form, setForm] = useState(() => formVazio())
  const [erros, setErros] = useState(false)
  const [toast, setToast] = useState({ text: '', tick: 0 })

  const avisar = useCallback((text: string) => setToast({ text, tick: Date.now() }), [])

  const carregar = useCallback(async () => {
    setCarregando(true)
    try {
      const params = new URLSearchParams()
      if (filtroTipo) params.set('tipo', filtroTipo)
      if (filtroStatus) params.set('status', filtroStatus)
      const qs = params.toString()
      const [resFin, resClientes, resProdutores, resCentros] = await Promise.all([
        fetch(`/api/financeiro${qs ? `?${qs}` : ''}`, { cache: 'no-store' }),
        fetch('/api/cadastros/clientes', { cache: 'no-store' }),
        fetch('/api/cadastros/produtores', { cache: 'no-store' }),
        fetch('/api/cadastros/centros-custo', { cache: 'no-store' }),
      ])
      if (!resFin.ok) throw new Error(await mensagemErroResposta(resFin, 'Não foi possível carregar o financeiro.'))
      const dado = (await resFin.json()) as { lancamentos: LancamentoDto[]; metricas: MetricasFinanceiro }
      setLancamentos(dado.lancamentos || [])
      setMetricas(dado.metricas || metricasVazias)
      if (resClientes.ok) {
        const lista = (await resClientes.json()) as Pessoa[]
        setClientes(Array.isArray(lista) ? lista : [])
      }
      if (resProdutores.ok) {
        const lista = (await resProdutores.json()) as Pessoa[]
        setProdutores(Array.isArray(lista) ? lista : [])
      }
      if (resCentros.ok) {
        const lista = (await resCentros.json()) as { itens?: CentroOpt[] }
        setCentros((lista.itens || []).filter((c) => c.ativo))
      }
    } catch (error) {
      avisar(error instanceof Error ? error.message : 'Falha ao carregar.')
    } finally {
      setCarregando(false)
    }
  }, [avisar, filtroTipo, filtroStatus])

  useEffect(() => {
    void carregar()
  }, [carregar])

  useEffect(() => {
    if (!lancamentoIdParam || deepLinkUsado.current || carregando) return
    const item = lancamentos.find((l) => l.id === lancamentoIdParam)
    if (!item) return
    deepLinkUsado.current = true
    abrir(item)
    router.replace('/financeiro', { scroll: false })
  }, [lancamentoIdParam, lancamentos, carregando, router])

  const cards = useMemo(
    () => [
      { label: 'A pagar', valor: formatBRL(metricas.aPagar), icon: ArrowUpRight, tone: 'amber' as const },
      { label: 'A receber', valor: formatBRL(metricas.aReceber), icon: ArrowDownLeft, tone: 'sky' as const },
      { label: 'Pago', valor: formatBRL(metricas.pagos), icon: CheckCircle2, tone: 'emerald' as const },
      { label: 'Recebido', valor: formatBRL(metricas.recebidos), icon: Wallet, tone: 'violet' as const },
    ],
    [metricas],
  )

  const opcoesStatusForm = useMemo(() => opcoesStatusPorTipo(form.tipo), [form.tipo])

  const centrosForm = useMemo(() => {
    const cat = form.categoria.toUpperCase()
    if (cat === 'CUSTO_FAZENDA' || ['ADUBO', 'DEFENSIVO', 'SEMENTE', 'INSUMO'].includes(cat)) {
      return centros.filter((c) => !c.tipo || c.tipo === 'FAZENDA')
    }
    if (cat === 'CUSTO_FROTA' || cat === 'COMBUSTIVEL' || cat === 'FRETE') {
      return centros.filter((c) => c.tipo === 'FROTA' || c.codigo === 'FROTA' || c.codigo === 'MAQUINARIO_AGRICOLA')
    }
    if (cat === 'FOLHA_PAGAMENTO' || cat === 'MAO_DE_OBRA') {
      return centros.filter(
        (c) => c.tipo === 'ADMIN' || c.codigo === 'MAO_OBRA_ADMIN' || c.tipo === 'FAZENDA',
      )
    }
    return centros
  }, [centros, form.categoria])

  function abrir(item?: LancamentoDto) {
    setEditando(item ?? null)
    setForm(
      item
        ? {
            descricao: item.descricao,
            tipo: item.tipo,
            categoria: item.categoria,
            valor: formatNumeroBr(item.valor),
            dataVencimento: paraInputDate(item.dataVencimento),
            dataPagamento: item.dataPagamento ? paraInputDate(item.dataPagamento) : '',
            status: statusFinanceiroNormalizado(item.status),
            clienteId: item.clienteId || '',
            produtorId: item.produtorId || '',
            centroCustoId: item.centroCustoId || '',
          }
        : formVazio(),
    )
    setErros(false)
    setAberto(true)
  }

  async function salvar() {
    const valor = numeroBr(form.valor) || 0
    if (!form.descricao.trim() || !form.dataVencimento || valor <= 0) {
      setErros(true)
      return
    }
    const status = statusFinanceiroNormalizado(form.status)
    setSalvando(true)
    try {
      const res = await fetch('/api/financeiro', {
        method: editando ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editando?.id,
          descricao: form.descricao.trim(),
          tipo: form.tipo,
          categoria: form.categoria,
          valor,
          dataVencimento: form.dataVencimento,
          dataPagamento:
            status === 'PAGO' ? form.dataPagamento || hojeInputDate() : null,
          status,
          clienteId: form.clienteId || null,
          produtorId: form.produtorId || null,
          centroCustoId: form.centroCustoId || null,
        }),
      })
      const dado = (await res.json()) as { ok?: boolean; erro?: string }
      if (!res.ok || dado.ok === false) {
        throw new Error(mensagemDePayload(dado) || (await mensagemErroResposta(res, 'Não foi possível salvar.')))
      }
      setAberto(false)
      avisar(editando ? 'Lançamento atualizado.' : 'Lançamento criado.')
      await carregar()
    } catch (error) {
      avisar(error instanceof Error ? error.message : 'Falha ao salvar.')
    } finally {
      setSalvando(false)
    }
  }

  async function marcarBaixa(item: LancamentoDto) {
    try {
      const res = await fetch('/api/financeiro', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...item,
          status: 'PAGO',
          dataPagamento: hojeInputDate(),
          dataVencimento: paraInputDate(item.dataVencimento),
        }),
      })
      const dado = (await res.json()) as { ok?: boolean; erro?: string }
      if (!res.ok || dado.ok === false) {
        throw new Error(mensagemDePayload(dado) || (await mensagemErroResposta(res, 'Não foi possível baixar.')))
      }
      avisar(
        item.tipo === 'RECEBER'
          ? 'Lançamento marcado como recebido.'
          : 'Lançamento marcado como pago.',
      )
      await carregar()
    } catch (error) {
      avisar(error instanceof Error ? error.message : 'Falha ao baixar.')
    }
  }

  async function excluir(id: string) {
    if (!window.confirm('Excluir este lançamento?')) return
    try {
      const res = await fetch(`/api/financeiro?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
      const dado = (await res.json()) as { ok?: boolean; erro?: string }
      if (!res.ok || dado.ok === false) {
        throw new Error(mensagemDePayload(dado) || (await mensagemErroResposta(res, 'Não foi possível excluir.')))
      }
      avisar('Lançamento excluído.')
      await carregar()
    } catch (error) {
      avisar(error instanceof Error ? error.message : 'Falha ao excluir.')
    }
  }

  return (
    <PageShell>
      <PageHeader
        title="Financeiro"
        description="Contas a pagar e a receber. Pago inclui custos da frota quitados; Recebido são as entradas baixadas."
        primaryAction={
          <BtnPrimary onClick={() => abrir()}>
            <Plus className="size-4" /> Novo lançamento
          </BtnPrimary>
        }
      />

      <KpiGrid>
        {cards.map((card) => (
          <KpiCard
            key={card.label}
            label={card.label}
            value={carregando ? '…' : card.valor}
            icon={card.icon}
            tone={card.tone}
          />
        ))}
      </KpiGrid>

      <Panel>
        <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-800">Lançamentos</h2>
            <p className="text-sm text-slate-500">Fluxo de caixa da fazenda no SQLite local.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={filtroTipo}
              onChange={(event) => setFiltroTipo(event.target.value)}
              className={inputControlClass}
            >
              <option value="">Todos os tipos</option>
              {TIPOS_LANCAMENTO.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
            <select
              value={filtroStatus}
              onChange={(event) => setFiltroStatus(event.target.value)}
              className={inputControlClass}
            >
              <option value="">Todos os status</option>
              <option value="PENDENTE">A pagar / A receber</option>
              <option value="PAGO">Pago / Recebido</option>
              <option value="CANCELADO">Cancelado</option>
            </select>
          </div>
        </div>

        <DataTableState
          loading={carregando}
          empty={!carregando && lancamentos.length === 0}
          emptyTitle="Nenhum registro encontrado"
          emptyDescription="Nenhum lançamento neste filtro. Crie um novo ou ajuste os filtros."
          emptyAction={
            <BtnPrimary onClick={() => abrir()}>
              <Plus className="size-4" /> Novo lançamento
            </BtnPrimary>
          }
          skeletonCols={7}
        >
          <DataTable>
            <DtHead>
              <DtTh align="center">Vencimento</DtTh>
              <DtTh>Descrição</DtTh>
              <DtTh>Tipo</DtTh>
              <DtTh>Categoria</DtTh>
              <DtTh align="right">Valor</DtTh>
              <DtTh align="center">Status</DtTh>
              <DtTh align="center">Ações</DtTh>
            </DtHead>
            <DtBody>
              {lancamentos.map((item) => (
                <DtRow key={item.id}>
                  <DtTd align="center" mono>
                    {formatDataBr(item.dataVencimento)}
                  </DtTd>
                  <DtTd>
                    <div className="font-semibold text-slate-800">{item.descricao}</div>
                    <div className="text-slate-500">
                      {item.cliente?.nome || item.produtor?.nome || '—'}
                      {item.dataPagamento ? (
                        <span className="ml-1">
                          · {item.tipo === 'RECEBER' ? 'Recebido' : 'Pago'} em {formatDataBr(item.dataPagamento)}
                        </span>
                      ) : null}
                    </div>
                    <BadgeCteVinculo item={item} />
                  </DtTd>
                  <DtTd>{rotuloTipo(item.tipo)}</DtTd>
                  <DtTd>{rotuloCategoria(item.categoria)}</DtTd>
                  <DtTd align="right" mono className={item.tipo === 'RECEBER' ? 'font-semibold text-emerald-700' : 'font-semibold'}>
                    {formatBRL(item.valor)}
                  </DtTd>
                  <DtTd align="center">
                    <StatusBadge tone={toneStatus(item.status, item.tipo)}>
                      {rotuloStatus(item.status, item.tipo)}
                    </StatusBadge>
                  </DtTd>
                  <DtTd align="center">
                    <RowIconActions
                      onConfirm={
                        statusFinanceiroNormalizado(item.status) === 'PENDENTE'
                          ? () => void marcarBaixa(item)
                          : undefined
                      }
                      confirmLabel={acaoBaixaLabel(item.tipo)}
                      confirmIcon="thumbs"
                      onEdit={() => abrir(item)}
                      onDelete={() => void excluir(item.id)}
                    />
                  </DtTd>
                </DtRow>
              ))}
            </DtBody>
          </DataTable>
        </DataTableState>
      </Panel>

      <ModalPadrao
        open={aberto}
        title={editando ? 'Editar lançamento' : 'Novo lançamento'}
        onClose={() => !salvando && setAberto(false)}
        onSave={() => void salvar()}
        saving={salvando}
      >
          <div className="grid gap-4 pr-1">
            {editando?.origemTipo === 'CTE_IMPORTADO' || editando?.cteVinculo ? (
              <div className="rounded-xl border border-[#0F2537]/15 bg-slate-50 px-3 py-2.5">
                <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                  Documento fiscal de transporte
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <BadgeCteVinculo item={editando} />
                  {editando.cteVinculo?.emitenteNome ? (
                    <span className="text-sm text-slate-600">{editando.cteVinculo.emitenteNome}</span>
                  ) : null}
                </div>
              </div>
            ) : null}
            <Field
              label="Descrição"
              value={form.descricao}
              onChange={(descricao) => setForm((a) => ({ ...a, descricao }))}
              required
              error={erros && !form.descricao.trim()}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="text-sm font-semibold">Tipo</span>
                <select
                  value={form.tipo}
                  onChange={(event) => {
                    const tipo = event.target.value
                    setForm((a) => ({
                      ...a,
                      tipo,
                      // mantém PENDENTE/PAGO/CANCELADO; rótulos mudam com o tipo
                      status: statusFinanceiroNormalizado(a.status),
                    }))
                  }}
                  className="mt-1.5 h-10 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus:border-primary"
                >
                  {TIPOS_LANCAMENTO.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-sm font-semibold">Categoria</span>
                <select
                  value={form.categoria}
                  onChange={(event) => setForm((a) => ({ ...a, categoria: event.target.value }))}
                  className="mt-1.5 h-10 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus:border-primary"
                >
                  {CATEGORIAS_FINANCEIRO.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Valor" required error={erros && !(numeroBr(form.valor) > 0)}>
                <InputMoedaBR
                  value={numeroBr(form.valor) || 0}
                  onChange={(n) => setForm((a) => ({ ...a, valor: formatDinheiroBr(n) }))}
                  error={erros && !(numeroBr(form.valor) > 0)}
                />
              </FormField>
              <FormField label="Vencimento" required error={erros && !form.dataVencimento}>
                <InputDataBR
                  value={form.dataVencimento}
                  onChange={(dataVencimento) => setForm((a) => ({ ...a, dataVencimento }))}
                  error={erros && !form.dataVencimento}
                />
              </FormField>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="text-sm font-semibold">
                  {form.tipo === 'RECEBER' ? 'Situação (Recebido)' : 'Situação (Pago)'}
                </span>
                <select
                  value={statusFinanceiroNormalizado(form.status)}
                  onChange={(event) => {
                    const status = statusFinanceiroNormalizado(event.target.value)
                    setForm((a) => ({
                      ...a,
                      status,
                      dataPagamento:
                        status === 'PAGO' ? a.dataPagamento || hojeInputDate() : '',
                    }))
                  }}
                  className="mt-1.5 h-10 w-full rounded-lg border border-input bg-card px-3 text-sm font-semibold outline-none focus:border-primary"
                >
                  {opcoesStatusForm.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
              {statusFinanceiroNormalizado(form.status) === 'PAGO' ? (
                <FormField
                  label={form.tipo === 'RECEBER' ? 'Data do recebimento' : 'Data do pagamento'}
                >
                  <InputDataBR
                    value={form.dataPagamento || hojeInputDate()}
                    onChange={(dataPagamento) => setForm((a) => ({ ...a, dataPagamento }))}
                  />
                </FormField>
              ) : (
                <div />
              )}
            </div>
            <label className="block">
              <span className="text-sm font-semibold">Centro de custo</span>
              <select
                value={form.centroCustoId}
                onChange={(event) => setForm((a) => ({ ...a, centroCustoId: event.target.value }))}
                className="mt-1.5 h-10 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus:border-primary"
              >
                <option value="">Sem centro</option>
                {centrosForm.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.nome}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-sm font-semibold">Cliente / fornecedor</span>
              <select
                value={form.clienteId}
                onChange={(event) => setForm((a) => ({ ...a, clienteId: event.target.value }))}
                className="mt-1.5 h-10 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus:border-primary"
              >
                <option value="">Nenhum</option>
                {clientes.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.nome}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-sm font-semibold">Produtor</span>
              <select
                value={form.produtorId}
                onChange={(event) => setForm((a) => ({ ...a, produtorId: event.target.value }))}
                className="mt-1.5 h-10 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus:border-primary"
              >
                <option value="">Nenhum</option>
                {produtores.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.nome}
                  </option>
                ))}
              </select>
            </label>
          </div>
      </ModalPadrao>

      <Toast message={toast.text} tick={toast.tick} />
    </PageShell>
  )
}
