'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Loader2, Plus } from 'lucide-react'
import {
  AmountInput,
  Field,
  GhostButton,
  Modal,
  NextButton,
  PageHeader,
  PageShell,
  Panel,
  PrimaryButton,
  RowIconActions,
  SearchField,
  Toast,
  Toolbar,
} from '@/components/cadastro-ui'
import { FormField } from '@/components/ui/form-field'
import { PlantioSubnav } from '@/components/plantio/plantio-subnav'
import {
  CATEGORIAS_ESTOQUE,
  UNIDADES_ESTOQUE,
  formatQtd,
  rotuloCategoria,
  type ItemEstoqueDto,
  type MovimentacaoEstoqueDto,
} from '@/lib/estoque'
import { formatBRL, numeroBr } from '@/lib/plantio'

const itemVazio = {
  nome: '',
  categoria: 'INSUMO',
  unidadeMedida: 'KG',
  quantidade: '',
  custoMedio: '',
}

const entradaVazia = {
  itemId: '',
  quantidade: '',
  valorUnitario: '',
  origem: 'COMPRA_XML',
}

export default function EstoquePage() {
  const [itens, setItens] = useState<ItemEstoqueDto[]>([])
  const [movimentacoes, setMovimentacoes] = useState<MovimentacaoEstoqueDto[]>([])
  const [busca, setBusca] = useState('')
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [modalItem, setModalItem] = useState(false)
  const [modalEntrada, setModalEntrada] = useState(false)
  const [editando, setEditando] = useState<ItemEstoqueDto | null>(null)
  const [formItem, setFormItem] = useState(itemVazio)
  const [formEntrada, setFormEntrada] = useState(entradaVazia)
  const [erros, setErros] = useState(false)
  const [toast, setToast] = useState({ text: '', tick: 0 })

  const avisar = useCallback((text: string) => setToast({ text, tick: Date.now() }), [])

  const carregar = useCallback(async () => {
    setCarregando(true)
    try {
      const res = await fetch('/api/estoque', { cache: 'no-store' })
      if (!res.ok) throw new Error('Não foi possível carregar o estoque.')
      const dado = (await res.json()) as { itens: ItemEstoqueDto[]; movimentacoes: MovimentacaoEstoqueDto[] }
      setItens(dado.itens || [])
      setMovimentacoes(dado.movimentacoes || [])
    } catch (error) {
      avisar(error instanceof Error ? error.message : 'Falha ao carregar estoque.')
    } finally {
      setCarregando(false)
    }
  }, [avisar])

  useEffect(() => {
    void carregar()
  }, [carregar])

  const visiveis = useMemo(() => {
    const q = busca.trim().toLowerCase()
    if (!q) return itens
    return itens.filter((item) => [item.nome, item.categoria, item.unidadeMedida].some((v) => v.toLowerCase().includes(q)))
  }, [itens, busca])

  function abrirItem(item?: ItemEstoqueDto) {
    setEditando(item ?? null)
    setFormItem(
      item
        ? {
            nome: item.nome,
            categoria: item.categoria,
            unidadeMedida: item.unidadeMedida,
            quantidade: String(item.quantidade),
            custoMedio: String(item.custoMedio),
          }
        : itemVazio,
    )
    setErros(false)
    setModalItem(true)
  }

  function abrirEntrada(itemId?: string) {
    setFormEntrada({ ...entradaVazia, itemId: itemId || itens[0]?.id || '' })
    setErros(false)
    setModalEntrada(true)
  }

  async function salvarItem() {
    if (!formItem.nome.trim()) {
      setErros(true)
      return
    }
    setSalvando(true)
    try {
      const res = await fetch('/api/estoque', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entidade: 'item',
          dado: {
            id: editando?.id,
            nome: formItem.nome.trim(),
            categoria: formItem.categoria,
            unidadeMedida: formItem.unidadeMedida,
            quantidade: numeroBr(formItem.quantidade) || 0,
            custoMedio: numeroBr(formItem.custoMedio) || 0,
          },
        }),
      })
      const dado = (await res.json()) as { ok?: boolean; erro?: string }
      if (!res.ok || !dado.ok) throw new Error(dado.erro || 'Não foi possível salvar o item.')
      setModalItem(false)
      avisar(editando ? 'Item atualizado.' : 'Item cadastrado no estoque.')
      await carregar()
    } catch (error) {
      avisar(error instanceof Error ? error.message : 'Falha ao salvar.')
    } finally {
      setSalvando(false)
    }
  }

  async function excluirItem(id: string, nome: string) {
    if (!window.confirm(`Excluir "${nome}" e suas movimentações?`)) return
    try {
      const res = await fetch(`/api/estoque?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
      const dado = (await res.json()) as { ok?: boolean; erro?: string }
      if (!res.ok || !dado.ok) throw new Error(dado.erro || 'Não foi possível excluir.')
      avisar('Item excluído.')
      await carregar()
    } catch (error) {
      avisar(error instanceof Error ? error.message : 'Falha ao excluir.')
    }
  }

  async function salvarEntrada() {
    const qtd = numeroBr(formEntrada.quantidade) || 0
    if (!formEntrada.itemId || qtd <= 0) {
      setErros(true)
      return
    }
    setSalvando(true)
    try {
      const res = await fetch('/api/estoque', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entidade: 'movimentacao',
          dado: {
            itemId: formEntrada.itemId,
            tipo: 'ENTRADA',
            quantidade: qtd,
            valorUnitario: numeroBr(formEntrada.valorUnitario) || 0,
            origem: formEntrada.origem || 'COMPRA_XML',
          },
        }),
      })
      const dado = (await res.json()) as { ok?: boolean; erro?: string }
      if (!res.ok || !dado.ok) throw new Error(dado.erro || 'Não foi possível registrar a entrada.')
      setModalEntrada(false)
      avisar('Entrada lançada no estoque.')
      await carregar()
    } catch (error) {
      avisar(error instanceof Error ? error.message : 'Falha ao lançar entrada.')
    } finally {
      setSalvando(false)
    }
  }

  return (
    <PageShell>
      <PageHeader
        title="Estoque e almoxarifado"
        description="Cadastre insumos e sementes usados nas operações de campo. A aplicação no talhão dá baixa automática."
        actions={
          <>
            <PrimaryButton onClick={() => abrirEntrada()}>Entrada de estoque</PrimaryButton>
            <PrimaryButton onClick={() => abrirItem()}>
              <span className="inline-flex items-center gap-2">
                <Plus className="size-4" /> Novo item
              </span>
            </PrimaryButton>
          </>
        }
      />
      <PlantioSubnav />
      <p className="-mt-2 text-sm text-muted-foreground">
        Usado nas{' '}
        <Link href="/plantio/operacoes" className="font-semibold text-primary hover:underline">
          operações de campo
        </Link>
        .
      </p>

      <Toolbar>
        <SearchField value={busca} onChange={setBusca} placeholder="Buscar item…" />
      </Toolbar>

      <Panel>
        <h2 className="mb-3 text-lg font-bold text-foreground">Itens</h2>
        {carregando ? (
          <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Carregando estoque…
          </div>
        ) : visiveis.length === 0 ? (
          <p className="py-8 text-sm text-muted-foreground">Nenhum item cadastrado. Crie glifosato, sementes ou adubo para lançar no plantio.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border text-muted-foreground">
                  <th className="px-2 py-2 font-semibold">Item</th>
                  <th className="px-2 py-2 font-semibold">Categoria</th>
                  <th className="px-2 py-2 font-semibold">Saldo</th>
                  <th className="px-2 py-2 font-semibold">Custo médio</th>
                  <th className="px-2 py-2 font-semibold">Ações</th>
                </tr>
              </thead>
              <tbody>
                {visiveis.map((item) => {
                  const baixo = item.quantidade > 0 && item.quantidade <= 20
                  const zerado = item.quantidade <= 0
                  return (
                    <tr key={item.id} className="border-b border-border/70">
                      <td className="px-2 py-3 font-semibold">
                        {item.nome}
                        {zerado ? <span className="ml-2 text-xs font-semibold text-destructive">sem saldo</span> : null}
                        {!zerado && baixo ? <span className="ml-2 text-xs font-semibold text-amber-700">saldo baixo</span> : null}
                      </td>
                      <td className="px-2 py-3">{rotuloCategoria(item.categoria)}</td>
                      <td className={`px-2 py-3 ${zerado ? 'font-semibold text-destructive' : baixo ? 'font-semibold text-amber-700' : ''}`}>
                        {formatQtd(item.quantidade, item.unidadeMedida)}
                      </td>
                      <td className="px-2 py-3">{formatBRL(item.custoMedio)}</td>
                      <td className="px-2 py-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <button type="button" className="text-sm font-semibold text-primary hover:underline" onClick={() => abrirEntrada(item.id)}>
                            Entrada
                          </button>
                          <RowIconActions
                            onEdit={() => abrirItem(item)}
                            onDelete={() => void excluirItem(item.id, item.nome)}
                          />
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel>
        <h2 className="mb-3 text-lg font-bold text-foreground">Últimas movimentações</h2>
        {carregando ? (
          <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Carregando…
          </div>
        ) : movimentacoes.length === 0 ? (
          <p className="py-6 text-sm text-muted-foreground">Sem movimentações ainda.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {movimentacoes.slice(0, 12).map((mov) => (
              <li key={mov.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-sm">
                <span>
                  <strong>{mov.tipo}</strong> · {mov.item?.nome || mov.itemId} · {formatQtd(mov.quantidade, mov.item?.unidadeMedida)} · {mov.origem}
                </span>
                <span className="text-muted-foreground">{formatBRL(mov.quantidade * mov.valorUnitario)}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {modalItem ? (
        <Modal
          title={editando ? 'Editar item' : 'Novo item de estoque'}
          onClose={() => !salvando && setModalItem(false)}
          footer={
            <>
              <GhostButton onClick={() => setModalItem(false)}>Cancelar</GhostButton>
              <NextButton onClick={() => void salvarItem()} disabled={salvando}>
                {salvando ? 'Salvando…' : 'Salvar'}
              </NextButton>
            </>
          }
        >
          <div className="grid gap-4">
            <Field label="Nome" value={formItem.nome} onChange={(nome) => setFormItem((a) => ({ ...a, nome }))} required error={erros && !formItem.nome.trim()} />
            <label className="block">
              <span className="text-sm font-semibold">Categoria</span>
              <select
                value={formItem.categoria}
                onChange={(event) => setFormItem((a) => ({ ...a, categoria: event.target.value }))}
                className="mt-1.5 h-11 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus:border-primary"
              >
                {CATEGORIAS_ESTOQUE.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-sm font-semibold">Unidade</span>
              <select
                value={formItem.unidadeMedida}
                onChange={(event) => setFormItem((a) => ({ ...a, unidadeMedida: event.target.value }))}
                className="mt-1.5 h-11 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus:border-primary"
              >
                {UNIDADES_ESTOQUE.map((unidade) => (
                  <option key={unidade} value={unidade}>
                    {unidade}
                  </option>
                ))}
              </select>
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Saldo inicial" value={formItem.quantidade} onChange={(quantidade) => setFormItem((a) => ({ ...a, quantidade }))} disabled={Boolean(editando)} />
              <FormField label="Custo médio">
                <AmountInput
                  value={formItem.custoMedio}
                  onChange={(custoMedio) => setFormItem((a) => ({ ...a, custoMedio }))}
                />
              </FormField>
            </div>
            {editando ? <p className="text-xs text-muted-foreground">Para aumentar saldo use “Entrada de estoque”.</p> : null}
          </div>
        </Modal>
      ) : null}

      {modalEntrada ? (
        <Modal
          title="Entrada de estoque"
          onClose={() => !salvando && setModalEntrada(false)}
          footer={
            <>
              <GhostButton onClick={() => setModalEntrada(false)}>Cancelar</GhostButton>
              <NextButton onClick={() => void salvarEntrada()} disabled={salvando || !itens.length}>
                {salvando ? 'Lançando…' : 'Confirmar entrada'}
              </NextButton>
            </>
          }
        >
          <div className="grid gap-4">
            <label className="block">
              <span className="text-sm font-semibold">Item</span>
              <select
                value={formEntrada.itemId}
                onChange={(event) => setFormEntrada((a) => ({ ...a, itemId: event.target.value }))}
                className={`mt-1.5 h-11 w-full rounded-lg border bg-card px-3 text-sm outline-none focus:border-primary ${erros && !formEntrada.itemId ? 'border-destructive' : 'border-input'}`}
              >
                <option value="">{itens.length ? 'Selecione' : 'Cadastre um item antes'}</option>
                {itens.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.nome} ({formatQtd(item.quantidade, item.unidadeMedida)})
                  </option>
                ))}
              </select>
            </label>
            <Field
              label="Quantidade"
              value={formEntrada.quantidade}
              onChange={(quantidade) => setFormEntrada((a) => ({ ...a, quantidade }))}
              required
              error={erros && !(numeroBr(formEntrada.quantidade) > 0)}
            />
            <FormField label="Valor unitário">
              <AmountInput
                value={formEntrada.valorUnitario}
                onChange={(valorUnitario) => setFormEntrada((a) => ({ ...a, valorUnitario }))}
              />
            </FormField>
          </div>
        </Modal>
      ) : null}

      <Toast message={toast.text} tick={toast.tick} />
    </PageShell>
  )
}
