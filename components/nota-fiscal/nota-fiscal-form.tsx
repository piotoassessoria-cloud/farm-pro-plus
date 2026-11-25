'use client'

import { useRouter } from 'next/navigation'
import { CheckCircle2, ChevronDown, Loader2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { AvisoProducao } from '@/components/aviso-producao'
import { AdditionalInfoDialog } from './additional-info-dialog'
import { DiscountDialog } from './discount-dialog'
import { BuscaNatureza } from './busca-natureza'
import { FieldSelect } from './field-select'
import { ProductsTable } from './products-table'
import { formatCurrency } from './types'
import { tiposNotaOpcoes, tiposOperacaoOpcoes, type EmissaoNotaApi } from './use-emissao-nota'

export function NotaFiscalForm({ api }: { api: EmissaoNotaApi }) {
  const router = useRouter()
  const {
    propriedade, setPropriedade,
    produtor, setProdutor,
    ieNota, setIeNota,
    tipoNota,
    operacao,
    natureza, setNatureza,
    destinoPropriedade,
    setTransferenciaAberta,
    cliente, setCliente,
    opcoesPropriedades, opcoesProdutores, opcoesClientes, opcoesNaturezas,
    cadPropriedades,
    produtos, setProdutos,
    setDesconto,
    transporteNota, setTransporteNota,
    setClienteRapidoAberto,
    setEditing,
    setDialogOpen,
    menuAberto, setMenuAberto,
    isSubmitting, aviso,
    origemDevolucao, notaClonada,
    subtotal, descontoAplicado, total, canSubmit,
    opcoesIe,
    lugarEmitente,
    escolherDocumento, escolherOperacao,
    openNewProduct, atualizarProduto, removerProduto,
    salvar,
  } = api

  return (
    <>
      {aviso && (
        <div className={`mb-4 flex items-center gap-3 rounded-xl border p-4 ${aviso.tipo === 'ok' ? 'border-primary/30 bg-accent text-accent-foreground' : 'border-[#e7b2ac] bg-[#fdeceb] text-[#8a1f15]'}`}>
          {aviso.tipo === 'ok' && <CheckCircle2 className="size-5 shrink-0" />}
          <p className="text-sm font-medium">{aviso.texto}</p>
        </div>
      )}

      <section className="bg-card p-4 text-card-foreground shadow-sm ring-1 ring-black/5 max-sm:min-h-[calc(100dvh-4rem)] max-sm:rounded-none max-sm:pb-[max(1.25rem,env(safe-area-inset-bottom))] max-sm:pt-[max(1rem,env(safe-area-inset-top))] max-sm:ring-0 sm:rounded-2xl sm:p-5 md:p-6">
        <div className="mb-5 flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{origemDevolucao && tipoNota === 'devolucao' ? 'Devolução de nota fiscal' : 'Preencher os dados da nota fiscal'}</h1>
            <div className="mt-3"><AvisoProducao /></div>
          </div>
          <button type="button" aria-label="Fechar" onClick={() => router.push('/')} className="shrink-0 rounded-md p-1 text-muted-foreground hover:bg-muted">
            <X className="size-5" />
          </button>
        </div>

        {notaClonada && (
          <p className="mb-5 rounded-xl border border-[#d7e8dc] bg-[#f0f8f2] px-4 py-3 text-sm text-[#1d201f]">
            Cópia da nota {notaClonada.serie} / {notaClonada.numero}. Altere propriedade, cliente, produtos ou valores. Ao salvar, esta nota recebe número e chave novos.
          </p>
        )}

        {origemDevolucao && tipoNota === 'devolucao' && (
          <p className="mb-5 rounded-xl border border-[#d7e8dc] bg-[#f0f8f2] px-4 py-3 text-sm text-[#1d201f]">
            {origemDevolucao.numero > 0 ? `Devolução da nota ${origemDevolucao.serie} / ${origemDevolucao.numero}. ` : 'Devolução de nota autorizada. '}
            A quantidade pode ser menor se a volta for parcial. O pagamento fica sem pagamento.
            <span className="mt-1 block break-all font-mono text-xs text-[#5b625f]">Chave de origem {origemDevolucao.chave}</span>
          </p>
        )}

        <div className="grid gap-4 md:grid-cols-2">
          <FieldSelect
            id="propriedade"
            label="Propriedade (IE)"
            placeholder="Selecione pela inscrição estadual"
            options={opcoesPropriedades}
            value={propriedade}
            onChange={setPropriedade}
            required
          />
          <FieldSelect id="produtor" label="Produtor emitente" placeholder="Selecione o produtor" options={opcoesProdutores} value={produtor} onChange={setProdutor} required />
          {opcoesIe.length > 1 && !lugarEmitente?.inscricaoEstadual?.trim() ? (
            <div className="md:col-span-2">
              <FieldSelect
                id="ie-nota"
                label="Inscrição estadual da nota"
                placeholder="Selecione a IE"
                options={opcoesIe.map((item) => ({ value: item.ie, label: item.rotulo }))}
                value={ieNota}
                onChange={setIeNota}
                required
              />
              <p className="mt-2 text-sm text-muted-foreground">A nota sai no CPF do produtor. Cadastre a IE na propriedade para não precisar escolher aqui.</p>
            </div>
          ) : null}
          <div className="grid gap-4 md:col-span-2 sm:grid-cols-2">
            <FieldSelect
              id="tipo-nota"
              label="Tipo da nota fiscal"
              placeholder="Tipo"
              options={tiposNotaOpcoes}
              value={tipoNota}
              onChange={(valor) => {
                if (valor) escolherDocumento(valor)
              }}
              required
            />
            <FieldSelect
              id="tipo-operacao"
              label="Tipo da operação"
              placeholder="Operação"
              options={tiposOperacaoOpcoes}
              value={operacao}
              onChange={(valor) => {
                if (valor) escolherOperacao(valor)
              }}
              required
            />
            <div className="sm:col-span-2">
              <BuscaNatureza
                value={natureza}
                opcoes={opcoesNaturezas}
                onChange={(valor) => {
                  setNatureza(valor)
                  if (tipoNota === 'devolucao' && valor) setProdutos((atual) => atual.map((item) => ({ ...item, cfop: valor })))
                }}
              />
            </div>
          </div>
          <div className="md:col-span-2">
            <FieldSelect
              id="cliente"
              label="Cliente (Destinatário)"
              placeholder='Digite para buscar ou pressione em "+" para cadastrar'
              options={opcoesClientes}
              value={cliente}
              onChange={setCliente}
              required
              onNovo={() => setClienteRapidoAberto(true)}
              novoLabel="Cadastrar cliente"
            />
          </div>
        </div>
        {tipoNota === 'transferencia' && destinoPropriedade && (
          <p className="mt-3 text-sm text-muted-foreground">
            Destino da transferência: {cadPropriedades.find((item) => item.id === destinoPropriedade)?.nome || 'propriedade selecionada'}.
            <button type="button" className="ml-2 font-semibold text-primary" onClick={() => setTransferenciaAberta(true)}>
              Alterar endereços
            </button>
          </p>
        )}

        <div className="mt-6">
          <ProductsTable
            produtos={produtos}
            onAdd={openNewProduct}
            onEdit={(produto) => {
              setEditing(produto)
              setDialogOpen(true)
            }}
            onDelete={removerProduto}
            onChange={atualizarProduto}
          />
        </div>

        <p className="mt-4 text-right text-sm">
          Valor total da nota:
          <span className="mt-1 block text-xl font-bold">{formatCurrency(total)}</span>
        </p>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="flex flex-wrap gap-3">
            <AdditionalInfoDialog totalNota={total} value={transporteNota} onChange={setTransporteNota} />
            <DiscountDialog subtotal={subtotal} desconto={descontoAplicado} onApply={setDesconto} />
          </div>
          <div className="flex w-full flex-col gap-2 sm:ml-auto sm:w-auto sm:flex-row sm:items-center">
            <Button type="button" variant="secondary" className="w-full sm:w-auto" onClick={() => router.push('/')}>
              Cancelar
            </Button>
            <div className="relative flex w-full sm:w-auto" data-menu-nota>
              <button
                type="button"
                disabled={!canSubmit}
                onClick={() => void salvar('RASCUNHO')}
                className="h-11 min-w-0 flex-1 rounded-l-lg bg-primary px-4 text-sm font-bold text-white hover:bg-primary-hover disabled:opacity-50 sm:flex-none"
              >
                {isSubmitting ? <Loader2 className="size-4 animate-spin" /> : 'Salvar em rascunho'}
              </button>
              <button
                type="button"
                aria-label="Outras ações da nota"
                disabled={!canSubmit}
                onClick={() => setMenuAberto((atual) => !atual)}
                className="h-11 shrink-0 rounded-r-lg border-l border-white/30 bg-primary px-2 text-white hover:bg-primary-hover disabled:opacity-50"
              >
                <ChevronDown className="size-4" />
              </button>
              {menuAberto && (
                <button
                  type="button"
                  onClick={() => void salvar('AUTORIZADA')}
                  className="absolute top-full right-0 z-20 mt-1 w-full rounded-lg bg-card px-4 py-3 text-left text-sm font-semibold text-foreground shadow-lg ring-1 ring-black/10 sm:w-40"
                >
                  Emitir nota
                </button>
              )}
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
