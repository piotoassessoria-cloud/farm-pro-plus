'use client'

import { useCallback, useEffect, useState } from 'react'
import { Loader2, Plus } from 'lucide-react'
import {
  Field,
  GhostButton,
  Modal,
  NextButton,
  PageShell, PageTitle,
  Panel,
  PrimaryButton,
  RowIconActions,
  Toast,
} from '@/components/cadastro-ui'

import { ApuracaoPainelSafra } from '@/components/plantio/apuracao-painel'
import { InputDataBR } from '@/components/padrao'
import { PlantioSubnav } from '@/components/plantio/plantio-subnav'
import {
  CULTURAS,
  STATUS_SAFRA,
  formatBRL,
  formatDataBr,
  formatHa,
  paraInputDate,
  progressoSafra,
  rotuloStatusSafra,
  type ApuracaoSafraDto,
  type MetricasPlantio,
  type SafraDto,
} from '@/lib/plantio'
import { mensagemDePayload, mensagemErroResposta } from '@/lib/api-cliente'

const metricasVazias: MetricasPlantio = {
  safrasAtivas: 0,
  areaTotalHa: 0,
  operacoesNoMes: 0,
  custoInsumos: 0,
}

const formVazio = {
  nome: '',
  cultura: 'Soja',
  dataInicio: '',
  dataFim: '',
  status: 'PLANEJADA',
}

export default function PlantioPage() {
  const [safras, setSafras] = useState<SafraDto[]>([])
  const [apuracoes, setApuracoes] = useState<ApuracaoSafraDto[]>([])
  const [metricas, setMetricas] = useState<MetricasPlantio>(metricasVazias)
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [aberto, setAberto] = useState(false)
  const [editando, setEditando] = useState<SafraDto | null>(null)
  const [form, setForm] = useState(formVazio)
  const [erros, setErros] = useState(false)
  const [toast, setToast] = useState({ text: '', tick: 0 })

  const avisar = useCallback((text: string) => setToast({ text, tick: Date.now() }), [])

  const carregar = useCallback(async () => {
    setCarregando(true)
    try {
      const [res, resAp] = await Promise.all([
        fetch('/api/plantio/safras', { cache: 'no-store' }),
        fetch('/api/plantio/apuracao', { cache: 'no-store' }),
      ])
      if (!res.ok) throw new Error(await mensagemErroResposta(res, 'Não foi possível carregar as safras.'))
      const dado = (await res.json()) as { safras: SafraDto[]; metricas: MetricasPlantio }
      setSafras(dado.safras || [])
      setMetricas(dado.metricas || metricasVazias)
      if (resAp.ok) {
        const ap = (await resAp.json()) as { apuracoes?: ApuracaoSafraDto[] }
        setApuracoes(ap.apuracoes || [])
      }
    } catch (error) {
      avisar(error instanceof Error ? error.message : 'Falha ao carregar plantio.')
    } finally {
      setCarregando(false)
    }
  }, [avisar])

  useEffect(() => {
    void carregar()
  }, [carregar])

  function abrir(item?: SafraDto) {
    setEditando(item ?? null)
    setForm(
      item
        ? {
            nome: item.nome,
            cultura: item.cultura,
            dataInicio: paraInputDate(item.dataInicio),
            dataFim: paraInputDate(item.dataFim),
            status: item.status || 'PLANEJADA',
          }
        : formVazio,
    )
    setErros(false)
    setAberto(true)
  }

  async function salvar() {
    if (!form.nome.trim() || !form.cultura || !form.dataInicio) {
      setErros(true)
      return
    }
    setSalvando(true)
    try {
      const corpo = {
        id: editando?.id,
        nome: form.nome.trim(),
        cultura: form.cultura,
        dataInicio: form.dataInicio,
        dataFim: form.dataFim || null,
        status: form.status,
      }
      const res = await fetch('/api/plantio/safras', {
        method: editando ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(corpo),
      })
      const dado = (await res.json()) as { ok?: boolean; erro?: string }
      if (!res.ok || dado.ok === false) {
        throw new Error(
          mensagemDePayload(dado) || (await mensagemErroResposta(res, 'Não foi possível salvar a safra.')),
        )
      }
      setAberto(false)
      avisar(editando ? 'Safra atualizada.' : 'Safra cadastrada.')
      await carregar()
    } catch (error) {
      avisar(error instanceof Error ? error.message : 'Falha ao salvar.')
    } finally {
      setSalvando(false)
    }
  }

  async function excluir(id: string, nome: string) {
    if (!window.confirm(`Excluir a safra "${nome}"? Talhões e operações vinculados também serão removidos.`)) return
    try {
      const res = await fetch(`/api/plantio/safras?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
      const dado = (await res.json()) as { ok?: boolean; erro?: string }
      if (!res.ok || dado.ok === false) {
        throw new Error(
          mensagemDePayload(dado) || (await mensagemErroResposta(res, 'Não foi possível excluir.')),
        )
      }
      avisar('Safra excluída.')
      await carregar()
    } catch (error) {
      avisar(error instanceof Error ? error.message : 'Falha ao excluir.')
    }
  }

  const cards = [
    { label: 'Safras ativas', valor: String(metricas.safrasAtivas) },
    { label: 'Área mapeada', valor: formatHa(metricas.areaTotalHa) },
    { label: 'Operações no mês', valor: String(metricas.operacoesNoMes) },
    { label: 'Custo de insumos', valor: formatBRL(metricas.custoInsumos) },
  ]

  return (
    <PageShell>
      <PageTitle>Plantio e safras</PageTitle>
      <PlantioSubnav />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <section key={card.label} className="rounded-2xl border border-border bg-card p-4">
            <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{card.label}</p>
            <p className="mt-2 text-2xl font-black text-foreground">
              {carregando ? <Loader2 className="size-5 animate-spin text-muted-foreground" /> : card.valor}
            </p>
          </section>
        ))}
      </div>

      <Panel>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-foreground">Safras</h2>
            <p className="text-sm text-muted-foreground">Acompanhe o progresso de cada ciclo agrícola.</p>
          </div>
          <PrimaryButton onClick={() => abrir()}>
            <span className="inline-flex items-center gap-2">
              <Plus className="size-4" /> Nova safra
            </span>
          </PrimaryButton>
        </div>

        {carregando ? (
          <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Carregando safras…
          </div>
        ) : safras.length === 0 ? (
          <p className="py-8 text-sm text-muted-foreground">Nenhuma safra cadastrada. Crie a primeira para mapear talhões e operações.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {safras.map((safra) => {
              const progresso = progressoSafra(safra.status)
              const area = (safra.talhoes || []).reduce((soma, item) => soma + item.areaHectares, 0)
              const apuracao = apuracoes.find((a) => a.safraId === safra.id)
              return (
                <li key={safra.id} className="rounded-xl border border-border p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-bold text-foreground">{safra.nome}</p>
                      <p className="text-sm text-muted-foreground">
                        {safra.cultura} · {formatDataBr(safra.dataInicio)}
                        {safra.dataFim ? ` → ${formatDataBr(safra.dataFim)}` : ''} · {formatHa(area)} · {(safra.operacoes || []).length} operações
                      </p>
                    </div>
                    <RowIconActions
                      onEdit={() => abrir(safra)}
                      onDelete={() => void excluir(safra.id, safra.nome)}
                    />
                  </div>
                  <div className="mt-3">
                    <div className="mb-1 flex justify-between text-xs font-semibold">
                      <span>{rotuloStatusSafra(safra.status)}</span>
                      <span>{progresso}%</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-muted">
                      <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${progresso}%` }} />
                    </div>
                  </div>
                  {apuracao ? (
                    <div className="mt-4">
                      <ApuracaoPainelSafra apuracao={apuracao} />
                    </div>
                  ) : null}
                </li>
              )
            })}
          </ul>
        )}
      </Panel>

      {aberto ? (
        <Modal
          title={editando ? 'Editar safra' : 'Nova safra'}
          onClose={() => !salvando && setAberto(false)}
          footer={
            <>
              <GhostButton onClick={() => setAberto(false)}>Cancelar</GhostButton>
              <NextButton onClick={() => void salvar()} disabled={salvando}>
                {salvando ? 'Salvando…' : 'Salvar'}
              </NextButton>
            </>
          }
        >
          <div className="grid gap-4">
            <Field label="Nome" value={form.nome} onChange={(nome) => setForm((atual) => ({ ...atual, nome }))} required error={erros && !form.nome.trim()} />
            <label className="block">
              <span className="text-sm font-semibold text-foreground">
                Cultura <span className="text-destructive">*</span>
              </span>
              <select
                value={form.cultura}
                onChange={(event) => setForm((atual) => ({ ...atual, cultura: event.target.value }))}
                className="mt-1.5 h-11 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus:border-primary"
              >
                {CULTURAS.map((cultura) => (
                  <option key={cultura} value={cultura}>
                    {cultura}
                  </option>
                ))}
              </select>
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="text-sm font-semibold text-foreground">
                  Data início <span className="text-destructive">*</span>
                </span>
                <InputDataBR
                  value={form.dataInicio}
                  onChange={(dataInicio) => setForm((atual) => ({ ...atual, dataInicio }))}
                  className="mt-1.5"
                  error={erros && !form.dataInicio}
                />
              </label>
              <label className="block">
                <span className="text-sm font-semibold text-foreground">Data fim estimada</span>
                <InputDataBR
                  value={form.dataFim}
                  onChange={(dataFim) => setForm((atual) => ({ ...atual, dataFim }))}
                  className="mt-1.5"
                />
              </label>
            </div>
            <label className="block">
              <span className="text-sm font-semibold text-foreground">Status</span>
              <select
                value={form.status}
                onChange={(event) => setForm((atual) => ({ ...atual, status: event.target.value }))}
                className="mt-1.5 h-11 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus:border-primary"
              >
                {STATUS_SAFRA.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </Modal>
      ) : null}

      <Toast message={toast.text} tick={toast.tick} />
    </PageShell>
  )
}
