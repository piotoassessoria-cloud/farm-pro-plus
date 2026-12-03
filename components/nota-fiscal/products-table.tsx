'use client'

import { useEffect, useState } from 'react'
import { Eye, Pencil, Plus, Trash2 } from 'lucide-react'
import { totalItemFiscal, valoresComerciais } from '@/lib/nfe/valores-comerciais'
import { formatCurrency, parseDecimal, type Produto } from './types'

type ProductsTableProps = {
  produtos: Produto[]
  onAdd: () => void
  onEdit: (produto: Produto) => void
  onDelete: (id: string) => void
  onChange: (id: string, patch: Partial<Produto>) => void
}

function formatarQuantidade(value: number) {
  if (!(value > 0)) return ''
  // SEFAZ qCom: até 4 casas
  return value.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 4 })
}

function formatarValorUnitario(value: number) {
  if (!(value > 0)) return ''
  // SEFAZ vUnCom: até 4 casas (ex.: 1,0667)
  return value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 })
}

function normalizarComercial(quantidade: number, valorUnitario: number) {
  const c = valoresComerciais(quantidade, valorUnitario)
  return { quantidade: c.quantidade, valorUnitario: c.valorUnitario }
}

function soNumeroDecimal(raw: string) {
  return raw.replace(/[^\d.,]/g, '')
}

export function ProductsTable({ produtos, onAdd, onEdit, onDelete, onChange }: ProductsTableProps) {
  return (
    <div className="overflow-x-hidden">
      {/* Desktop: tabela */}
      <div className="hidden sm:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-xs font-bold tracking-wide text-foreground">
              <th className="w-10 py-2" />
              <th className="px-2 py-2 text-left">Produtos</th>
              <th className="px-2 py-2 text-left">Quantidade</th>
              <th className="px-2 py-2 text-left">Valor unitário</th>
              <th className="px-2 py-2 text-left">Valor total</th>
              <th className="px-2 py-2 text-left">Produto e tributações</th>
            </tr>
          </thead>
          <tbody>
            {produtos.map((produto, index) => (
              <tr key={produto.id} className="border-t border-[#f0f2f1]">
                <td className="py-3">
                  <span className="inline-flex size-7 items-center justify-center rounded-md border border-[#e4e6e4] text-xs font-bold">
                    {index + 1}
                  </span>
                </td>
                <td className="px-2 py-3 font-medium">
                  <span className="block">{produto.descricao}</span>
                  {produto.incluirDescricao && produto.numeroSerie ? (
                    <span className="mt-0.5 block text-xs font-normal text-[#5b625f]">
                      Nº série {produto.numeroSerie}
                    </span>
                  ) : null}
                </td>
                <td className="px-2 py-3">
                  <div className="flex items-center gap-2">
                    <QuantidadeInput produto={produto} onChange={onChange} />
                    <span className="text-sm text-muted-foreground">{produto.unidade}</span>
                  </div>
                </td>
                <td className="px-2 py-3">
                  <ValorUnitarioInput produto={produto} onChange={onChange} className="h-10 w-40" />
                </td>
                <td className="px-2 py-3 font-medium tabular-nums">
                  {formatCurrency(totalItemFiscal(produto.quantidade, produto.valorUnitario))}
                </td>
                <td className="px-2 py-3">
                  <AcoesProduto produto={produto} onEdit={onEdit} onDelete={onDelete} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile: cards empilhados */}
      <div className="flex flex-col gap-3 sm:hidden">
        {produtos.map((produto, index) => (
          <article
            key={produto.id}
            className="rounded-xl border border-[#e4e6e4] bg-[#fafbfa] p-4"
          >
            <div className="mb-3 flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="mb-1 flex items-center gap-2">
                  <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-md border border-[#e4e6e4] bg-white text-xs font-bold">
                    {index + 1}
                  </span>
                  <h3 className="min-w-0 text-sm font-bold leading-snug text-foreground">
                    {produto.descricao}
                    {produto.incluirDescricao && produto.numeroSerie ? (
                      <span className="mt-0.5 block text-xs font-normal text-[#5b625f]">
                        Nº série {produto.numeroSerie}
                      </span>
                    ) : null}
                  </h3>
                </div>
              </div>
              <AcoesProduto produto={produto} onEdit={onEdit} onDelete={onDelete} />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="col-span-2 flex flex-col gap-1.5 sm:col-span-1">
                <span className="text-xs font-bold text-[#5b625f]">Quantidade ({produto.unidade})</span>
                <QuantidadeInput
                  produto={produto}
                  onChange={onChange}
                  className="h-12 w-full text-base"
                />
              </label>
              <label className="col-span-2 flex flex-col gap-1.5">
                <span className="text-xs font-bold text-[#5b625f]">Valor unitário</span>
                <ValorUnitarioInput
                  produto={produto}
                  onChange={onChange}
                  className="h-12 w-full text-base"
                />
              </label>
              <div className="col-span-2 rounded-lg border border-[#e4e6e4] bg-white px-3 py-3">
                <p className="text-xs font-bold text-[#5b625f]">Valor total</p>
                <p className="mt-1 text-lg font-bold tabular-nums text-foreground">
                  {formatCurrency(totalItemFiscal(produto.quantidade, produto.valorUnitario))}
                </p>
              </div>
            </div>
          </article>
        ))}
      </div>

      <button
        type="button"
        onClick={onAdd}
        className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-lg border border-primary/50 text-sm font-bold text-primary hover:bg-accent"
      >
        <Plus className="size-4" />
        Adicionar produto
      </button>
    </div>
  )
}

const campoEditavel =
  'rounded-lg border border-[#e4e6e4] bg-white px-3 text-sm tabular-nums outline-none transition-colors hover:border-primary/40 focus:border-primary focus:ring-2 focus:ring-primary/20'

function QuantidadeInput({
  produto,
  onChange,
  className = 'h-10 w-32',
}: {
  produto: Produto
  onChange: (id: string, patch: Partial<Produto>) => void
  className?: string
}) {
  const [texto, setTexto] = useState(() => formatarQuantidade(produto.quantidade))
  const [editando, setEditando] = useState(false)

  useEffect(() => {
    if (!editando) setTexto(formatarQuantidade(produto.quantidade))
  }, [produto.quantidade, editando])

  return (
    <input
      aria-label={`Quantidade de ${produto.descricao}`}
      inputMode="decimal"
      placeholder="0"
      value={texto}
      onFocus={(event) => {
        setEditando(true)
        event.currentTarget.select()
      }}
      onChange={(event) => {
        const raw = soNumeroDecimal(event.target.value)
        setTexto(raw)
        onChange(produto.id, { quantidade: parseDecimal(raw) })
      }}
      onBlur={() => {
        setEditando(false)
        const n = parseDecimal(texto)
        const norm = normalizarComercial(n, produto.valorUnitario)
        onChange(produto.id, norm)
        setTexto(formatarQuantidade(norm.quantidade))
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur()
      }}
      className={`${campoEditavel} ${className}`}
    />
  )
}

function ValorUnitarioInput({
  produto,
  onChange,
  className = 'h-10 w-40',
}: {
  produto: Produto
  onChange: (id: string, patch: Partial<Produto>) => void
  className?: string
}) {
  const [texto, setTexto] = useState(() => formatarValorUnitario(produto.valorUnitario))
  const [editando, setEditando] = useState(false)

  useEffect(() => {
    if (!editando) setTexto(formatarValorUnitario(produto.valorUnitario))
  }, [produto.valorUnitario, editando])

  return (
    <span
      className={`flex items-center gap-1.5 rounded-lg border border-[#e4e6e4] bg-white px-3 hover:border-primary/40 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20 ${className}`}
    >
      <span className="shrink-0 text-sm text-muted-foreground">R$</span>
      <input
        aria-label={`Valor unitário de ${produto.descricao}`}
        inputMode="decimal"
        placeholder="0,00"
        value={texto}
        onFocus={(event) => {
          setEditando(true)
          event.currentTarget.select()
        }}
        onChange={(event) => {
          const raw = soNumeroDecimal(event.target.value)
          setTexto(raw)
          onChange(produto.id, { valorUnitario: parseDecimal(raw) })
        }}
        onBlur={() => {
          setEditando(false)
          const n = parseDecimal(texto)
          const norm = normalizarComercial(produto.quantidade, n)
          onChange(produto.id, norm)
          setTexto(formatarValorUnitario(norm.valorUnitario))
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur()
        }}
        className="min-w-0 flex-1 bg-transparent text-sm tabular-nums outline-none"
      />
    </span>
  )
}

function AcoesProduto({
  produto,
  onEdit,
  onDelete,
}: {
  produto: Produto
  onEdit: (produto: Produto) => void
  onDelete: (id: string) => void
}) {
  return (
    <div className="flex shrink-0 justify-end gap-1.5">
      <IconButton label={`Ver ${produto.descricao}`} onClick={() => onEdit(produto)}>
        <Eye className="size-4" />
      </IconButton>
      <IconButton label={`Editar ${produto.descricao}`} onClick={() => onEdit(produto)}>
        <Pencil className="size-4" />
      </IconButton>
      <IconButton label={`Excluir ${produto.descricao}`} onClick={() => onDelete(produto.id)}>
        <Trash2 className="size-4" />
      </IconButton>
    </div>
  )
}

function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="rounded-lg border border-[#e4e6e4] bg-white p-2.5 text-[#5b625f] hover:bg-muted"
    >
      {children}
    </button>
  )
}
