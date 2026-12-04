'use client'

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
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
import {
  InputDataBR,
  TD_LANCAMENTO,
  TD_LANCAMENTO_ACOES,
  TD_LANCAMENTO_NUM,
  TH_LANCAMENTO,
} from '@/components/padrao'
import { ArquivoLocalMultiField, listaArquivosValor } from '@/components/transportes/arquivo-local'
import { TransportesSubnav } from '@/components/transportes/transportes-subnav'
import { formatBRL, formatDataBr, formatNumeroBr, hojeInputDate, numeroBr, paraInputDate } from '@/lib/plantio'
import { mensagemDePayload, mensagemErroResposta } from '@/lib/api-cliente'
import {
  SISTEMAS_PREVENTIVA,
  TIPOS_MANUTENCAO,
  ehManutencaoPorValidade,
  ordenarPreventivasPorUrgencia,
  rotuloAlertaKm,
  type ManutencaoDto,
  type PreventivaDto,
  type VeiculoDto,
} from '@/lib/transportes'

type Aba = 'preventiva' | 'corretiva'

function formPrevVazio() {
  return {
    data: hojeInputDate(),
    hodometro: '',
    oficina: '',
    doc: '',
    placa: '',
    sistema: 'MOTOR',
    itemServico: '',
    qtd: '1',
    kmTroca: '',
    validadeEm: '',
    fechado: true,
  }
}

function formCorrVazio() {
  return {
    veiculoId: '',
    tipo: 'CORRETIVA',
    descricao: '',
    data: hojeInputDate(),
    hodometro: '',
    valor: '',
    oficina: '',
    proximaRevisaoKm: '',
    proximaRevisaoData: '',
    status: 'CONCLUIDA',
    anexoArquivo: [] as string[],
  }
}

function ManutencaoConteudo() {
  const searchParams = useSearchParams()
  const abaParam = searchParams.get('aba')
  const placaParam = searchParams.get('placa') || ''
  const alertaParam = searchParams.get('alerta') === '1'
  const [aba, setAba] = useState<Aba>(abaParam === 'corretiva' ? 'corretiva' : 'preventiva')

  useEffect(() => {
    if (abaParam === 'corretiva' || abaParam === 'preventiva') setAba(abaParam)
  }, [abaParam])

  const [preventivas, setPreventivas] = useState<PreventivaDto[]>([])
  const [manutencoes, setManutencoes] = useState<ManutencaoDto[]>([])
  const [veiculos, setVeiculos] = useState<VeiculoDto[]>([])
  const [filtroSistema, setFiltroSistema] = useState('')
  const [filtroPlaca, setFiltroPlaca] = useState(placaParam)
  const [soAlertas, setSoAlertas] = useState(alertaParam)
  const [filtroVeiculo, setFiltroVeiculo] = useState('')
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [abertoPrev, setAbertoPrev] = useState(false)
  const [abertoCorr, setAbertoCorr] = useState(false)
  const [editandoPrev, setEditandoPrev] = useState<PreventivaDto | null>(null)
  const [editandoCorr, setEditandoCorr] = useState<ManutencaoDto | null>(null)
  const [formPrev, setFormPrev] = useState(() => formPrevVazio())
  const [formCorr, setFormCorr] = useState(() => formCorrVazio())
  const [erros, setErros] = useState(false)
  const [toast, setToast] = useState({ text: '', tick: 0 })

  const avisar = useCallback((text: string) => setToast({ text, tick: Date.now() }), [])

  useEffect(() => {
    if (placaParam) setFiltroPlaca(placaParam)
    if (alertaParam) setSoAlertas(true)
  }, [placaParam, alertaParam])

  const carregar = useCallback(async () => {
    setCarregando(true)
    try {
      const params = new URLSearchParams()
      if (filtroSistema) params.set('sistema', filtroSistema)
      if (filtroPlaca) params.set('placa', filtroPlaca)
      const qs = params.toString()
      const [resP, resM, resV] = await Promise.all([
        fetch(`/api/transportes/preventivas${qs ? `?${qs}` : ''}`, { cache: 'no-store' }),
        fetch('/api/transportes/manutencoes', { cache: 'no-store' }),
        fetch('/api/transportes/veiculos', { cache: 'no-store' }),
      ])
      if (resP.ok) {
        const dado = (await resP.json()) as { preventivas: PreventivaDto[] }
        setPreventivas(dado.preventivas || [])
      }
      if (resM.ok) {
        const dado = (await resM.json()) as { manutencoes: ManutencaoDto[] }
        setManutencoes(dado.manutencoes || [])
      }
      if (resV.ok) {
        const v = (await resV.json()) as { veiculos: VeiculoDto[] }
        setVeiculos(v.veiculos || [])
      }
    } catch (error) {
      avisar(error instanceof Error ? error.message : 'Falha ao carregar.')
    } finally {
      setCarregando(false)
    }
  }, [avisar, filtroSistema, filtroPlaca])

  useEffect(() => {
    void carregar()
  }, [carregar])

  const alertasUrgentes = useMemo(
    () =>
      ordenarPreventivasPorUrgencia(
        preventivas.filter((p) => p.alerta === 'VENCIDO' || p.alerta === 'PROXIMO'),
      ),
    [preventivas],
  )

  const gradePreventivas = useMemo(() => {
    if (!soAlertas) return preventivas
    return alertasUrgentes
  }, [preventivas, soAlertas, alertasUrgentes])

  const porSistema = useMemo(() => {
    const map = new Map<string, PreventivaDto[]>()
    for (const s of SISTEMAS_PREVENTIVA) map.set(s.value, [])
    for (const item of gradePreventivas) {
      const lista = map.get(item.sistema) || []
      lista.push(item)
      map.set(item.sistema, lista)
    }
    return map
  }, [gradePreventivas])

  const listaCorr = useMemo(
    () => manutencoes.filter((item) => !filtroVeiculo || item.veiculoId === filtroVeiculo),
    [manutencoes, filtroVeiculo],
  )

  const totalCorr = useMemo(() => listaCorr.reduce((soma, item) => soma + item.valor, 0), [listaCorr])

  function abrirPrev(item?: PreventivaDto, sistemaPadrao?: string) {
    setEditandoPrev(item ?? null)
    const veiculo = item ? veiculos.find((v) => v.placa === item.placa) : veiculos[0]
    setFormPrev(
      item
        ? {
            data: paraInputDate(item.data),
            hodometro: String(item.hodometro || ''),
            oficina: item.oficina || '',
            doc: item.doc || '',
            placa: item.placa,
            sistema: item.sistema,
            itemServico: item.itemServico,
            qtd: String(item.qtd || 1),
            kmTroca: item.kmTroca != null ? String(item.kmTroca) : '',
            validadeEm: item.validadeEm ? paraInputDate(item.validadeEm) : '',
            fechado: item.fechado,
          }
        : {
            ...formPrevVazio(),
            placa: veiculo?.placa || '',
            hodometro: veiculo ? String(veiculo.hodometroAtual || '') : '',
            sistema: sistemaPadrao || 'MOTOR',
          },
    )
    setErros(false)
    setAbertoPrev(true)
  }

  /** Abre formulário pronto para registrar a troca e baixar o alerta. */
  function abrirRegistrarTroca(item: PreventivaDto) {
    const veiculo = veiculos.find((v) => v.placa === item.placa)
    setEditandoPrev(item)
    setFormPrev({
      data: hojeInputDate(),
      hodometro: String(veiculo?.hodometroAtual ?? item.hodometroAtual ?? item.hodometro ?? ''),
      oficina: item.oficina || '',
      doc: item.doc || '',
      placa: item.placa,
      sistema: item.sistema,
      itemServico: item.itemServico,
      qtd: String(item.qtd || 1),
      kmTroca: '',
      validadeEm: item.validadeEm ? paraInputDate(item.validadeEm) : '',
      fechado: true,
    })
    setErros(false)
    setAbertoPrev(true)
    setAba('preventiva')
  }

  function abrirCorr(item?: ManutencaoDto) {
    setEditandoCorr(item ?? null)
    if (item) {
      setFormCorr({
        veiculoId: item.veiculoId,
        tipo: item.tipo,
        descricao: item.descricao,
        data: paraInputDate(item.data),
        hodometro: String(item.hodometro || ''),
        valor: item.valor ? formatNumeroBr(item.valor) : '',
        oficina: item.oficina || '',
        proximaRevisaoKm: item.proximaRevisaoKm != null ? String(item.proximaRevisaoKm) : '',
        proximaRevisaoData: item.proximaRevisaoData ? paraInputDate(item.proximaRevisaoData) : '',
        status: item.status || 'CONCLUIDA',
        anexoArquivo: listaArquivosValor(item.anexoArquivo),
      })
    } else {
      const veiculo = veiculos.find((v) => v.id === filtroVeiculo) || veiculos[0]
      setFormCorr({
        ...formCorrVazio(),
        veiculoId: veiculo?.id || '',
        hodometro: veiculo ? String(veiculo.hodometroAtual || '') : '',
      })
    }
    setErros(false)
    setAbertoCorr(true)
  }

  async function salvarPrev() {
    if (
      !formPrev.data ||
      !formPrev.placa ||
      !formPrev.sistema ||
      !formPrev.itemServico.trim() ||
      formPrev.hodometro === ''
    ) {
      setErros(true)
      return
    }
    setSalvando(true)
    try {
      const res = await fetch('/api/transportes/preventivas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editandoPrev?.id,
          data: formPrev.data,
          hodometro: Number(formPrev.hodometro) || 0,
          oficina: formPrev.oficina || null,
          doc: formPrev.doc || null,
          placa: formPrev.placa,
          sistema: formPrev.sistema,
          itemServico: formPrev.itemServico,
          qtd: Number(formPrev.qtd) || 1,
          kmTroca: formPrev.validadeEm
            ? null
            : formPrev.kmTroca === ''
              ? null
              : Number(formPrev.kmTroca),
          validadeEm: formPrev.validadeEm || null,
          fechado: formPrev.fechado,
        }),
      })
      const dado = (await res.json()) as { ok?: boolean; erro?: string }
      if (!res.ok || dado.ok === false) {
        throw new Error(mensagemDePayload(dado) || (await mensagemErroResposta(res, 'Falha ao gravar.')))
      }
      setAbertoPrev(false)
      avisar(editandoPrev ? 'Preventiva atualizada.' : 'Preventiva lançada.')
      await carregar()
    } catch (error) {
      avisar(error instanceof Error ? error.message : 'Falha ao gravar.')
    } finally {
      setSalvando(false)
    }
  }

  async function salvarCorr() {
    if (!formCorr.veiculoId || !formCorr.descricao.trim() || !formCorr.data) {
      setErros(true)
      return
    }
    setSalvando(true)
    try {
      const res = await fetch('/api/transportes/manutencoes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editandoCorr?.id,
          veiculoId: formCorr.veiculoId,
          tipo: formCorr.tipo,
          descricao: formCorr.descricao.trim(),
          data: formCorr.data,
          hodometro: numeroBr(formCorr.hodometro) || 0,
          valor: numeroBr(formCorr.valor) || 0,
          oficina: formCorr.oficina.trim() || null,
          proximaRevisaoKm: ehManutencaoPorValidade(formCorr.tipo)
            ? null
            : formCorr.proximaRevisaoKm
              ? numeroBr(formCorr.proximaRevisaoKm)
              : null,
          proximaRevisaoData: ehManutencaoPorValidade(formCorr.tipo)
            ? formCorr.proximaRevisaoData || null
            : null,
          status: formCorr.status,
          anexoArquivo: formCorr.anexoArquivo.length ? formCorr.anexoArquivo : null,
        }),
      })
      const dado = (await res.json()) as { ok?: boolean; erro?: string }
      if (!res.ok || dado.ok === false) {
        throw new Error(mensagemDePayload(dado) || (await mensagemErroResposta(res, 'Não foi possível salvar.')))
      }
      setAbertoCorr(false)
      avisar(editandoCorr ? 'OS atualizada.' : 'OS registrada · custo lançado no financeiro.')
      await carregar()
    } catch (error) {
      avisar(error instanceof Error ? error.message : 'Falha ao salvar.')
    } finally {
      setSalvando(false)
    }
  }

  async function excluirCorr(id: string) {
    if (!confirm('Excluir esta OS/corretiva?')) return
    try {
      const res = await fetch(`/api/transportes/manutencoes?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
      const dado = (await res.json()) as { ok?: boolean; erro?: string }
      if (!res.ok || dado.ok === false) {
        throw new Error(mensagemDePayload(dado) || (await mensagemErroResposta(res, 'Falha ao excluir.')))
      }
      avisar('OS excluída.')
      await carregar()
    } catch (error) {
      avisar(error instanceof Error ? error.message : 'Falha ao excluir.')
    }
  }

  async function excluirPrev(id: string) {
    if (!confirm('Excluir este lançamento preventivo?')) return
    try {
      const res = await fetch(`/api/transportes/preventivas?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
      const dado = (await res.json()) as { ok?: boolean; erro?: string }
      if (!res.ok || dado.ok === false) {
        throw new Error(mensagemDePayload(dado) || (await mensagemErroResposta(res, 'Falha ao excluir.')))
      }
      avisar('Excluído.')
      await carregar()
    } catch (error) {
      avisar(error instanceof Error ? error.message : 'Falha ao excluir.')
    }
  }

  function badgeAlerta(alerta?: string) {
    if (alerta === 'VENCIDO') return 'bg-red-100 text-red-800'
    if (alerta === 'PROXIMO') return 'bg-amber-100 text-amber-800'
    return 'bg-emerald-100 text-emerald-800'
  }

  return (
    <PageShell>
      <PageTitle>Manutenção</PageTitle>
      <TransportesSubnav />

      <div className="mb-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setAba('preventiva')}
          className={`rounded-lg px-4 py-2 text-sm font-semibold ${
            aba === 'preventiva' ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground'
          }`}
        >
          Preventiva
        </button>
        <button
          type="button"
          onClick={() => setAba('corretiva')}
          className={`rounded-lg px-4 py-2 text-sm font-semibold ${
            aba === 'corretiva' ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground'
          }`}
        >
          Corretiva / OS
        </button>
      </div>

      {aba === 'preventiva' ? (
        <>
          {alertasUrgentes.length > 0 ? (
            <Panel className="mb-4 border-amber-300/80 bg-amber-50/70">
              <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold text-amber-950">Alertas preventivos</h2>
                  <p className="text-sm text-amber-900/80">
                    {alertasUrgentes.filter((a) => a.alerta === 'VENCIDO').length} vencido(s) ·{' '}
                    {alertasUrgentes.filter((a) => a.alerta === 'PROXIMO').length} próximo(s) — ordenados por
                    urgência.
                  </p>
                </div>
              </div>
              <ul className="divide-y divide-amber-200/80">
                {alertasUrgentes.map((item) => (
                  <li
                    key={`alerta-${item.id}`}
                    className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-amber-950">
                        {item.placa} · {item.itemServico}
                      </p>
                      <p className="text-xs text-amber-900/80">
                        {rotuloAlertaKm(item.alerta)}
                        {item.rotuloRestante ? ` · ${item.rotuloRestante}` : ''}
                        {item.hodometroAtual != null
                          ? ` · Atual ${item.hodometroAtual.toLocaleString('pt-BR')} km`
                          : ''}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`rounded px-2 py-0.5 text-xs font-bold ${badgeAlerta(item.alerta)}`}>
                        {item.rotuloRestante || rotuloAlertaKm(item.alerta)}
                      </span>
                      <PrimaryButton onClick={() => abrirRegistrarTroca(item)}>
                        Registrar troca / Baixar
                      </PrimaryButton>
                    </div>
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}

          <Panel>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold">Grade por sistema</h2>
                <p className="text-sm text-muted-foreground">
                  Alerta quando o hodômetro atual se aproxima ou ultrapassa o km de troca.
                </p>
              </div>
              <PrimaryButton onClick={() => abrirPrev()}>
                <span className="inline-flex items-center gap-2">
                  <Plus className="size-4" /> Novo lançamento
                </span>
              </PrimaryButton>
            </div>

            <div className="mb-4 grid gap-3 sm:grid-cols-3">
              <label className="block">
                <span className="text-sm font-semibold">Sistema</span>
                <select
                  value={filtroSistema}
                  onChange={(e) => setFiltroSistema(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-lg border border-input bg-card px-3 text-sm font-semibold"
                >
                  <option value="">Todos</option>
                  {SISTEMAS_PREVENTIVA.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-sm font-semibold">Placa</span>
                <select
                  value={filtroPlaca}
                  onChange={(e) => setFiltroPlaca(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-lg border border-input bg-card px-3 text-sm font-semibold"
                >
                  <option value="">Todas</option>
                  {veiculos.map((v) => (
                    <option key={v.id} value={v.placa}>
                      {v.placa}
                    </option>
                  ))}
                </select>
              </label>
              <div className="flex items-end">
                <button
                  type="button"
                  onClick={() => setSoAlertas((v) => !v)}
                  aria-pressed={soAlertas}
                  className={`h-11 w-full rounded-lg border px-3 text-sm font-semibold transition-colors ${
                    soAlertas
                      ? 'border-amber-500 bg-amber-100 text-amber-950'
                      : 'border-input bg-card text-foreground'
                  }`}
                >
                  {soAlertas ? 'Mostrando só alertas' : 'Mostrar só alertas (Vencido/Próximo)'}
                </button>
              </div>
            </div>

            {carregando ? (
              <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" /> Carregando…
              </div>
            ) : (
              <>
                {/* Cards mobile */}
                <ul className="space-y-3 sm:hidden">
                  {gradePreventivas.length === 0 ? (
                    <li className="text-sm text-muted-foreground">
                      {soAlertas ? 'Nenhum alerta no filtro.' : 'Sem lançamentos.'}
                    </li>
                  ) : (
                    gradePreventivas.map((item) => (
                      <li key={`m-${item.id}`} className="rounded-xl border border-border bg-card p-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-semibold">
                              {item.placa} · {item.itemServico}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {item.sistema} · {formatDataBr(item.data)}
                              {item.hodometroAtual != null
                                ? ` · Atual ${item.hodometroAtual.toLocaleString('pt-BR')}`
                                : ''}
                            </p>
                          </div>
                          <span className={`shrink-0 rounded px-2 py-0.5 text-xs font-bold ${badgeAlerta(item.alerta)}`}>
                            {item.rotuloRestante || rotuloAlertaKm(item.alerta)}
                          </span>
                        </div>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {(item.alerta === 'VENCIDO' || item.alerta === 'PROXIMO') && (
                            <GhostButton onClick={() => abrirRegistrarTroca(item)}>Registrar troca</GhostButton>
                          )}
                          <RowIconActions
                            onEdit={() => abrirPrev(item)}
                            onDelete={() => void excluirPrev(item.id)}
                          />
                        </div>
                      </li>
                    ))
                  )}
                </ul>

                <div className="hidden gap-4 sm:grid lg:grid-cols-2">
                  {SISTEMAS_PREVENTIVA.filter((s) => !filtroSistema || s.value === filtroSistema).map((sistema) => {
                    const itens = porSistema.get(sistema.value) || []
                    if (soAlertas && itens.length === 0) return null
                    return (
                      <div key={sistema.value} className="rounded-xl border border-border p-4">
                        <div className="mb-3 flex items-center justify-between gap-2">
                          <p className="font-bold">{sistema.label}</p>
                          <button
                            type="button"
                            className="text-sm font-semibold text-primary hover:underline"
                            onClick={() => abrirPrev(undefined, sistema.value)}
                          >
                            + Item
                          </button>
                        </div>
                        {itens.length === 0 ? (
                          <p className="text-sm text-muted-foreground">Sem lançamentos.</p>
                        ) : (
                          <ul className="divide-y divide-border text-sm">
                            {itens.map((item) => (
                              <li key={item.id} className="py-2">
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                  <div>
                                    <p className="font-semibold">
                                      {item.placa} · {item.itemServico}
                                    </p>
                                    <p className="text-xs text-muted-foreground">
                                      {formatDataBr(item.data)} · KM {item.hodometro.toLocaleString('pt-BR')}
                                      {item.validadeEm
                                        ? ` · Validade ${formatDataBr(item.validadeEm)}`
                                        : item.kmTroca != null
                                          ? ` · Troca em ${item.kmTroca.toLocaleString('pt-BR')}`
                                          : ''}
                                      {!item.validadeEm && item.hodometroAtual != null
                                        ? ` · Atual ${item.hodometroAtual.toLocaleString('pt-BR')}`
                                        : ''}
                                    </p>
                                  </div>
                                  <div className="flex flex-col items-end gap-1">
                                    <span
                                      className={`rounded px-2 py-0.5 text-xs font-bold ${badgeAlerta(item.alerta)}`}
                                    >
                                      {rotuloAlertaKm(item.alerta)}
                                    </span>
                                    {item.rotuloRestante ? (
                                      <span
                                        className={`rounded px-2 py-0.5 text-xs font-semibold ${badgeAlerta(item.alerta)}`}
                                      >
                                        {item.rotuloRestante}
                                      </span>
                                    ) : null}
                                  </div>
                                </div>
                                <div className="mt-1 flex flex-wrap items-center gap-2">
                                  {(item.alerta === 'VENCIDO' || item.alerta === 'PROXIMO') && (
                                    <GhostButton onClick={() => abrirRegistrarTroca(item)}>
                                      Registrar troca
                                    </GhostButton>
                                  )}
                                  <RowIconActions
                                    onEdit={() => abrirPrev(item)}
                                    onDelete={() => void excluirPrev(item.id)}
                                  />
                                </div>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )
                  })}
                </div>
              </>
            )}
          </Panel>
        </>
      ) : (
        <>
          <section className="mb-4 rounded-2xl border border-border bg-card p-4 sm:max-w-sm">
            <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Custo no filtro</p>
            <p className="mt-2 text-2xl font-black">
              {carregando ? <Loader2 className="size-5 animate-spin" /> : formatBRL(totalCorr)}
            </p>
          </section>

          <Panel>
            <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h2 className="text-lg font-bold">Ordens e corretivas</h2>
                <p className="text-sm text-muted-foreground">Histórico com lançamento no financeiro.</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={filtroVeiculo}
                  onChange={(event) => setFiltroVeiculo(event.target.value)}
                  className="h-10 rounded-lg border border-input bg-card px-3 text-sm font-semibold outline-none focus:border-primary"
                >
                  <option value="">Todos os veículos</option>
                  {veiculos.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.placa}
                    </option>
                  ))}
                </select>
                <PrimaryButton onClick={abrirCorr}>
                  <span className="inline-flex items-center gap-2">
                    <Plus className="size-4" /> Nova OS
                  </span>
                </PrimaryButton>
              </div>
            </div>

            {carregando ? (
              <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" /> Carregando…
              </div>
            ) : listaCorr.length === 0 ? (
              <p className="py-6 text-sm text-muted-foreground">
                Nenhuma manutenção.{' '}
                {!veiculos.length ? (
                  <Link href="/transportes/veiculos" className="font-semibold text-primary hover:underline">
                    Cadastre um veículo
                  </Link>
                ) : null}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200">
                      <th className={TH_LANCAMENTO}>Data</th>
                      <th className={TH_LANCAMENTO}>Veículo</th>
                      <th className={TH_LANCAMENTO}>Tipo</th>
                      <th className={TH_LANCAMENTO}>Descrição</th>
                      <th className={`${TH_LANCAMENTO} text-right`}>Valor</th>
                      <th className={`${TH_LANCAMENTO} text-right`}>Próx. KM / validade</th>
                      <th className={TH_LANCAMENTO}>Anexo</th>
                      <th className={`${TH_LANCAMENTO} text-right`}>Ações</th>
                    </tr>
                  </thead>
                  <tbody>
                    {listaCorr.map((item) => (
                      <tr key={item.id} className="border-b border-slate-100 last:border-b-0 hover:bg-slate-50/80">
                        <td className={TD_LANCAMENTO}>{formatDataBr(item.data)}</td>
                        <td className={`${TD_LANCAMENTO} font-semibold`}>{item.veiculo?.placa || '—'}</td>
                        <td className={TD_LANCAMENTO}>
                          {TIPOS_MANUTENCAO.find((t) => t.value === item.tipo)?.label || item.tipo}
                        </td>
                        <td className={TD_LANCAMENTO}>
                          {item.descricao}
                          {item.oficina ? <div className="text-muted-foreground">{item.oficina}</div> : null}
                        </td>
                        <td className={`${TD_LANCAMENTO_NUM} font-semibold`}>{formatBRL(item.valor)}</td>
                        <td className={TD_LANCAMENTO_NUM}>
                          {item.proximaRevisaoData
                            ? formatDataBr(item.proximaRevisaoData)
                            : item.proximaRevisaoKm != null
                              ? `${item.proximaRevisaoKm.toLocaleString('pt-BR')} km`
                              : '—'}
                        </td>
                        <td className={TD_LANCAMENTO}>
                          {(() => {
                            const anexos = listaArquivosValor(item.anexoArquivo)
                            if (!anexos.length) return '—'
                            return (
                              <div className="flex flex-wrap gap-2">
                                {anexos.map((href, i) => (
                                  <a
                                    key={`${href}-${i}`}
                                    href={href}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-sm font-semibold text-primary hover:underline"
                                  >
                                    {anexos.length > 1 ? `Abrir ${i + 1}` : 'Abrir'}
                                  </a>
                                ))}
                              </div>
                            )
                          })()}
                        </td>
                        <td className={TD_LANCAMENTO_ACOES}>
                          <RowIconActions
                            onEdit={() => abrirCorr(item)}
                            onDelete={() => void excluirCorr(item.id)}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </>
      )}

      {abertoPrev ? (
        <Modal
          title={editandoPrev ? 'Editar preventiva' : 'Nova preventiva'}
          onClose={() => !salvando && setAbertoPrev(false)}
          footer={
            <>
              <GhostButton onClick={() => setAbertoPrev(false)}>Cancelar</GhostButton>
              <NextButton onClick={() => void salvarPrev()} disabled={salvando}>
                {salvando ? 'Salvando…' : 'Salvar'}
              </NextButton>
            </>
          }
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="text-sm font-semibold">
                Data <span className="text-destructive">*</span>
              </span>
              <InputDataBR
                value={formPrev.data}
                onChange={(data) => setFormPrev((f) => ({ ...f, data }))}
                className="mt-1.5"
              />
            </label>
            <label className="block">
              <span className="text-sm font-semibold">Sistema</span>
              <select
                value={formPrev.sistema}
                onChange={(e) => setFormPrev((f) => ({ ...f, sistema: e.target.value }))}
                className="mt-1.5 h-10 w-full rounded-lg border border-input bg-card px-3 text-sm font-semibold"
              >
                {SISTEMAS_PREVENTIVA.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-sm font-semibold">
                Placa <span className="text-destructive">*</span>
              </span>
              <select
                value={formPrev.placa}
                onChange={(e) => {
                  const v = veiculos.find((x) => x.placa === e.target.value)
                  setFormPrev((f) => ({
                    ...f,
                    placa: e.target.value,
                    hodometro: v ? String(v.hodometroAtual || '') : f.hodometro,
                  }))
                }}
                className="mt-1.5 h-10 w-full rounded-lg border border-input bg-card px-3 text-sm font-semibold"
              >
                <option value="">Selecione</option>
                {veiculos.map((v) => (
                  <option key={v.id} value={v.placa}>
                    {v.placa} ({v.hodometroAtual.toLocaleString('pt-BR')} km)
                  </option>
                ))}
              </select>
            </label>
            <Field
              label="Hodômetro"
              value={formPrev.hodometro}
              onChange={(hodometro) => setFormPrev((f) => ({ ...f, hodometro }))}
              required
              error={erros && formPrev.hodometro === ''}
            />
            <div className="sm:col-span-2">
              <Field
                label="Item / serviço"
                value={formPrev.itemServico}
                onChange={(itemServico) => setFormPrev((f) => ({ ...f, itemServico }))}
                required
                error={erros && !formPrev.itemServico.trim()}
              />
            </div>
            {formPrev.sistema === 'ELETRICA' || formPrev.validadeEm ? (
              <label className="block">
                <span className="text-sm font-semibold">Validade</span>
                <InputDataBR
                  value={formPrev.validadeEm}
                  onChange={(validadeEm) =>
                    setFormPrev((f) => ({ ...f, validadeEm, kmTroca: '' }))
                  }
                  className="mt-1.5"
                />
              </label>
            ) : (
              <Field
                label="KM troca (alerta)"
                value={formPrev.kmTroca}
                onChange={(kmTroca) => setFormPrev((f) => ({ ...f, kmTroca }))}
              />
            )}
            <Field label="Qtd" value={formPrev.qtd} onChange={(qtd) => setFormPrev((f) => ({ ...f, qtd }))} />
            <Field label="Oficina" value={formPrev.oficina} onChange={(oficina) => setFormPrev((f) => ({ ...f, oficina }))} />
            <Field label="Doc / OS" value={formPrev.doc} onChange={(doc) => setFormPrev((f) => ({ ...f, doc }))} />
          </div>
        </Modal>
      ) : null}

      {abertoCorr ? (
        <Modal
          title={editandoCorr ? 'Editar OS / corretiva' : 'Nova OS / corretiva'}
          onClose={() => !salvando && setAbertoCorr(false)}
          footer={
            <>
              <GhostButton onClick={() => setAbertoCorr(false)}>Cancelar</GhostButton>
              <NextButton onClick={() => void salvarCorr()} disabled={salvando}>
                {salvando ? 'Salvando…' : 'Salvar'}
              </NextButton>
            </>
          }
        >
          <div className="grid gap-4">
            <label className="block">
              <span className="text-sm font-semibold">
                Veículo <span className="text-destructive">*</span>
              </span>
              <select
                value={formCorr.veiculoId}
                onChange={(event) => {
                  const id = event.target.value
                  const veiculo = veiculos.find((item) => item.id === id)
                  setFormCorr((a) => ({
                    ...a,
                    veiculoId: id,
                    hodometro: veiculo ? String(veiculo.hodometroAtual || '') : a.hodometro,
                  }))
                }}
                className={`mt-1.5 h-10 w-full rounded-lg border bg-card px-3 text-sm outline-none focus:border-primary ${
                  erros && !formCorr.veiculoId ? 'border-destructive' : 'border-input'
                }`}
              >
                <option value="">Selecione</option>
                {veiculos.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.placa}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-sm font-semibold">Tipo</span>
              <select
                value={formCorr.tipo}
                onChange={(event) => {
                  const tipo = event.target.value
                  setFormCorr((a) => ({
                    ...a,
                    tipo,
                    proximaRevisaoKm: ehManutencaoPorValidade(tipo) ? '' : a.proximaRevisaoKm,
                  }))
                }}
                className="mt-1.5 h-10 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus:border-primary"
              >
                {TIPOS_MANUTENCAO.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            <Field
              label="Descrição"
              value={formCorr.descricao}
              onChange={(descricao) => setFormCorr((a) => ({ ...a, descricao }))}
              required
              error={erros && !formCorr.descricao.trim()}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="text-sm font-semibold">
                  Data <span className="text-destructive">*</span>
                </span>
                <InputDataBR
                  value={formCorr.data}
                  onChange={(data) => setFormCorr((a) => ({ ...a, data }))}
                  className="mt-1.5"
                />
              </label>
              <Field
                label="Hodômetro"
                value={formCorr.hodometro}
                onChange={(hodometro) => setFormCorr((a) => ({ ...a, hodometro }))}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Valor (R$)"
                value={formCorr.valor}
                onChange={(valor) => setFormCorr((a) => ({ ...a, valor }))}
                placeholder="0,00"
              />
              {ehManutencaoPorValidade(formCorr.tipo) ? (
                <label className="block">
                  <span className="text-sm font-semibold">Validade</span>
                  <InputDataBR
                    value={formCorr.proximaRevisaoData}
                    onChange={(proximaRevisaoData) =>
                      setFormCorr((a) => ({
                        ...a,
                        proximaRevisaoData,
                        proximaRevisaoKm: '',
                      }))
                    }
                    className="mt-1.5"
                  />
                </label>
              ) : (
                <Field
                  label="Próxima revisão (km)"
                  value={formCorr.proximaRevisaoKm}
                  onChange={(proximaRevisaoKm) => setFormCorr((a) => ({ ...a, proximaRevisaoKm }))}
                />
              )}
            </div>
            <Field label="Oficina" value={formCorr.oficina} onChange={(oficina) => setFormCorr((a) => ({ ...a, oficina }))} />
            <div className="sm:col-span-2">
              <ArquivoLocalMultiField
                label="Anexo OS / recibo"
                pasta="comprovantes"
                botaoTexto="Anexar arquivo"
                values={formCorr.anexoArquivo}
                onChange={(anexoArquivo) => setFormCorr((a) => ({ ...a, anexoArquivo }))}
                metaDocumentos={() => {
                  const veiculo = veiculos.find((v) => v.id === formCorr.veiculoId)
                  const descricao = formCorr.descricao.trim() || 'OS'
                  return {
                    titulo: `OS · ${formCorr.data} · ${veiculo?.placa || 'SEM-PLACA'} · ${descricao}`.slice(0, 180),
                    dataEmissao: formCorr.data,
                    veiculoId: formCorr.veiculoId || undefined,
                    categoria: 'COMPROVANTES',
                    subcategoria: 'Ordens de serviço',
                  }
                }}
              />
            </div>
          </div>
        </Modal>
      ) : null}

      <Toast message={toast.text} tick={toast.tick} />
    </PageShell>
  )
}

export default function TransportesManutencaoPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto flex w-full max-w-none items-center gap-2 px-4 py-10 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Carregando…
        </div>
      }
    >
      <ManutencaoConteudo />
    </Suspense>
  )
}
