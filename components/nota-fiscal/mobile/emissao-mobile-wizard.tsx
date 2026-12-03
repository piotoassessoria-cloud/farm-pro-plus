'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Check, ChevronDown, ChevronRight, Plus, X } from 'lucide-react'
import { MEIOS_PAGAMENTO, MODALIDADES_FRETE, OBSERVACOES_FISCAIS_PADRAO, UNIDADES_MEDIDA } from '@/lib/acervo-agricola'
import { ncmFiscal } from '@/lib/nfe/ncm'
import { totalItemFiscal, valoresComerciais } from '@/lib/nfe/valores-comerciais'
import { formatCurrency, garantirProdutosRecomendados, parseDecimal, type NotaFiscalEmitida, type Produto } from '../types'
import { tiposNotaOpcoes, type EmissaoNotaApi } from '../use-emissao-nota'
import type { TransporteNota } from '../additional-info-dialog'
import { BottomSheet } from './bottom-sheet'
import { OutlinedField, SearchList, SearchListItem } from './outlined-field'

type Etapa = 'entrada' | 'dados' | 'produto-lista' | 'produto-form' | 'resumo'

export function EmissaoMobileWizard({ api }: { api: EmissaoNotaApi }) {
  const router = useRouter()
  const [etapa, setEtapa] = useState<Etapa>(api.modoEspecialMobile || api.clonarId || api.notaId ? 'dados' : 'entrada')
  const [sheet, setSheet] = useState<null | 'propriedade' | 'produtor' | 'tipo' | 'natureza' | 'cliente' | 'produto-catalogo' | 'acao'>(null)
  const [busca, setBusca] = useState('')
  const [produtoRascunho, setProdutoRascunho] = useState<Partial<Produto> | null>(null)
  const [accordion, setAccordion] = useState<Record<string, boolean>>({
    dados: true,
    produtos: true,
    impostos: true,
    desconto: false,
    pagamento: true,
    frete: true,
    adicionais: true,
  })
  const [acaoEscolhida, setAcaoEscolhida] = useState<'emitir' | 'rascunho'>('rascunho')

  const catalogo = useMemo(() => garantirProdutosRecomendados(), [])

  function fecharApp() {
    router.push('/')
  }

  function tituloHeader() {
    if (etapa === 'produto-lista' || etapa === 'produto-form') return 'Adicionar produto'
    if (etapa === 'resumo') return 'Resumo da Nota Fiscal'
    return 'Preencha os dados da nota fiscal'
  }

  function voltar() {
    if (etapa === 'produto-form') {
      setProdutoRascunho(null)
      setEtapa('produto-lista')
      return
    }
    if (etapa === 'produto-lista') {
      setEtapa('dados')
      return
    }
    if (etapa === 'resumo') {
      setEtapa('dados')
      return
    }
    if (etapa === 'dados') {
      if (api.modoEspecialMobile) {
        fecharApp()
        return
      }
      setEtapa('entrada')
      return
    }
    fecharApp()
  }

  const propSel = api.cadPropriedades.find((p) => p.id === api.propriedade)
  const prodSel = api.cadProdutores.find((p) => p.id === api.produtor)
  const cliSel = api.cadClientes.find((c) => c.id === api.cliente)
  const natSel = api.opcoesNaturezas.find((n) => n.codigo === api.natureza)
  const tipoSel = tiposNotaOpcoes.find((t) => t.value === api.tipoNota)

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-[#f4f6f5] sm:hidden">
      {etapa !== 'entrada' ? (
        <header
          className="flex shrink-0 items-center gap-2 bg-primary px-3 text-white"
          style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))', paddingBottom: '0.75rem' }}
        >
          <button type="button" aria-label="Voltar" onClick={voltar} className="rounded-md p-2 hover:bg-white/10">
            <ArrowLeft className="size-5" />
          </button>
          <h1 className="min-w-0 flex-1 truncate text-center text-sm font-bold">{tituloHeader()}</h1>
          <button type="button" aria-label="Fechar" onClick={fecharApp} className="rounded-md p-2 hover:bg-white/10">
            <X className="size-5" />
          </button>
        </header>
      ) : null}

      <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto">
        {etapa === 'entrada' ? (
          <EntradaSheet
            notas={api.notasRecentes}
            clientes={api.cadClientes}
            onBranco={() => {
              api.iniciarNotaEmBranco()
              setEtapa('dados')
            }}
            onClonar={(nota) => {
              api.aplicarClone(nota)
              setEtapa('dados')
            }}
            onClose={fecharApp}
          />
        ) : null}

        {etapa === 'dados' ? (
          <div className="space-y-3 p-4 pb-28">
            <OutlinedField
              label="Propriedade"
              value={propSel?.nome}
              subtext={propSel ? `${propSel.inscricaoEstadual || 'IE'} · ${propSel.municipioUf || ''}` : undefined}
              placeholder="Selecionar propriedade"
              onClick={() => {
                setBusca('')
                setSheet('propriedade')
              }}
            />
            <OutlinedField
              label="Produtor Emitente"
              value={prodSel?.nome}
              subtext={prodSel ? `CPF/CNPJ ${prodSel.documento} · IE ${api.ieNota || prodSel.inscricaoEstadual || ''}` : undefined}
              placeholder="Selecionar produtor"
              onClick={() => {
                setBusca('')
                setSheet('produtor')
              }}
            />
            <OutlinedField
              label="Tipo da nota fiscal"
              value={tipoSel?.label}
              placeholder="Selecionar tipo"
              onClick={() => setSheet('tipo')}
            />
            <OutlinedField
              label="Descrição da natureza de operação"
              value={natSel ? `${natSel.codigo} — ${natSel.descricao}` : api.natureza || undefined}
              placeholder="Selecionar natureza"
              onClick={() => {
                setBusca('')
                setSheet('natureza')
              }}
            />
            <OutlinedField
              label="Cliente (Destinatário)"
              value={cliSel?.nome}
              subtext={cliSel ? `CNPJ/CPF ${cliSel.documento} · IE ${cliSel.inscricaoEstadual || ''}` : undefined}
              placeholder="Selecionar cliente"
              active={!cliSel}
              onClick={() => {
                setBusca('')
                setSheet('cliente')
              }}
              onEdit={() => api.setClienteRapidoAberto(true)}
            />
          </div>
        ) : null}

        {etapa === 'produto-lista' ? (
          <div className="space-y-3 p-4 pb-28">
            <OutlinedField
              label="Produto"
              placeholder="Selecionar produto"
              onClick={() => {
                setBusca('')
                setSheet('produto-catalogo')
              }}
            />
          </div>
        ) : null}

        {etapa === 'produto-form' && produtoRascunho ? (
          <ProdutoFormMobile
            rascunho={produtoRascunho}
            onChange={setProdutoRascunho}
            onSalvar={(p) => {
              api.saveProduct(p)
              setProdutoRascunho(null)
              setEtapa('resumo')
            }}
          />
        ) : null}

        {etapa === 'resumo' ? (
          <ResumoMobile
            api={api}
            propSel={propSel}
            prodSel={prodSel}
            cliSel={cliSel}
            natSel={natSel}
            accordion={accordion}
            setAccordion={setAccordion}
            onAddProduto={() => setEtapa('produto-lista')}
            onEditProduto={(p) => {
              setProdutoRascunho({ ...p })
              setEtapa('produto-form')
            }}
          />
        ) : null}
      </div>

      {etapa === 'dados' ? (
        <FooterBar>
          <button
            type="button"
            disabled={!api.canAvancarDados}
            onClick={() => setEtapa(api.produtos.length ? 'resumo' : 'produto-lista')}
            className="h-12 w-full rounded-full bg-primary text-sm font-bold text-white disabled:bg-[#cfd5d2]"
          >
            Ir para etapa de produto →
          </button>
        </FooterBar>
      ) : null}

      {etapa === 'produto-lista' ? (
        <FooterBar>
          <button type="button" disabled className="h-12 w-full rounded-full bg-[#cfd5d2] text-sm font-bold text-white">
            Próximo
          </button>
        </FooterBar>
      ) : null}

      {etapa === 'resumo' ? (
        <FooterBar>
          <div className="mb-2 flex items-center justify-between text-sm">
            <span>
              Produtos: <strong>{api.produtos.length}</strong>
            </span>
            <span>
              Total: <strong>{formatCurrency(api.total)}</strong>
            </span>
          </div>
          <div className="flex gap-0">
            <button
              type="button"
              disabled={!api.canSubmit || api.isSubmitting}
              onClick={() => setSheet('acao')}
              className="h-12 min-w-0 flex-1 rounded-l-full bg-primary text-sm font-bold text-white disabled:opacity-50"
            >
              {api.isSubmitting ? 'Salvando…' : 'Salvar em rascunho'}
            </button>
            <button
              type="button"
              disabled={!api.canSubmit || api.isSubmitting}
              onClick={() => setSheet('acao')}
              className="flex h-12 w-12 items-center justify-center rounded-r-full border-l border-white/30 bg-primary text-white disabled:opacity-50"
              aria-label="Mais ações"
            >
              <ChevronDown className="size-5" />
            </button>
          </div>
        </FooterBar>
      ) : null}

      {/* Sheets */}
      <BottomSheet open={sheet === 'propriedade'} onClose={() => setSheet(null)} title="Selecione a propriedade da nota">
        <SearchList busca={busca} onBusca={setBusca} actionLabel="+ Nova propriedade" onAction={() => router.push('/cadastros/propriedades')}>
          {api.cadPropriedades
            .filter(
              (p) =>
                !busca ||
                p.nome.toLowerCase().includes(busca.toLowerCase()) ||
                (p.inscricaoEstadual || '').toLowerCase().includes(busca.toLowerCase()) ||
                (p.municipioUf || '').toLowerCase().includes(busca.toLowerCase()),
            )
            .map((p) => (
              <SearchListItem
                key={p.id}
                title={p.inscricaoEstadual ? `IE ${p.inscricaoEstadual}` : p.nome}
                subtitle={[p.nome, p.municipioUf].filter(Boolean).join(' · ') || 'Sem município'}
                onClick={() => {
                  api.setPropriedade(p.id)
                  setSheet(null)
                }}
              />
            ))}
        </SearchList>
      </BottomSheet>

      <BottomSheet open={sheet === 'produtor'} onClose={() => setSheet(null)} title="Selecione o produtor emitente">
        <SearchList busca={busca} onBusca={setBusca}>
          {api.cadProdutores
            .filter((p) => !busca || p.nome.toLowerCase().includes(busca.toLowerCase()) || p.documento.includes(busca.replace(/\D/g, '')))
            .map((p) => (
              <SearchListItem
                key={p.id}
                title={p.nome}
                subtitle={`CPF/CNPJ ${p.documento}`}
                onClick={() => {
                  api.setProdutor(p.id)
                  setSheet(null)
                }}
              />
            ))}
        </SearchList>
      </BottomSheet>

      <BottomSheet open={sheet === 'tipo'} onClose={() => setSheet(null)} title="Tipo da nota fiscal">
        <div className="divide-y divide-[#e8ebe9]">
          {tiposNotaOpcoes.map((t) => (
            <SearchListItem
              key={t.value}
              title={t.label}
              onClick={() => {
                api.escolherDocumento(t.value)
                setSheet(null)
              }}
            />
          ))}
        </div>
      </BottomSheet>

      <BottomSheet open={sheet === 'natureza'} onClose={() => setSheet(null)} title="Natureza de operação">
        <SearchList busca={busca} onBusca={setBusca}>
          {api.opcoesNaturezas
            .filter((n) => !busca || n.codigo.includes(busca) || n.descricao.toLowerCase().includes(busca.toLowerCase()))
            .map((n) => (
              <SearchListItem
                key={n.codigo}
                title={`${n.codigo} — ${n.descricao}`}
                onClick={() => {
                  api.setNatureza(n.codigo)
                  if (api.tipoNota === 'devolucao') api.setProdutos((atual) => atual.map((item) => ({ ...item, cfop: n.codigo })))
                  setSheet(null)
                }}
              />
            ))}
        </SearchList>
      </BottomSheet>

      <BottomSheet open={sheet === 'cliente'} onClose={() => setSheet(null)} title="Selecione o cliente">
        <SearchList
          busca={busca}
          onBusca={setBusca}
          actionLabel="+ Novo cliente"
          onAction={() => {
            setSheet(null)
            api.setClienteRapidoAberto(true)
          }}
        >
          {api.cadClientes
            .filter((c) => !busca || c.nome.toLowerCase().includes(busca.toLowerCase()) || c.documento.includes(busca.replace(/\D/g, '')))
            .map((c) => (
              <SearchListItem
                key={c.id}
                title={c.nome}
                subtitle={`CNPJ/CPF ${c.documento} · ${c.municipioUf || ''}`}
                onClick={() => {
                  api.setCliente(c.id)
                  setSheet(null)
                }}
              />
            ))}
        </SearchList>
      </BottomSheet>

      <BottomSheet open={sheet === 'produto-catalogo'} onClose={() => setSheet(null)} title="Selecione o produto da nota">
        <SearchList busca={busca} onBusca={setBusca}>
          {catalogo
            .filter((p) => !busca || p.descricao.toLowerCase().includes(busca.toLowerCase()) || p.ncm.includes(busca))
            .map((p) => (
              <SearchListItem
                key={p.id}
                title={p.descricao}
                subtitle={`UNI: ${p.unidade} · NCM: ${p.ncm}`}
                onClick={() => {
                  setProdutoRascunho({
                    id: crypto.randomUUID(),
                    descricao: p.descricao,
                    ncm: ncmFiscal(p.descricao, p.ncm),
                    unidade: p.unidade || 'KG',
                    quantidade: 0,
                    valorUnitario: 0,
                    cfop: api.natureza || '5101',
                    cst: '41',
                    ibsCbs: '410014',
                  })
                  setSheet(null)
                  setEtapa('produto-form')
                }}
              />
            ))}
        </SearchList>
      </BottomSheet>

      <BottomSheet open={sheet === 'acao'} onClose={() => setSheet(null)} title="O que deseja fazer com a nota?">
        <div className="space-y-3 py-2">
          <label className="flex items-center gap-3 rounded-xl border border-[#e3e6e4] px-4 py-3">
            <input
              type="radio"
              name="acao-nota"
              checked={acaoEscolhida === 'emitir'}
              onChange={() => setAcaoEscolhida('emitir')}
              className="size-5 accent-primary"
            />
            <span className="text-sm font-semibold">Emitir nota fiscal</span>
          </label>
          <label className="flex items-center gap-3 rounded-xl border border-primary bg-[#eaf7ef] px-4 py-3">
            <input
              type="radio"
              name="acao-nota"
              checked={acaoEscolhida === 'rascunho'}
              onChange={() => setAcaoEscolhida('rascunho')}
              className="size-5 accent-primary"
            />
            <span className="text-sm font-semibold">Salvar em rascunho</span>
          </label>
          <button
            type="button"
            disabled={!api.canSubmit || api.isSubmitting}
            onClick={() => {
              setSheet(null)
              void api.salvar(acaoEscolhida === 'emitir' ? 'AUTORIZADA' : 'RASCUNHO')
            }}
            className="mt-2 h-12 w-full rounded-full bg-primary text-sm font-bold text-white disabled:opacity-50"
          >
            Confirmar
          </button>
        </div>
      </BottomSheet>

      {api.aviso ? (
        <div
          className="pointer-events-none fixed inset-x-3 z-[70] rounded-xl border border-[#d7e8dc] bg-white px-4 py-3 text-sm shadow-lg sm:hidden"
          style={{ bottom: 'max(1rem, env(safe-area-inset-bottom))' }}
        >
          <p className={api.aviso.tipo === 'ok' ? 'text-primary' : 'text-[#8a1f15]'}>{api.aviso.texto}</p>
        </div>
      ) : null}
    </div>
  )
}

function FooterBar({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="shrink-0 border-t border-[#e3e6e4] bg-white px-4 pt-3 shadow-[0_-4px_16px_rgba(0,0,0,0.06)]"
      style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
    >
      {children}
    </div>
  )
}

function EntradaSheet({
  notas,
  clientes,
  onBranco,
  onClonar,
  onClose,
}: {
  notas: NotaFiscalEmitida[]
  clientes: { id: string; nome: string }[]
  onBranco: () => void
  onClonar: (n: NotaFiscalEmitida) => void
  onClose: () => void
}) {
  return (
    <div className="flex min-h-full flex-col justify-end bg-black/45" onClick={onClose}>
      <div
        className="max-h-[88dvh] overflow-y-auto rounded-t-2xl bg-white px-4 pt-3"
        style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex flex-col items-center">
          <span className="mb-3 h-1.5 w-10 rounded-full bg-[#d7dbd9]" />
          <h2 className="w-full text-lg font-bold text-[#1d201f]">Nova nota fiscal</h2>
        </div>
        <button
          type="button"
          onClick={onBranco}
          className="mb-4 flex w-full items-center gap-3 rounded-2xl bg-primary px-4 py-4 text-left text-white"
        >
          <span className="inline-flex size-10 items-center justify-center rounded-full bg-white/20">
            <Plus className="size-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold">Começar nota em branco</span>
            <span className="block text-xs text-white/80">Preencher os dados manualmente</span>
          </span>
          <ChevronRight className="size-5 shrink-0 opacity-80" />
        </button>
        <div className="mb-3 flex items-center gap-3 text-xs font-semibold uppercase tracking-wide text-[#8a918e]">
          <span className="h-px flex-1 bg-[#e3e6e4]" />
          ou clone uma nota recente
          <span className="h-px flex-1 bg-[#e3e6e4]" />
        </div>
        <div className="space-y-2 pb-2">
          {notas.map((nota) => {
            const cliente = clientes.find((c) => c.id === nota.clienteId)
            const data = new Date(nota.dataEmissao)
            const dataBr = Number.isNaN(data.getTime())
              ? ''
              : data.toLocaleDateString('pt-BR')
            return (
              <div key={nota.id} className="flex items-center gap-2 rounded-xl border border-[#e3e6e4] bg-[#fafbfa] px-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-[#1d201f]">{cliente?.nome || 'Cliente'}</p>
                  <p className="text-xs text-[#5b625f]">
                    Nº {nota.numeroNota} · {dataBr}
                  </p>
                </div>
                <p className="shrink-0 text-sm font-semibold tabular-nums">{formatCurrency(nota.total)}</p>
                <button
                  type="button"
                  onClick={() => onClonar(nota)}
                  className="shrink-0 rounded-full bg-primary px-3 py-1.5 text-xs font-bold text-white"
                >
                  Clonar
                </button>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

function ProdutoFormMobile({
  rascunho,
  onChange,
  onSalvar,
}: {
  rascunho: Partial<Produto>
  onChange: (p: Partial<Produto>) => void
  onSalvar: (p: Produto) => void
}) {
  const [qtd, setQtd] = useState(rascunho.quantidade ? String(rascunho.quantidade).replace('.', ',') : '')
  const [vu, setVu] = useState(rascunho.valorUnitario ? String(rascunho.valorUnitario).replace('.', ',') : '')
  const [descricaoExtra, setDescricaoExtra] = useState(Boolean(rascunho.incluirDescricao))
  const [numeroSerie, setNumeroSerie] = useState(rascunho.numeroSerie || '')
  const [textoDescricao, setTextoDescricao] = useState(rascunho.descricaoAdicional || '')
  const quantidade = parseDecimal(qtd)
  const valorUnitario = parseDecimal(vu)
  const comercial = valoresComerciais(quantidade, valorUnitario)
  const total = comercial.total
  const pronto = Boolean(rascunho.descricao && quantidade > 0 && valorUnitario > 0)

  return (
    <div className="space-y-3 p-4 pb-28">
      <OutlinedField label="Produto selecionado" value={rascunho.descricao} />
      <div className="grid grid-cols-[1.4fr_1fr] gap-3">
        <label className="relative rounded-xl border border-primary bg-white px-3 py-3">
          <span className="absolute -top-2 left-3 bg-white px-1 text-xs font-semibold text-[#5b625f]">Quantidade</span>
          <input
            inputMode="decimal"
            value={qtd}
            onChange={(e) => setQtd(e.target.value)}
            className="w-full bg-transparent text-base font-semibold outline-none"
          />
        </label>
        <label className="relative rounded-xl border border-[#d9dddb] bg-white px-3 py-3">
          <span className="absolute -top-2 left-3 bg-white px-1 text-xs font-semibold text-[#5b625f]">Unidade</span>
          <select
            value={rascunho.unidade || 'KG'}
            onChange={(e) => onChange({ ...rascunho, unidade: e.target.value })}
            className="w-full bg-transparent text-base font-semibold outline-none"
          >
            {UNIDADES_MEDIDA.map((u) => (
              <option key={u.codigo} value={u.codigo}>
                {u.codigo}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="relative block rounded-xl border border-[#d9dddb] bg-white px-3 py-3">
        <span className="absolute -top-2 left-3 bg-white px-1 text-xs font-semibold text-[#5b625f]">Valor unitário</span>
        <input
          inputMode="decimal"
          value={vu}
          onChange={(e) => setVu(e.target.value)}
          className="w-full bg-transparent text-base font-semibold outline-none"
          placeholder="R$ 0,00"
        />
      </label>
      <label className="relative block rounded-xl border border-[#d9dddb] bg-[#f4f5f4] px-3 py-3">
        <span className="absolute -top-2 left-3 bg-[#f4f5f4] px-1 text-xs font-semibold text-[#5b625f]">Valor total</span>
        <p className="text-base font-bold tabular-nums">{formatCurrency(total)}</p>
      </label>
      <label className="flex items-center justify-between gap-3 py-1">
        <span className="text-sm font-semibold">Descrição desse produto</span>
        <button
          type="button"
          role="switch"
          aria-checked={descricaoExtra}
          onClick={() => setDescricaoExtra((v) => !v)}
          className={`relative h-7 w-12 rounded-full transition-colors ${descricaoExtra ? 'bg-primary' : 'bg-[#cfd5d2]'}`}
        >
          <span className={`absolute top-0.5 size-6 rounded-full bg-white transition-transform ${descricaoExtra ? 'translate-x-5' : 'translate-x-0.5'}`} />
        </button>
      </label>
      {descricaoExtra ? (
        <div className="space-y-3">
          <label className="relative block rounded-xl border border-[#d9dddb] bg-white px-3 py-3">
            <span className="absolute -top-2 left-3 bg-white px-1 text-xs font-semibold text-[#5b625f]">
              Número de série
            </span>
            <input
              value={numeroSerie}
              onChange={(e) => setNumeroSerie(e.target.value)}
              placeholder="Ex.: SA5000-001234"
              className="w-full bg-transparent text-base font-semibold outline-none"
              maxLength={120}
            />
          </label>
          <textarea
            value={textoDescricao}
            onChange={(e) => setTextoDescricao(e.target.value)}
            placeholder="Descrição adicional (cor, ano, observações…)"
            className="min-h-24 w-full rounded-xl border border-[#d9dddb] bg-white p-3 text-sm outline-none focus:border-primary"
            maxLength={400}
          />
        </div>
      ) : null}
      <button
        type="button"
        disabled={!pronto}
        onClick={() =>
          onSalvar({
            id: rascunho.id || crypto.randomUUID(),
            descricao: rascunho.descricao || '',
            ncm: rascunho.ncm || ncmFiscal(rascunho.descricao || '', ''),
            unidade: rascunho.unidade || 'KG',
            quantidade: comercial.quantidade,
            valorUnitario: comercial.valorUnitario,
            cfop: rascunho.cfop || '5101',
            cst: rascunho.cst || '41',
            ibsCbs: rascunho.ibsCbs || '410014',
            incluirDescricao: descricaoExtra,
            numeroSerie: descricaoExtra ? numeroSerie.trim() || undefined : undefined,
            descricaoAdicional: descricaoExtra ? textoDescricao.trim() || undefined : undefined,
          })
        }
        className="fixed bottom-24 right-5 z-50 inline-flex size-14 items-center justify-center rounded-full bg-primary text-white shadow-lg disabled:opacity-40 sm:hidden"
        aria-label="Confirmar produto"
        style={{ bottom: 'max(5.5rem, calc(env(safe-area-inset-bottom) + 4.5rem))' }}
      >
        <Check className="size-7" />
      </button>
    </div>
  )
}

function ResumoMobile({
  api,
  propSel,
  prodSel,
  cliSel,
  natSel,
  accordion,
  setAccordion,
  onAddProduto,
  onEditProduto,
}: {
  api: EmissaoNotaApi
  propSel?: { nome: string }
  prodSel?: { nome: string }
  cliSel?: { nome: string }
  natSel?: { codigo: string; descricao: string }
  accordion: Record<string, boolean>
  setAccordion: React.Dispatch<React.SetStateAction<Record<string, boolean>>>
  onAddProduto: () => void
  onEditProduto: (p: Produto) => void
}) {
  function toggle(key: string) {
    setAccordion((a) => ({ ...a, [key]: !a[key] }))
  }

  function patchTransporte(patch: Partial<TransporteNota>) {
    api.setTransporteNota({ ...api.transporteNota, ...patch })
  }

  return (
    <div className="space-y-3 p-4 pb-36">
      <AccordionCard title="Dados da nota" open={accordion.dados} onToggle={() => toggle('dados')}>
        <Linha label="Propriedade" valor={propSel?.nome || '—'} />
        <Linha label="Produtor" valor={prodSel?.nome || '—'} />
        <Linha label="Natureza de operação" valor={natSel ? `${natSel.descricao}` : api.natureza || '—'} />
        <Linha label="Cliente" valor={cliSel?.nome || '—'} />
      </AccordionCard>

      <AccordionCard title="Produtos da nota" open={accordion.produtos} onToggle={() => toggle('produtos')}>
        <button
          type="button"
          onClick={onAddProduto}
          className="mb-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-primary/50 text-sm font-bold text-primary"
        >
          <Plus className="size-4" /> Adicionar mais produtos
        </button>
        {api.produtos.map((p) => (
          <div key={p.id} className="mb-3 rounded-xl border border-[#e3e6e4] bg-[#fafbfa] p-3">
            <div className="mb-2 flex items-start justify-between gap-2">
              <p className="text-sm font-bold">{p.descricao}</p>
              <button type="button" aria-label="Editar" onClick={() => onEditProduto(p)} className="rounded-lg border border-[#e3e6e4] bg-white p-2">
                <ChevronRight className="size-4 rotate-[-45deg]" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-lg border border-[#e3e6e4] bg-white px-2 py-2">
                <p className="text-[#5b625f]">Qnt</p>
                <p className="font-semibold">
                  {p.quantidade.toLocaleString('pt-BR')} {p.unidade}
                </p>
              </div>
              <div className="rounded-lg border border-[#e3e6e4] bg-white px-2 py-2">
                <p className="text-[#5b625f]">Valor unitário</p>
                <p className="font-semibold">{formatCurrency(p.valorUnitario)}</p>
              </div>
            </div>
            <div className="mt-2 flex justify-between text-xs text-[#5b625f]">
              <span>
                CST: {p.cst || '41'} · CFOP: {p.cfop || api.natureza}
              </span>
              <span className="font-bold text-[#1d201f]">Total: {formatCurrency(totalItemFiscal(p.quantidade, p.valorUnitario))}</span>
            </div>
          </div>
        ))}
      </AccordionCard>

      <AccordionCard title="Impostos para tributações" open={accordion.impostos} onToggle={() => toggle('impostos')}>
        <Linha label="Senar" valor={formatCurrency(api.total * 0.002)} />
      </AccordionCard>

      <AccordionCard title="Informações de desconto" open={accordion.desconto} onToggle={() => toggle('desconto')}>
        <Linha label="Desconto da nota" valor={formatCurrency(api.descontoAplicado)} />
      </AccordionCard>

      <AccordionCard title="Dados de pagamento" open={accordion.pagamento} onToggle={() => toggle('pagamento')}>
        <CampoSelect
          label="Meio de pagamento"
          value={api.transporteNota.pagamento || '99'}
          onChange={(pagamento) => patchTransporte({ pagamento })}
          options={MEIOS_PAGAMENTO.map((m) => ({ value: m.codigo, label: m.descricao }))}
        />
        <Linha label="Valor total" valor={formatCurrency(api.total)} />
      </AccordionCard>

      <AccordionCard title="Dados de transporte e frete" open={accordion.frete} onToggle={() => toggle('frete')}>
        <CampoSelect
          label="Tipo de frete"
          value={api.transporteNota.frete || '9'}
          onChange={(frete) =>
            patchTransporte(
              frete === '9'
                ? { frete, placa: '', ufPlaca: '' }
                : { frete },
            )
          }
          options={MODALIDADES_FRETE.map((m) => ({ value: m.codigo, label: `${m.codigo} — ${m.descricao}` }))}
        />
        {api.transporteNota.frete !== '9' ? (
        <div className="grid grid-cols-2 gap-2">
          <CampoTexto
            label="Placa"
            value={api.transporteNota.placa}
            onChange={(placa) => patchTransporte({ placa: placa.toUpperCase() })}
            placeholder="ABC1D23"
          />
          <CampoTexto
            label="UF placa"
            value={api.transporteNota.ufPlaca}
            onChange={(ufPlaca) => patchTransporte({ ufPlaca: ufPlaca.toUpperCase().slice(0, 2) })}
            placeholder="PR"
          />
        </div>
        ) : (
          <p className="text-xs text-[#6b716f]">
            Sem ocorrência de transporte: sem transportador nem placa no XML.
          </p>
        )}
        <div className="grid grid-cols-2 gap-2">
          <CampoTexto
            label="Volumes / qtd"
            value={api.transporteNota.volumes}
            onChange={(volumes) => patchTransporte({ volumes })}
            placeholder={String(api.produtos.reduce((a, p) => a + p.quantidade, 0) || '')}
            inputMode="decimal"
          />
          <CampoTexto
            label="Espécie"
            value={api.transporteNota.especie}
            onChange={(especie) => patchTransporte({ especie })}
            placeholder="GRANEL"
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <CampoTexto
            label="Peso bruto (kg)"
            value={api.transporteNota.pesoBruto}
            onChange={(pesoBruto) => patchTransporte({ pesoBruto })}
            inputMode="decimal"
          />
          <CampoTexto
            label="Peso líquido (kg)"
            value={api.transporteNota.pesoLiquido}
            onChange={(pesoLiquido) => patchTransporte({ pesoLiquido })}
            inputMode="decimal"
          />
        </div>
      </AccordionCard>

      <AccordionCard
        title="Informações adicionais"
        open={accordion.adicionais !== false}
        onToggle={() => toggle('adicionais')}
      >
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-[#5b625f]">Informações complementares</span>
          <textarea
            rows={4}
            value={api.transporteNota.complementares}
            onChange={(e) => patchTransporte({ complementares: e.target.value })}
            placeholder="Observações da NF-e (FUNRURAL, SENAR, etc.)"
            className="w-full rounded-xl border border-[#e3e6e4] bg-[#fafbfa] px-3 py-2.5 text-sm text-[#1d201f] outline-none focus:border-primary"
          />
        </label>
        <div className="flex flex-wrap gap-2 pt-1">
          {OBSERVACOES_FISCAIS_PADRAO.slice(0, 4).map((frase) => (
            <button
              key={frase}
              type="button"
              className="rounded-full border border-primary/30 bg-primary/5 px-2.5 py-1 text-[11px] font-semibold text-primary"
              onClick={() => {
                const atual = api.transporteNota.complementares || ''
                if (atual.includes(frase)) return
                patchTransporte({
                  complementares: `${atual}${atual.trim() ? ' ' : ''}${frase}`.trim(),
                })
              }}
            >
              + {frase.length > 28 ? `${frase.slice(0, 28)}…` : frase}
            </button>
          ))}
        </div>
      </AccordionCard>
    </div>
  )
}

function AccordionCard({
  title,
  open,
  onToggle,
  children,
}: {
  title: string
  open: boolean
  onToggle: () => void
  children: React.ReactNode
}) {
  return (
    <section className="rounded-2xl border border-[#e3e6e4] bg-white p-4 shadow-sm">
      <button type="button" onClick={onToggle} className="mb-2 flex w-full items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-[#1d201f]">{title}</h3>
        <ChevronDown className={`size-5 text-primary transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open ? <div className="space-y-1.5">{children}</div> : null}
    </section>
  )
}

function Linha({ label, valor }: { label: string; valor: string }) {
  return (
    <p className="text-sm">
      <span className="font-bold text-[#2b2f2d]">{label}: </span>
      <span className="text-[#3c4240]">{valor}</span>
    </p>
  )
}

function CampoTexto({
  label,
  value,
  onChange,
  placeholder,
  inputMode,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode']
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold text-[#5b625f]">{label}</span>
      <input
        type="text"
        value={value}
        inputMode={inputMode}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="h-11 w-full rounded-xl border border-[#e3e6e4] bg-[#fafbfa] px-3 text-sm font-semibold text-[#1d201f] outline-none focus:border-primary"
      />
    </label>
  )
}

function CampoSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  options: { value: string; label: string }[]
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold text-[#5b625f]">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-11 w-full rounded-xl border border-[#e3e6e4] bg-[#fafbfa] px-3 text-sm font-semibold text-[#1d201f] outline-none focus:border-primary"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  )
}
