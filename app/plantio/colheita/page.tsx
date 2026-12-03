'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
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

import { InputDataBR } from '@/components/padrao'
import { PlantioSubnav } from '@/components/plantio/plantio-subnav'
import {
  formatBRL,
  formatDataBr,
  formatHa,
  hojeInputDate,
  numeroBr,
  type OperacaoDto,
  type SafraDto,
  type TalhaoDto,
} from '@/lib/plantio'
import { mensagemDePayload, mensagemErroResposta } from '@/lib/api-cliente'

type ItemEstoqueOpcao = {
  id: string
  nome: string
  categoria: string
  unidadeMedida: string
  quantidade: number
}

function formVazio() {
  return {
    safraId: '',
    talhaoId: '',
    itemEstoqueId: '',
    quantidadeColhida: '',
    unidadeMedida: 'KG',
    valorUnitario: '',
    dataOperacao: hojeInputDate(),
    observacao: '',
    entradaEstoque: true,
  }
}

export default function PlantioColheitaPage() {
  const [colheitas, setColheitas] = useState<OperacaoDto[]>([])
  const [safras, setSafras] = useState<SafraDto[]>([])
  const [talhoes, setTalhoes] = useState<TalhaoDto[]>([])
  const [graos, setGraos] = useState<ItemEstoqueOpcao[]>([])
  const [filtroSafra, setFiltroSafra] = useState('')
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
      const dadoEstoque = (await resEstoque.json()) as { itens: ItemEstoqueOpcao[] }
      setSafras(dadoSafras.safras || [])
      setTalhoes(dadoTalhoes.talhoes || [])
      setGraos((dadoEstoque.itens || []).filter((item) => item.categoria === 'GRAO_COLHEITA'))
    } catch (error) {
      avisar(error instanceof Error ? error.message : 'Falha ao carregar.')
    } finally {
      setCarregandoListas(false)
    }
  }, [avisar])

  const carregarColheitas = useCallback(async () => {
    setCarregando(true)
    try {
      const params = new URLSearchParams()
      if (filtroSafra) params.set('safraId', filtroSafra)
      const qs = params.toString()
      const res = await fetch(`/api/plantio/colheita${qs ? `?${qs}` : ''}`, { cache: 'no-store' })
      if (!res.ok) throw new Error(await mensagemErroResposta(res, 'Não foi possível carregar colheitas.'))
      const dado = (await res.json()) as { colheitas: OperacaoDto[] }
      setColheitas(dado.colheitas || [])
    } catch (error) {
      avisar(error instanceof Error ? error.message : 'Falha ao carregar histórico.')
    } finally {
      setCarregando(false)
    }
  }, [avisar, filtroSafra])

  useEffect(() => {
    void carregarListas()
  }, [carregarListas])

  useEffect(() => {
    void carregarColheitas()
  }, [carregarColheitas])

  const talhoesDaSafra = useMemo(
    () => talhoes.filter((item) => !form.safraId || item.safraId === form.safraId),
    [talhoes, form.safraId],
  )

  const talhaoSelecionado = talhoes.find((item) => item.id === form.talhaoId)
  const quantidade = numeroBr(form.quantidadeColhida) || 0
  const produtividade =
    talhaoSelecionado && talhaoSelecionado.areaHectares > 0 ? quantidade / talhaoSelecionado.areaHectares : 0

  const totais = useMemo(() => {
    let kg = 0
    let sacas = 0
    let valor = 0
    for (const item of colheitas) {
      kg += Number(item.volumeKg) || 0
      sacas += Number(item.volumeSacas) || 0
      const mov = item.insumosUsados?.find((m) => m.tipo === 'ENTRADA') || item.insumosUsados?.[0]
      if (mov) valor += mov.quantidade * mov.valorUnitario
      if (!(Number(item.volumeKg) > 0) && mov) {
        kg += mov.quantidade
        sacas += mov.quantidade / 60
      }
    }
    return { kg, sacas, valor }
  }, [colheitas])

  function abrir() {
    setForm({
      ...formVazio(),
      safraId: filtroSafra || safras[0]?.id || '',
    })
    setErros(false)
    setAberto(true)
  }

  async function excluir(id: string) {
    if (!window.confirm('Excluir esta colheita? A entrada no estoque será estornada.')) return
    try {
      const res = await fetch(`/api/plantio/colheita?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
      const dado = (await res.json()) as { ok?: boolean; erro?: string }
      if (!res.ok || dado.ok === false) {
        throw new Error(
          mensagemDePayload(dado) || (await mensagemErroResposta(res, 'Não foi possível excluir.')),
        )
      }
      avisar('Colheita excluída.')
      await Promise.all([carregarColheitas(), carregarListas()])
    } catch (error) {
      avisar(error instanceof Error ? error.message : 'Falha ao excluir.')
    }
  }

  async function salvar() {
    if (!form.safraId || !form.talhaoId || !form.dataOperacao || quantidade <= 0) {
      setErros(true)
      return
    }
    setSalvando(true)
    try {
      const res = await fetch('/api/plantio/colheita', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          safraId: form.safraId,
          talhaoId: form.talhaoId,
          dataOperacao: form.dataOperacao,
          observacao: form.observacao.trim() || null,
          quantidadeColhida: quantidade,
          unidadeMedida: form.unidadeMedida,
          valorUnitario: form.valorUnitario ? numeroBr(form.valorUnitario) : undefined,
          itemEstoqueId: form.itemEstoqueId || null,
          entradaEstoque: form.entradaEstoque,
        }),
      })
      const dado = (await res.json()) as {
        ok?: boolean
        erro?: string
        produtividadeHa?: number
        volumeSacas?: number
        volumeKg?: number
        entradaEstoque?: boolean
        lancamentoId?: string | null
      }
      if (!res.ok || dado.ok === false) {
        throw new Error(
          mensagemDePayload(dado) ||
            (await mensagemErroResposta(res, 'Não foi possível registrar a colheita.')),
        )
      }
      setAberto(false)
      const partes = ['Colheita registrada']
      if (dado.entradaEstoque) partes.push('entrada no estoque')
      if (dado.volumeSacas != null) {
        partes.push(
          `${dado.volumeSacas.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} sc · ${(dado.volumeKg || 0).toLocaleString('pt-BR', { maximumFractionDigits: 0 })} kg`,
        )
      }
      if (dado.produtividadeHa != null) {
        partes.push(
          `${dado.produtividadeHa.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} sc/ha`,
        )
      }
      if (dado.lancamentoId) partes.push('a receber no financeiro')
      avisar(`${partes.join(' · ')}.`)
      await Promise.all([carregarColheitas(), carregarListas()])
    } catch (error) {
      avisar(error instanceof Error ? error.message : 'Falha ao salvar.')
    } finally {
      setSalvando(false)
    }
  }

  return (
    <PageShell>
      <PageTitle>Colheita</PageTitle>
      <PlantioSubnav />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <section className="rounded-2xl border border-border bg-card p-4">
          <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Sacas (60 kg)</p>
          <p className="mt-2 text-xl font-black text-foreground sm:text-2xl">
            {carregando ? (
              <Loader2 className="size-5 animate-spin" />
            ) : (
              `${totais.sacas.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} sc`
            )}
          </p>
        </section>
        <section className="rounded-2xl border border-border bg-card p-4">
          <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Quilos</p>
          <p className="mt-2 text-xl font-black text-foreground sm:text-2xl">
            {carregando ? (
              <Loader2 className="size-5 animate-spin" />
            ) : (
              `${totais.kg.toLocaleString('pt-BR', { maximumFractionDigits: 0 })} kg`
            )}
          </p>
        </section>
        <section className="col-span-2 rounded-2xl border border-border bg-card p-4 lg:col-span-1">
          <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Valor estimado</p>
          <p className="mt-2 text-xl font-black text-foreground sm:text-2xl">
            {carregando ? <Loader2 className="size-5 animate-spin" /> : formatBRL(totais.valor)}
          </p>
        </section>
      </div>

      <Panel>
        <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-lg font-bold text-foreground">Histórico de colheita</h2>
            <p className="text-sm text-muted-foreground">Lança produção no talhão e dá entrada automática no estoque de grãos.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={filtroSafra}
              disabled={carregandoListas}
              onChange={(event) => setFiltroSafra(event.target.value)}
              className="h-11 rounded-lg border border-input bg-card px-3 text-sm font-semibold outline-none focus:border-primary disabled:opacity-60"
            >
              <option value="">{carregandoListas ? 'Carregando…' : 'Todas as safras'}</option>
              {safras.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.nome}
                </option>
              ))}
            </select>
            <PrimaryButton onClick={abrir}>
              <span className="inline-flex items-center gap-2">
                <Plus className="size-4" /> Registrar colheita
              </span>
            </PrimaryButton>
          </div>
        </div>

        {carregando ? (
          <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Carregando colheitas…
          </div>
        ) : colheitas.length === 0 ? (
          <div className="py-6">
            <p className="text-sm text-muted-foreground">Nenhuma colheita registrada neste filtro.</p>
            {!safras.length || !talhoes.length ? (
              <p className="mt-3 text-sm text-muted-foreground">
                Cadastre{' '}
                <Link href="/plantio" className="font-semibold text-primary hover:underline">
                  safra
                </Link>{' '}
                e{' '}
                <Link href="/plantio/talhoes" className="font-semibold text-primary hover:underline">
                  talhão
                </Link>{' '}
                antes de colher.
              </p>
            ) : null}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border text-muted-foreground">
                  <th className="px-2 py-2 font-semibold">Data</th>
                  <th className="px-2 py-2 font-semibold">Safra / Talhão</th>
                  <th className="px-2 py-2 font-semibold">Grão</th>
                  <th className="px-2 py-2 font-semibold">Quantidade</th>
                  <th className="px-2 py-2 font-semibold">Produtividade</th>
                  <th className="px-2 py-2 font-semibold">Valor</th>
                  <th className="px-2 py-2 font-semibold">Ações</th>
                </tr>
              </thead>
              <tbody>
                {colheitas.map((item) => {
                  const mov =
                    item.insumosUsados?.find((m) => m.tipo === 'ENTRADA') || item.insumosUsados?.[0]
                  const area = item.talhao?.areaHectares || 0
                  const sacas = Number(item.volumeSacas) || (mov ? mov.quantidade / 60 : 0)
                  const kg = Number(item.volumeKg) || (mov ? mov.quantidade : 0)
                  const prod = area > 0 ? sacas / area : 0
                  return (
                    <tr key={item.id} className="border-b border-border/70">
                      <td className="px-2 py-3">{formatDataBr(item.dataOperacao)}</td>
                      <td className="px-2 py-3">
                        <div>{item.safra?.nome}</div>
                        <div className="text-muted-foreground">
                          {item.talhao?.nome} · {formatHa(area)}
                        </div>
                      </td>
                      <td className="px-2 py-3">{mov?.item?.nome || item.safra?.cultura || '—'}</td>
                      <td className="px-2 py-3">
                        {sacas.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} sc
                        <div className="text-xs text-muted-foreground">
                          {kg.toLocaleString('pt-BR', { maximumFractionDigits: 0 })} kg
                          {!mov ? ' · sem estoque' : ''}
                        </div>
                      </td>
                      <td className="px-2 py-3">
                        {area > 0
                          ? `${prod.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} sc/ha`
                          : '—'}
                      </td>
                      <td className="px-2 py-3">
                        {mov ? formatBRL(mov.quantidade * mov.valorUnitario) : '—'}
                      </td>
                      <td className="px-2 py-3">
                        <RowIconActions onDelete={() => void excluir(item.id)} />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {aberto ? (
        <Modal
          title="Registrar colheita"
          onClose={() => !salvando && setAberto(false)}
          footer={
            <>
              <GhostButton onClick={() => setAberto(false)}>Cancelar</GhostButton>
              <NextButton onClick={() => void salvar()} disabled={salvando || carregandoListas}>
                {salvando
                  ? 'Registrando…'
                  : form.entradaEstoque
                    ? 'Registrar e entrar no estoque'
                    : 'Registrar colheita'}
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
                <span className="text-sm font-semibold text-foreground">
                  Safra <span className="text-destructive">*</span>
                </span>
                <select
                  value={form.safraId}
                  onChange={(event) => setForm((atual) => ({ ...atual, safraId: event.target.value, talhaoId: '' }))}
                  className={`mt-1.5 h-11 w-full rounded-lg border bg-card px-3 text-sm outline-none focus:border-primary ${erros && !form.safraId ? 'border-destructive' : 'border-input'}`}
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
                <span className="text-sm font-semibold text-foreground">
                  Talhão <span className="text-destructive">*</span>
                </span>
                <select
                  value={form.talhaoId}
                  onChange={(event) => setForm((atual) => ({ ...atual, talhaoId: event.target.value }))}
                  className={`mt-1.5 h-11 w-full rounded-lg border bg-card px-3 text-sm outline-none focus:border-primary ${erros && !form.talhaoId ? 'border-destructive' : 'border-input'}`}
                >
                  <option value="">Selecione</option>
                  {talhoesDaSafra.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.nome} — {formatHa(item.areaHectares)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex items-start gap-3 rounded-xl border border-border bg-muted/30 px-3 py-3 text-sm">
                <input
                  type="checkbox"
                  checked={form.entradaEstoque}
                  onChange={(event) =>
                    setForm((atual) => ({ ...atual, entradaEstoque: event.target.checked }))
                  }
                  className="mt-1 size-4"
                />
                <span>
                  <span className="font-bold text-foreground">Entrada automática no estoque</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    Lança o grão colhido como produção da fazenda. Desmarque para só registrar a
                    apuração do talhão.
                  </span>
                </span>
              </label>

              {form.entradaEstoque ? (
                <label className="block">
                  <span className="text-sm font-semibold text-foreground">Estoque de grãos</span>
                  <select
                    value={form.itemEstoqueId}
                    onChange={(event) =>
                      setForm((atual) => ({ ...atual, itemEstoqueId: event.target.value }))
                    }
                    className="mt-1.5 h-11 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus:border-primary"
                  >
                    <option value="">Criar automaticamente pela cultura da safra</option>
                    {graos.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.nome} — saldo{' '}
                        {item.quantidade.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}{' '}
                        {item.unidadeMedida}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}

              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label="Quantidade colhida"
                  value={form.quantidadeColhida}
                  onChange={(quantidadeColhida) => setForm((atual) => ({ ...atual, quantidadeColhida }))}
                  required
                  error={erros && quantidade <= 0}
                />
                <label className="block">
                  <span className="text-sm font-semibold text-foreground">Unidade</span>
                  <select
                    value={form.unidadeMedida}
                    onChange={(event) => setForm((atual) => ({ ...atual, unidadeMedida: event.target.value }))}
                    className="mt-1.5 h-11 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus:border-primary"
                  >
                    <option value="KG">KG</option>
                    <option value="SC">SC (saca)</option>
                    <option value="TON">TON</option>
                  </select>
                </label>
              </div>

              <Field
                label="Valor unitário estimado (R$)"
                value={form.valorUnitario}
                onChange={(valorUnitario) => setForm((atual) => ({ ...atual, valorUnitario }))}
              />

              <div className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm">
                <p className="font-semibold text-foreground">Produtividade</p>
                <p className="text-muted-foreground">
                  {talhaoSelecionado
                    ? `${produtividade.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} ${form.unidadeMedida}/ha (área ${formatHa(talhaoSelecionado.areaHectares)})`
                    : 'Selecione o talhão para calcular.'}
                </p>
              </div>

              <label className="block">
                <span className="text-sm font-semibold text-foreground">
                  Data <span className="text-destructive">*</span>
                </span>
                <InputDataBR
                  value={form.dataOperacao}
                  onChange={(dataOperacao) => setForm((atual) => ({ ...atual, dataOperacao }))}
                  className="mt-1.5"
                  error={erros && !form.dataOperacao}
                />
              </label>

              <label className="block">
                <span className="text-sm font-semibold text-foreground">Observações</span>
                <textarea
                  value={form.observacao}
                  onChange={(event) => setForm((atual) => ({ ...atual, observacao: event.target.value }))}
                  rows={3}
                  placeholder="Umidade, impureza, silo de destino…"
                  className="mt-1.5 w-full rounded-lg border border-input bg-card px-3 py-2 text-sm outline-none focus:border-primary"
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
