'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Loader2, Plus, Trash2 } from 'lucide-react'
import {
  Field,
  GhostButton,
  ListCard,
  ListCardActionButton,
  ListCardActions,
  ListCardHeader,
  ListCardMeta,
  Modal,
  NextButton,
  PageShell,
  PageTitle,
  Panel,
  PrimaryButton,
  RowIconActions,
  Toast,
} from '@/components/cadastro-ui'

import { InputDataBR } from '@/components/padrao'
import { PlantioSubnav } from '@/components/plantio/plantio-subnav'
import {
  TIPOS_OPERACAO,
  formatBRL,
  formatDataBr,
  formatHa,
  hojeInputDate,
  numeroBr,
  paraInputDate,
  rotuloOperacao,
  type ItemEstoqueDto,
  type OperacaoDto,
  type SafraDto,
  type TalhaoDto,
} from '@/lib/plantio'
import { mensagemDePayload, mensagemErroResposta } from '@/lib/api-cliente'

type LinhaInsumo = {
  key: string
  itemEstoqueId: string
  modo: 'total' | 'dose_ha'
  quantidade: string
  dosePorHectare: string
}

function formVazio() {
  return {
    id: '' as string,
    safraId: '',
    talhaoId: '',
    tipoOperacao: 'PLANTIO',
    dataOperacao: hojeInputDate(),
    observacao: '',
    insumos: [
      {
        key: crypto.randomUUID(),
        itemEstoqueId: '',
        modo: 'total' as const,
        quantidade: '',
        dosePorHectare: '',
      },
    ] as LinhaInsumo[],
  }
}

export default function PlantioOperacoesPage() {
  const [operacoes, setOperacoes] = useState<OperacaoDto[]>([])
  const [safras, setSafras] = useState<SafraDto[]>([])
  const [talhoes, setTalhoes] = useState<TalhaoDto[]>([])
  const [insumos, setInsumos] = useState<ItemEstoqueDto[]>([])
  const [filtroSafra, setFiltroSafra] = useState('')
  const [filtroTalhao, setFiltroTalhao] = useState('')
  const [carregando, setCarregando] = useState(true)
  const [carregandoListas, setCarregandoListas] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [aberto, setAberto] = useState(false)
  const [form, setForm] = useState(() => formVazio())
  const [erros, setErros] = useState(false)
  const [toast, setToast] = useState({ text: '', tick: 0 })

  const avisar = useCallback((text: string) => setToast({ text, tick: Date.now() }), [])

  const carregarListas = useCallback(async () => {
    setCarregandoListas(true)
    try {
      const [resSafras, resTalhoes, resEstoque] = await Promise.all([
        fetch('/api/plantio/safras', { cache: 'no-store' }),
        fetch('/api/plantio/talhoes', { cache: 'no-store' }),
        fetch('/api/estoque', { cache: 'no-store' }),
      ])
      if (!resSafras.ok) throw new Error(await mensagemErroResposta(resSafras, 'Não foi possível carregar listas.'))
      if (!resTalhoes.ok) throw new Error(await mensagemErroResposta(resTalhoes, 'Não foi possível carregar listas.'))
      if (!resEstoque.ok) throw new Error(await mensagemErroResposta(resEstoque, 'Não foi possível carregar listas.'))
      const dadoSafras = (await resSafras.json()) as { safras: SafraDto[] }
      const dadoTalhoes = (await resTalhoes.json()) as { talhoes: TalhaoDto[] }
      const dadoEstoque = (await resEstoque.json()) as { itens: ItemEstoqueDto[] }
      setSafras(dadoSafras.safras || [])
      setTalhoes(dadoTalhoes.talhoes || [])
      setInsumos((dadoEstoque.itens || []).filter((i) => i.categoria !== 'GRAO_COLHEITA'))
    } catch (error) {
      avisar(error instanceof Error ? error.message : 'Falha ao carregar seletores.')
    } finally {
      setCarregandoListas(false)
    }
  }, [avisar])

  const carregarOperacoes = useCallback(async () => {
    setCarregando(true)
    try {
      const params = new URLSearchParams()
      if (filtroSafra) params.set('safraId', filtroSafra)
      if (filtroTalhao) params.set('talhaoId', filtroTalhao)
      const qs = params.toString()
      const res = await fetch(`/api/plantio/operacoes${qs ? `?${qs}` : ''}`, { cache: 'no-store' })
      if (!res.ok) throw new Error(await mensagemErroResposta(res, 'Não foi possível carregar operações.'))
      const dado = (await res.json()) as { operacoes: OperacaoDto[] }
      setOperacoes((dado.operacoes || []).filter((o) => o.tipoOperacao !== 'COLHEITA'))
    } catch (error) {
      avisar(error instanceof Error ? error.message : 'Falha ao carregar histórico.')
    } finally {
      setCarregando(false)
    }
  }, [avisar, filtroSafra, filtroTalhao])

  useEffect(() => {
    void carregarListas()
  }, [carregarListas])

  useEffect(() => {
    void carregarOperacoes()
  }, [carregarOperacoes])

  const talhoesDaSafra = useMemo(
    () => talhoes.filter((item) => !form.safraId || item.safraId === form.safraId),
    [talhoes, form.safraId],
  )

  const talhaoSelecionado = talhoes.find((item) => item.id === form.talhaoId)
  const areaHa = talhaoSelecionado?.areaHectares || 0

  function abrir(op?: OperacaoDto) {
    if (op) {
      const saidas = (op.insumosUsados || []).filter(
        (m) => !m.tipo || m.tipo === 'SAIDA' || m.origem === 'APLICACAO_CAMPO',
      )
      const areaOp = op.talhao?.areaHectares || areaHa || 0
      const linhas: LinhaInsumo[] =
        saidas.length > 0
          ? saidas.map((m) => ({
              key: crypto.randomUUID(),
              itemEstoqueId: m.item?.id || '',
              modo: 'total' as const,
              quantidade: String(m.quantidade || ''),
              dosePorHectare:
                areaOp > 0 ? String(Number((m.quantidade / areaOp).toFixed(4))) : '',
            }))
          : formVazio().insumos
      setForm({
        id: op.id,
        safraId: op.safraId,
        talhaoId: op.talhaoId,
        tipoOperacao: op.tipoOperacao,
        dataOperacao: paraInputDate(op.dataOperacao),
        observacao: op.observacao || '',
        insumos: linhas,
      })
    } else {
      setForm({
        ...formVazio(),
        safraId: filtroSafra || safras[0]?.id || '',
        talhaoId: filtroTalhao || '',
      })
    }
    setErros(false)
    setAberto(true)
  }

  async function excluir(id: string) {
    if (!window.confirm('Excluir esta operação? O estoque será estornado.')) return
    try {
      const res = await fetch(`/api/plantio/operacoes?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
      const dado = (await res.json()) as { ok?: boolean; erro?: string }
      if (!res.ok || dado.ok === false) {
        throw new Error(
          mensagemDePayload(dado) || (await mensagemErroResposta(res, 'Não foi possível excluir.')),
        )
      }
      avisar('Operação excluída · estoque estornado.')
      await Promise.all([carregarOperacoes(), carregarListas()])
    } catch (error) {
      avisar(error instanceof Error ? error.message : 'Falha ao excluir.')
    }
  }

  function montarPayload(permitirSaldoNegativo = false) {
    return {
      id: form.id || undefined,
      safraId: form.safraId,
      talhaoId: form.talhaoId,
      tipoOperacao: form.tipoOperacao,
      dataOperacao: form.dataOperacao,
      observacao: form.observacao.trim() || null,
      permitirSaldoNegativo,
      insumos: form.insumos.map((linha) => ({
        itemEstoqueId: linha.itemEstoqueId,
        modo: linha.modo,
        quantidade: linha.modo === 'total' ? numeroBr(linha.quantidade) : undefined,
        dosePorHectare: linha.modo === 'dose_ha' ? numeroBr(linha.dosePorHectare) : undefined,
      })),
    }
  }

  function validarForm() {
    if (!form.safraId || !form.talhaoId || !form.tipoOperacao || !form.dataOperacao) return false
    if (!form.insumos.length) return false
    for (const linha of form.insumos) {
      if (!linha.itemEstoqueId) return false
      if (linha.modo === 'total' && !(numeroBr(linha.quantidade) > 0)) return false
      if (linha.modo === 'dose_ha' && !(numeroBr(linha.dosePorHectare) > 0)) return false
    }
    return true
  }

  async function salvar(permitirSaldoNegativo = false) {
    if (!validarForm()) {
      setErros(true)
      return
    }
    setSalvando(true)
    try {
      const editando = Boolean(form.id)
      const res = await fetch('/api/plantio/operacoes', {
        method: editando ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(montarPayload(permitirSaldoNegativo)),
      })
      const dado = (await res.json()) as {
        ok?: boolean
        erro?: string
        exigeConfirmacao?: boolean
        custoOperacao?: number
        saldoNegativo?: boolean
      }
      if (res.status === 409 && dado.exigeConfirmacao && !permitirSaldoNegativo) {
        const ok = window.confirm(
          `${mensagemDePayload(dado) || 'Saldo insuficiente.'}\n\nConfirmar mesmo assim (saldo negativo)?`,
        )
        if (ok) {
          await salvar(true)
          return
        }
        return
      }
      if (!res.ok || dado.ok === false) {
        throw new Error(
          mensagemDePayload(dado) ||
            (await mensagemErroResposta(res, 'Não foi possível registrar a operação.')),
        )
      }
      setAberto(false)
      const partes = [editando ? 'Operação atualizada' : 'Operação registrada', 'estoque sincronizado']
      if (dado.custoOperacao != null) partes.push(`custo ${formatBRL(dado.custoOperacao)}`)
      if (dado.saldoNegativo) partes.push('atenção: saldo negativo')
      avisar(`${partes.join(' · ')}.`)
      await Promise.all([carregarOperacoes(), carregarListas()])
    } catch (error) {
      avisar(error instanceof Error ? error.message : 'Falha ao salvar.')
    } finally {
      setSalvando(false)
    }
  }

  function custoLinha(op: OperacaoDto) {
    return (op.insumosUsados || []).reduce((s, m) => s + m.quantidade * m.valorUnitario, 0)
  }

  return (
    <PageShell>
      <PageTitle>Operações de campo</PageTitle>
      <PlantioSubnav />

      <Panel>
        <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-lg font-bold text-foreground">Histórico</h2>
            <p className="text-sm text-muted-foreground">
              Plantio, adubação e pulverização com baixa automática de insumos no estoque.
            </p>
          </div>
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
            <select
              value={filtroSafra}
              disabled={carregandoListas}
              onChange={(event) => {
                setFiltroSafra(event.target.value)
                setFiltroTalhao('')
              }}
              className="h-11 w-full rounded-lg border border-input bg-card px-3 text-sm font-semibold outline-none focus:border-primary disabled:opacity-60 sm:w-auto"
            >
              <option value="">{carregandoListas ? 'Carregando safras…' : 'Todas as safras'}</option>
              {safras.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.nome}
                </option>
              ))}
            </select>
            <select
              value={filtroTalhao}
              disabled={carregandoListas}
              onChange={(event) => setFiltroTalhao(event.target.value)}
              className="h-11 w-full rounded-lg border border-input bg-card px-3 text-sm font-semibold outline-none focus:border-primary disabled:opacity-60 sm:w-auto"
            >
              <option value="">Todos os talhões</option>
              {talhoes
                .filter((item) => !filtroSafra || item.safraId === filtroSafra)
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.nome}
                  </option>
                ))}
            </select>
            <PrimaryButton onClick={() => abrir()}>
              <span className="inline-flex items-center gap-2">
                <Plus className="size-4" /> Lançar operação
              </span>
            </PrimaryButton>
          </div>
        </div>

        {carregando ? (
          <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Carregando operações…
          </div>
        ) : operacoes.length === 0 ? (
          <p className="py-6 text-sm text-muted-foreground">Nenhuma operação registrada neste filtro.</p>
        ) : (
          <>
            <ul className="grid min-w-0 gap-3 sm:hidden">
              {operacoes.map((item) => (
                <ListCard key={item.id}>
                  <ListCardHeader
                    title={rotuloOperacao(item.tipoOperacao)}
                    subtitle={`${item.safra?.nome || '—'} · ${item.talhao?.nome || '—'}`}
                    badge={
                      <span className="text-xs font-bold tabular-nums">{formatBRL(custoLinha(item))}</span>
                    }
                  />
                  <dl className="mt-3 space-y-1.5">
                    <ListCardMeta label="Data" value={formatDataBr(item.dataOperacao)} />
                    <ListCardMeta
                      label="Insumos"
                      value={
                        (item.insumosUsados || [])
                          .map(
                            (m) =>
                              `${m.item?.nome || 'Item'} (${m.quantidade.toLocaleString('pt-BR', {
                                maximumFractionDigits: 3,
                              })})`,
                          )
                          .join(', ') || '—'
                      }
                    />
                  </dl>
                  <ListCardActions>
                    <ListCardActionButton onClick={() => abrir(item)}>Editar</ListCardActionButton>
                    <ListCardActionButton danger onClick={() => void excluir(item.id)}>
                      Excluir
                    </ListCardActionButton>
                  </ListCardActions>
                </ListCard>
              ))}
            </ul>
            <div className="hidden overflow-x-auto sm:block">
              <table className="min-w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-muted-foreground">
                    <th className="px-2 py-2 font-semibold">Data</th>
                    <th className="px-2 py-2 font-semibold">Operação</th>
                    <th className="px-2 py-2 font-semibold">Safra / Talhão</th>
                    <th className="px-2 py-2 font-semibold">Insumos</th>
                    <th className="px-2 py-2 font-semibold">Custo</th>
                    <th className="px-2 py-2 font-semibold">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {operacoes.map((item) => (
                    <tr key={item.id} className="border-b border-border/70">
                      <td className="px-2 py-3">{formatDataBr(item.dataOperacao)}</td>
                      <td className="px-2 py-3 font-semibold">{rotuloOperacao(item.tipoOperacao)}</td>
                      <td className="px-2 py-3">
                        <div>{item.safra?.nome}</div>
                        <div className="text-muted-foreground">
                          {item.talhao?.nome} · {formatHa(item.talhao?.areaHectares || 0)}
                        </div>
                      </td>
                      <td className="px-2 py-3">
                        {(item.insumosUsados || []).map((m) => (
                          <div key={m.id}>
                            {m.item?.nome || '—'} ·{' '}
                            {m.quantidade.toLocaleString('pt-BR', { maximumFractionDigits: 3 })}{' '}
                            {m.item?.unidadeMedida || ''}
                          </div>
                        ))}
                      </td>
                      <td className="px-2 py-3">{formatBRL(custoLinha(item))}</td>
                      <td className="px-2 py-3">
                        <RowIconActions
                          onEdit={() => abrir(item)}
                          onDelete={() => void excluir(item.id)}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Panel>

      {aberto ? (
        <Modal
          title={form.id ? 'Editar operação' : 'Lançamento de campo'}
          onClose={() => !salvando && setAberto(false)}
          footer={
            <>
              <GhostButton onClick={() => setAberto(false)}>Cancelar</GhostButton>
              <NextButton onClick={() => void salvar()} disabled={salvando || carregandoListas}>
                {salvando ? 'Salvando…' : form.id ? 'Salvar e recalcular estoque' : 'Registrar e baixar estoque'}
              </NextButton>
            </>
          }
        >
          {carregandoListas ? (
            <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Carregando…
            </div>
          ) : (
            <div className="grid max-h-[70vh] gap-4 overflow-y-auto pr-1">
              <label className="block">
                <span className="text-sm font-semibold">
                  Safra <span className="text-destructive">*</span>
                </span>
                <select
                  value={form.safraId}
                  onChange={(event) =>
                    setForm((atual) => ({ ...atual, safraId: event.target.value, talhaoId: '' }))
                  }
                  className={`mt-1.5 h-11 w-full rounded-lg border bg-card px-3 text-sm ${
                    erros && !form.safraId ? 'border-destructive' : 'border-input'
                  }`}
                >
                  <option value="">Selecione</option>
                  {safras.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.nome} ({item.cultura})
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="text-sm font-semibold">
                  Talhão <span className="text-destructive">*</span>
                </span>
                <select
                  value={form.talhaoId}
                  onChange={(event) => setForm((atual) => ({ ...atual, talhaoId: event.target.value }))}
                  className={`mt-1.5 h-11 w-full rounded-lg border bg-card px-3 text-sm ${
                    erros && !form.talhaoId ? 'border-destructive' : 'border-input'
                  }`}
                >
                  <option value="">Selecione</option>
                  {talhoesDaSafra.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.nome} — {formatHa(item.areaHectares)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="text-sm font-semibold">Tipo de operação</span>
                <select
                  value={form.tipoOperacao}
                  onChange={(event) => setForm((atual) => ({ ...atual, tipoOperacao: event.target.value }))}
                  className="mt-1.5 h-11 w-full rounded-lg border border-input bg-card px-3 text-sm"
                >
                  {TIPOS_OPERACAO.filter((t) => t.value !== 'COLHEITA').map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>

              <div className="space-y-3 rounded-xl border border-border p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold">Insumos do estoque</p>
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 text-xs font-bold text-primary"
                    onClick={() =>
                      setForm((atual) => ({
                        ...atual,
                        insumos: [
                          ...atual.insumos,
                          {
                            key: crypto.randomUUID(),
                            itemEstoqueId: '',
                            modo: 'total',
                            quantidade: '',
                            dosePorHectare: '',
                          },
                        ],
                      }))
                    }
                  >
                    <Plus className="size-3.5" /> Adicionar
                  </button>
                </div>

                {form.insumos.map((linha, idx) => {
                  const item = insumos.find((i) => i.id === linha.itemEstoqueId)
                  const totalPrevisto =
                    linha.modo === 'dose_ha' && areaHa > 0
                      ? (numeroBr(linha.dosePorHectare) || 0) * areaHa
                      : numeroBr(linha.quantidade) || 0
                  const dosePrevista =
                    linha.modo === 'total' && areaHa > 0
                      ? (numeroBr(linha.quantidade) || 0) / areaHa
                      : numeroBr(linha.dosePorHectare) || 0
                  return (
                    <div key={linha.key} className="rounded-lg border border-border/70 bg-muted/20 p-3">
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-xs font-bold text-muted-foreground">Insumo {idx + 1}</span>
                        {form.insumos.length > 1 ? (
                          <button
                            type="button"
                            className="text-destructive"
                            onClick={() =>
                              setForm((atual) => ({
                                ...atual,
                                insumos: atual.insumos.filter((l) => l.key !== linha.key),
                              }))
                            }
                          >
                            <Trash2 className="size-4" />
                          </button>
                        ) : null}
                      </div>
                      <label className="block">
                        <span className="text-xs font-semibold">Produto</span>
                        <select
                          value={linha.itemEstoqueId}
                          onChange={(event) =>
                            setForm((atual) => ({
                              ...atual,
                              insumos: atual.insumos.map((l) =>
                                l.key === linha.key
                                  ? { ...l, itemEstoqueId: event.target.value }
                                  : l,
                              ),
                            }))
                          }
                          className={`mt-1 h-10 w-full rounded-lg border bg-card px-2 text-sm ${
                            erros && !linha.itemEstoqueId ? 'border-destructive' : 'border-input'
                          }`}
                        >
                          <option value="">Selecione</option>
                          {insumos.map((i) => (
                            <option key={i.id} value={i.id}>
                              {i.nome} — saldo{' '}
                              {i.quantidade.toLocaleString('pt-BR', { maximumFractionDigits: 3 })}{' '}
                              {i.unidadeMedida}
                            </option>
                          ))}
                        </select>
                      </label>
                      <div className="mt-2 flex gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setForm((atual) => ({
                              ...atual,
                              insumos: atual.insumos.map((l) =>
                                l.key === linha.key ? { ...l, modo: 'total' } : l,
                              ),
                            }))
                          }
                          className={`flex-1 rounded-lg px-2 py-2 text-xs font-bold ${
                            linha.modo === 'total'
                              ? 'bg-primary text-primary-foreground'
                              : 'bg-muted text-foreground'
                          }`}
                        >
                          Qtd total
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setForm((atual) => ({
                              ...atual,
                              insumos: atual.insumos.map((l) =>
                                l.key === linha.key ? { ...l, modo: 'dose_ha' } : l,
                              ),
                            }))
                          }
                          className={`flex-1 rounded-lg px-2 py-2 text-xs font-bold ${
                            linha.modo === 'dose_ha'
                              ? 'bg-primary text-primary-foreground'
                              : 'bg-muted text-foreground'
                          }`}
                        >
                          Dose / ha
                        </button>
                      </div>
                      {linha.modo === 'total' ? (
                        <div className="mt-2">
                          <Field
                            label={`Quantidade total${item ? ` (${item.unidadeMedida})` : ''}`}
                            value={linha.quantidade}
                            onChange={(quantidade) =>
                              setForm((atual) => ({
                                ...atual,
                                insumos: atual.insumos.map((l) =>
                                  l.key === linha.key ? { ...l, quantidade } : l,
                                ),
                              }))
                            }
                            required
                            error={erros && !(numeroBr(linha.quantidade) > 0)}
                          />
                          <p className="mt-1 text-xs text-muted-foreground">
                            Dose equivalente:{' '}
                            {dosePrevista.toLocaleString('pt-BR', { maximumFractionDigits: 4 })}
                            {item ? ` ${item.unidadeMedida}` : ''}/ha
                          </p>
                        </div>
                      ) : (
                        <div className="mt-2">
                          <Field
                            label={`Dose por hectare${item ? ` (${item.unidadeMedida}/ha)` : ''}`}
                            value={linha.dosePorHectare}
                            onChange={(dosePorHectare) =>
                              setForm((atual) => ({
                                ...atual,
                                insumos: atual.insumos.map((l) =>
                                  l.key === linha.key ? { ...l, dosePorHectare } : l,
                                ),
                              }))
                            }
                            required
                            error={erros && !(numeroBr(linha.dosePorHectare) > 0)}
                          />
                          <p className="mt-1 text-xs text-muted-foreground">
                            Total na área {formatHa(areaHa)}:{' '}
                            {totalPrevisto.toLocaleString('pt-BR', { maximumFractionDigits: 3 })}
                            {item ? ` ${item.unidadeMedida}` : ''}
                          </p>
                        </div>
                      )}
                    </div>
                  )
                })}
                {!insumos.length ? (
                  <p className="text-xs text-muted-foreground">
                    Sem insumos.{' '}
                    <Link href="/estoque" className="font-semibold text-primary hover:underline">
                      Abrir estoque
                    </Link>
                  </p>
                ) : null}
              </div>

              <label className="block">
                <span className="text-sm font-semibold">
                  Data da operação <span className="text-destructive">*</span>
                </span>
                <InputDataBR
                  value={form.dataOperacao}
                  onChange={(dataOperacao) =>
                    setForm((atual) => ({ ...atual, dataOperacao }))
                  }
                  className="mt-1.5"
                  error={erros && !form.dataOperacao}
                />
              </label>

              <label className="block">
                <span className="text-sm font-semibold">Observações de campo</span>
                <textarea
                  value={form.observacao}
                  onChange={(event) =>
                    setForm((atual) => ({ ...atual, observacao: event.target.value }))
                  }
                  rows={3}
                  className="mt-1.5 w-full rounded-lg border border-input bg-card px-3 py-2 text-sm"
                />
              </label>
            </div>
          )}
        </Modal>
      ) : null}

      <Toast message={toast.text} tick={toast.tick} />
    </PageShell>
  )
}
