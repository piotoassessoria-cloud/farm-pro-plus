'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Loader2 } from 'lucide-react'
import { GhostButton, NextButton, PageShell, PageTitle, Panel, PrimaryButton, Toast } from '@/components/cadastro-ui'
import { EstoqueRapidoModal, VeiculoRapidoModal } from '@/components/cadastro-rapido-modals'
import { SelectComMais } from '@/components/select-com-mais'
import { lerNotaContraPorChaveApi } from '@/lib/notas-contra'
import { formatBRL } from '@/lib/invoices'
import {
  CATEGORIAS_DESPESA_TRANSPORTE,
  STATUS_PAGAMENTO_CUSTO,
  TIPOS_MANUTENCAO,
  type StatusPagamentoCusto,
  type VeiculoDto,
} from '@/lib/transportes'
import { mensagemDePayload, mensagemErroCatch, mensagemErroResposta } from '@/lib/api-cliente'

type Destino = 'FAZENDA' | 'TRANSPORTE' | 'PESSOAL'

type ItemEstoqueOpt = { id: string; nome: string; categoria: string; unidadeMedida: string }

type ItemLinha = {
  /** Chave estável na UI (permite várias partes do mesmo nItem). */
  linhaId: string
  nItem: number
  descricao: string
  ncm: string
  quantidade: number
  /** Quantidade original do item na NF-e (para validar rateio). */
  quantidadeNf: number
  valorUnitario: number
  valorTotal: number
  /** Valor total original do item na NF-e. */
  valorTotalNf: number
  unidade: string
  /** ESTOQUE | DESPESA_DIRETA */
  destinoFazenda: 'ESTOQUE' | 'DESPESA_DIRETA'
  itemEstoqueId: string
  criarNovo: boolean
  nomeItem: string
  categoriaItem: string
  centroCustoId: string
  safraId: string
  maquinaId: string
  /** Classificação no lançamento de frota */
  categoriaFrota: string
  tipoManutencao: string
  incluirFrota: boolean
  tanqueCheio: boolean
  /** Placa desta parte (rateio entre veículos). */
  veiculoPlaca: string
  /** Índice da parte quando o mesmo nItem foi dividido (1, 2…). */
  parteFrota: number
}

const CATS_FROTA = [
  'DIESEL',
  'ARLA',
  'PNEUS',
  'MANUTENCAO',
  'SEGUROS',
  'RODAGEM',
  'FOLHA',
  'IMPOSTOS',
  'COMISSOES',
  'INVESTIMENTO',
]

type DadosXml = {
  chave: string
  serie: number
  numero: number
  dhEmi: string
  emitente: { nome: string; documento: string }
  totalNota: number
  produtos: Array<{
    descricao: string
    ncm: string
    quantidade: number
    valorUnitario: number
    unidade: string
    valorTotal: number
  }>
}

type NotaProc = {
  id: string
  chaveAcesso: string
  numeroNota: number
  serie: number
  dataEmissao: string
  total: number
  statusProcessamento: string
  produtorId: string
}

export default function RevisarCompraNfePage({ id }: { id: string }) {
  const router = useRouter()
  const idParam = String(id || '')

  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [erroCarga, setErroCarga] = useState('')
  const [toast, setToast] = useState({ text: '', tick: 0 })
  const [nota, setNota] = useState<NotaProc | null>(null)
  const [dados, setDados] = useState<DadosXml | null>(null)
  const [destino, setDestino] = useState<Destino>('FAZENDA')
  const [itens, setItens] = useState<ItemLinha[]>([])
  const [estoque, setEstoque] = useState<ItemEstoqueOpt[]>([])
  const [centrosFazenda, setCentrosFazenda] = useState<Array<{ id: string; nome: string }>>([])
  const [safras, setSafras] = useState<Array<{ id: string; nome: string }>>([])
  const [maquinas, setMaquinas] = useState<Array<{ id: string; nome: string }>>([])
  const [veiculos, setVeiculos] = useState<VeiculoDto[]>([])
  const [placa, setPlaca] = useState('')
  const [codigoViagem, setCodigoViagem] = useState('')
  const [hodometro, setHodometro] = useState('')
  const [statusPagamento, setStatusPagamento] = useState<StatusPagamentoCusto>('A_PAGAR')
  const [modalEstoqueIdx, setModalEstoqueIdx] = useState<number | null>(null)
  const [modalVeiculo, setModalVeiculo] = useState(false)

  const avisar = useCallback((text: string) => setToast({ text, tick: Date.now() }), [])

  const totalFrotaSelecionado = useMemo(
    () => itens.filter((i) => i.incluirFrota).reduce((s, i) => s + (i.valorTotal || 0), 0),
    [itens],
  )

  /** Preenche placa vazia das linhas frota quando o padrão global muda. */
  useEffect(() => {
    if (!placa) return
    setItens((lista) => {
      let mudou = false
      const next = lista.map((x) => {
        if (x.veiculoPlaca) return x
        mudou = true
        return { ...x, veiculoPlaca: placa }
      })
      return mudou ? next : lista
    })
  }, [placa])

  const processada = useMemo(
    () =>
      nota?.statusProcessamento === 'PROCESSADA_FAZENDA' ||
      nota?.statusProcessamento === 'PROCESSADA_TRANSPORTE' ||
      nota?.statusProcessamento === 'IGNORADA_PESSOAL',
    [nota],
  )

  function destinoRedirect(d: Destino) {
    if (d === 'FAZENDA') return '/estoque'
    if (d === 'TRANSPORTE') return '/transportes/custos'
    return '/compras'
  }

  useEffect(() => {
    let cancel = false
    async function aplicarNota(notaApi: NotaProc, dadosApi: DadosXml) {
      if (cancel) return
      setNota(notaApi)
      setDados(dadosApi)
      const linhas = mapItens(dadosApi)
      setItens(linhas)
      setDestino(destinoInicial(notaApi.statusProcessamento, linhas))
    }

    async function carregarPorGet(id: string) {
      const res = await fetch(`/api/compras/processar-nfe?id=${encodeURIComponent(id)}`, {
        cache: 'no-store',
      })
      const json = (await res.json()) as {
        ok?: boolean
        erro?: string
        nota?: NotaProc
        dados?: DadosXml
      }
      if (!res.ok || !json.ok || !json.nota || !json.dados) return null
      return json as { nota: NotaProc; dados: DadosXml }
    }

    async function registrarDeRecebida(chave: string) {
      const recebida = await lerNotaContraPorChaveApi(chave)
      if (!recebida) {
        throw new Error(
          'Nota/XML não encontrado. Busque a nota na SEFAZ (XML completo) e tente de novo.',
        )
      }
      if (recebida.statusProcessamento === 'IGNORADA_PESSOAL') {
        throw new Error(
          'Decisão já registrada: esta nota não é utilizada no Compras. Não é possível alterar.',
        )
      }
      if (!recebida.payloadXml?.trim()) {
        throw new Error(
          'Triagem bloqueada: esta NF-e ainda está só como resumo (AGUARDANDO_XML). Volte em Compras e use “Baixar XML agora”, ou aguarde a liberação do procNFe pela SEFAZ.',
        )
      }
      // produtorId é resolvido no servidor (CPF/IE do XML ou único produtor ativo)
      const res = await fetch('/api/compras/processar-nfe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          acao: 'registrar',
          chave: recebida.chaveAcesso,
          xml: recebida.payloadXml,
          produtorId: recebida.produtorId || recebida.produtor?.id || undefined,
          produtorNome: recebida.produtor?.nome || '',
          produtorDocumento: recebida.produtor?.documento || '',
          ieDestinatario: recebida.ieDestinatario || '',
        }),
      })
      const json = (await res.json()) as {
        ok?: boolean
        erro?: string
        nota?: NotaProc
        dados?: DadosXml
      }
      if (!res.ok || json.ok === false || !json.nota || !json.dados) {
        throw new Error(
          mensagemDePayload(json) ||
            (await mensagemErroResposta(res, 'Falha ao registrar NF-e para revisão.')),
        )
      }
      if (json.nota.statusProcessamento === 'IGNORADA_PESSOAL') {
        throw new Error(
          'Decisão já registrada: esta nota não é utilizada no Compras. Não é possível alterar.',
        )
      }
      return json as { nota: NotaProc; dados: DadosXml }
    }

    async function boot() {
      setCarregando(true)
      setErroCarga('')
      try {
        const chave = idParam.replace(/\D/g, '')
        const idBusca = chave.length === 44 ? chave : idParam

        const recebida = await lerNotaContraPorChaveApi(idBusca)
        if (recebida?.statusProcessamento === 'IGNORADA_PESSOAL') {
          throw new Error(
            'Decisão já registrada: esta nota não é utilizada no Compras. Não é possível alterar.',
          )
        }

        let json = await carregarPorGet(idBusca)
        if (!json) {
          json = await registrarDeRecebida(idBusca)
        } else if (json.nota.statusProcessamento === 'IGNORADA_PESSOAL') {
          throw new Error(
            'Decisão já registrada: esta nota não é utilizada no Compras. Não é possível alterar.',
          )
        }
        await aplicarNota(json.nota, json.dados)

        if (cancel) return
        const [resE, resV, resC, resS, resM] = await Promise.all([
          fetch('/api/estoque', { cache: 'no-store' }),
          fetch('/api/transportes/veiculos', { cache: 'no-store' }),
          fetch('/api/cadastros/centros-custo?tipo=FAZENDA&ativos=1', { cache: 'no-store' }),
          fetch('/api/plantio/safras', { cache: 'no-store' }),
          fetch('/api/maquinario', { cache: 'no-store' }),
        ])
        if (resE.ok) {
          const e = (await resE.json()) as { itens?: ItemEstoqueOpt[] }
          if (!cancel) setEstoque(e.itens || [])
        }
        if (resV.ok) {
          const v = (await resV.json()) as { veiculos?: VeiculoDto[] }
          if (!cancel) {
            setVeiculos(v.veiculos || [])
            setPlaca(v.veiculos?.[0]?.placa || '')
            if (v.veiculos?.[0]) setHodometro(String(v.veiculos[0].hodometroAtual || ''))
          }
        }
        if (resC.ok) {
          const c = (await resC.json()) as { itens?: Array<{ id: string; nome: string }> }
          if (!cancel) setCentrosFazenda(c.itens || [])
        }
        if (resS.ok) {
          const s = (await resS.json()) as { safras?: Array<{ id: string; nome: string }> }
          if (!cancel) setSafras(s.safras || [])
        }
        if (resM.ok) {
          const m = (await resM.json()) as { itens?: Array<{ id: string; nome: string }> }
          if (!cancel) setMaquinas(m.itens || [])
        }
      } catch (error) {
        if (!cancel) {
          const msg = mensagemErroCatch(error, 'Falha ao carregar.')
          setErroCarga(msg)
          avisar(msg)
        }
      } finally {
        if (!cancel) setCarregando(false)
      }
    }
    void boot()
    return () => {
      cancel = true
    }
  }, [idParam, avisar])

  async function concluir() {
    if (!nota || processada) {
      avisar('Decisão já registrada. Não é possível processar de novo.')
      return
    }
    setSalvando(true)
    try {
      if (destino === 'PESSOAL') {
        const res = await fetch('/api/compras/processar-nfe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ destino: 'PESSOAL', notaFiscalId: nota.id }),
        })
        const json = (await res.json()) as {
          ok?: boolean
          erro?: string
          chaveAcesso?: string
          removida?: boolean
        }
        if (!res.ok || json.ok === false) {
          throw new Error(
            mensagemDePayload(json) || (await mensagemErroResposta(res, 'Falha ao excluir do Compras.')),
          )
        }
        window.dispatchEvent(new Event('farmpro:notas-atualizadas'))
        avisar('Nota excluída da fila de Compras (não utilizada).')
        router.push('/compras')
        return
      }

      if (destino === 'FAZENDA') {
        for (const item of itens) {
          if (item.destinoFazenda === 'DESPESA_DIRETA' && !item.centroCustoId) {
            throw new Error(`Informe o centro de custo para: ${item.descricao}`)
          }
          if (
            item.destinoFazenda !== 'DESPESA_DIRETA' &&
            !item.criarNovo &&
            !item.itemEstoqueId
          ) {
            throw new Error(`Vincule o estoque para: ${item.descricao}`)
          }
        }
        const payloadItens = itens.map((item) => ({
          nItem: item.nItem,
          descricao: item.descricao,
          ncm: item.ncm,
          quantidade: item.quantidade,
          valorUnitario: item.valorUnitario,
          unidade: item.unidade,
          destinoItem: item.destinoFazenda,
          itemEstoqueId:
            item.destinoFazenda === 'DESPESA_DIRETA'
              ? null
              : item.criarNovo
                ? null
                : item.itemEstoqueId || null,
          criarItem:
            item.destinoFazenda !== 'DESPESA_DIRETA' && (item.criarNovo || !item.itemEstoqueId),
          nomeItem: item.nomeItem || item.descricao,
          categoriaItem: item.categoriaItem || 'INSUMO',
          centroCustoId: item.centroCustoId || null,
          safraId: item.safraId || null,
          maquinaId: item.maquinaId || null,
        }))
        const res = await fetch('/api/compras/processar-nfe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            destino: 'FAZENDA',
            notaFiscalId: nota.id,
            itens: payloadItens,
            statusPagamento,
          }),
        })
        const json = (await res.json()) as { ok?: boolean; erro?: string; nota?: NotaProc }
        if (!res.ok || json.ok === false) {
          throw new Error(
            mensagemDePayload(json) || (await mensagemErroResposta(res, 'Falha ao processar fazenda.')),
          )
        }
        if (json.nota) setNota(json.nota)
        window.dispatchEvent(new Event('farmpro:notas-atualizadas'))
        const soDireta = itens.every((i) => i.destinoFazenda === 'DESPESA_DIRETA')
        avisar(
          soDireta
            ? 'NF-e processada: despesa direta da fazenda no Financeiro.'
            : statusPagamento === 'PAGO'
              ? 'NF-e processada: estoque/despesa + financeiro (Pago).'
              : 'NF-e processada: estoque/despesa + financeiro (A pagar).',
        )
        router.push(soDireta ? '/plantio/custos' : '/estoque')
        return
      }

      const selecionados = itens.filter((i) => i.incluirFrota)
      if (!selecionados.length) throw new Error('Marque ao menos um item da NF-e para a frota.')
      for (const item of selecionados) {
        if (!(item.veiculoPlaca || placa).trim()) {
          throw new Error(`Informe o veículo para: ${item.descricao}`)
        }
        if (!(Number(item.quantidade) > 0)) {
          throw new Error(`Informe a quantidade para: ${item.descricao}`)
        }
      }
      // Rateio: soma das partes incluídas de cada nItem deve bater com a NF.
      const porItem = new Map<number, ItemLinha[]>()
      for (const item of selecionados) {
        const grupo = porItem.get(item.nItem) || []
        grupo.push(item)
        porItem.set(item.nItem, grupo)
      }
      for (const [, grupo] of porItem) {
        const qtdNf = grupo[0]?.quantidadeNf || 0
        const somaQtd = grupo.reduce((s, i) => s + (Number(i.quantidade) || 0), 0)
        if (Math.abs(somaQtd - qtdNf) > 0.001) {
          throw new Error(
            `Rateio incompleto em “${grupo[0]?.descricao}”: a NF tem ${qtdNf} e você lançou ${somaQtd}. Ajuste as quantidades (ex.: 2 e 2).`,
          )
        }
      }
      const placaPadrao = selecionados[0]?.veiculoPlaca || placa
      if (!placaPadrao.trim()) throw new Error('Informe a placa do veículo.')
      const res = await fetch('/api/compras/processar-nfe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          destino: 'TRANSPORTE',
          notaFiscalId: nota.id,
          veiculoPlaca: placaPadrao,
          codigoViagem: codigoViagem || null,
          hodometroKm: hodometro === '' ? null : Number(hodometro),
          statusPagamento,
          itens: selecionados.map((item) => ({
            nItem: item.nItem,
            descricao: item.descricao,
            quantidade: item.quantidade,
            valor: item.valorTotal,
            valorUnitario: item.valorUnitario,
            categoria: item.categoriaFrota,
            tipoManutencao: item.categoriaFrota === 'MANUTENCAO' ? item.tipoManutencao : null,
            incluir: true,
            tanqueCheio: item.categoriaFrota === 'DIESEL' ? item.tanqueCheio : false,
            veiculoPlaca: item.veiculoPlaca || placaPadrao,
            codigoViagem: codigoViagem || null,
            hodometroKm: hodometro === '' ? null : Number(hodometro),
            parte: item.parteFrota,
          })),
        }),
      })
      const json = (await res.json()) as {
        ok?: boolean
        erro?: string
        nota?: NotaProc
        qtdItens?: number
      }
      if (!res.ok || json.ok === false) {
        throw new Error(
          mensagemDePayload(json) || (await mensagemErroResposta(res, 'Falha ao processar transporte.')),
        )
      }
      if (json.nota) setNota(json.nota)
      window.dispatchEvent(new Event('farmpro:notas-atualizadas'))
      avisar(
        `NF-e processada: ${json.qtdItens || selecionados.length} custo(s) na frota · Financeiro ${
          statusPagamento === 'PAGO' ? 'Pago' : 'A pagar'
        }. Abrindo Custos…`,
      )
      router.push('/transportes/custos')
    } catch (error) {
      avisar(mensagemErroCatch(error, 'Falha ao processar.'))
    } finally {
      setSalvando(false)
    }
  }

  if (carregando) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center gap-2 text-muted-foreground">
        <Loader2 className="size-5 animate-spin" />
        Carregando conferência da NF-e…
      </div>
    )
  }

  if (!nota || !dados) {
    return (
      <PageShell>
        <PageTitle>Revisão de compra</PageTitle>
        <Panel>
          <p className="text-sm text-muted-foreground">Não foi possível abrir esta nota.</p>
          {erroCarga ? <p className="mt-2 text-sm text-destructive">{erroCarga}</p> : null}
          <div className="mt-4 flex flex-wrap gap-4 text-sm">
            <Link href="/compras" className="font-semibold text-primary underline-offset-2 hover:underline">
              Voltar às compras
            </Link>
            <Link href="/" className="font-semibold text-primary underline-offset-2 hover:underline">
              Voltar às notas
            </Link>
          </div>
        </Panel>
        <Toast message={toast.text} tick={toast.tick} />
      </PageShell>
    )
  }

  return (
    <PageShell>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <GhostButton onClick={() => router.push('/compras')}>
          <ArrowLeft className="mr-1 inline size-4" />
          Compras
        </GhostButton>
        <PageTitle>Decisão de compra</PageTitle>
        <span className={`rounded-md px-2.5 py-1 text-xs font-bold ${badgeClass(nota.statusProcessamento)}`}>
          {rotuloStatus(nota.statusProcessamento)}
        </span>
      </div>

      <Panel>
        <h2 className="text-base font-bold">Cabeçalho</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 text-sm">
          <Campo label="Emitente / Fornecedor" valor={dados.emitente.nome} />
          <Campo label="CNPJ/CPF" valor={dados.emitente.documento} />
          <Campo label="Número / Série" valor={`${nota.numeroNota} / ${nota.serie}`} />
          <Campo label="Emissão" valor={nota.dataEmissao} />
          <Campo label="Valor total" valor={formatBRL(nota.total || dados.totalNota)} />
          <Campo label="Chave" valor={nota.chaveAcesso} />
        </div>

        <h2 className="mt-8 text-base font-bold">Onde lançar esta NF-e?</h2>
        {processada ? (
          <div className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
            Decisão já registrada ({rotuloStatus(nota.statusProcessamento)}). Não é possível alterar
            nem processar de novo.
          </div>
        ) : (
          <p className="mt-1 text-sm text-muted-foreground">
            Destino define o centro de custo. Depois refine o pagamento (A pagar ou Pago) — isso
            alimenta o Financeiro.
          </p>
        )}
        <div className="mt-3 grid gap-3 lg:grid-cols-3">
          <label
            className={`flex gap-3 rounded-xl border p-4 ${
              processada ? 'cursor-not-allowed' : 'cursor-pointer'
            } ${destino === 'FAZENDA' ? 'border-primary bg-primary/5' : 'border-input'} ${
              processada ? 'opacity-60' : ''
            }`}
          >
            <input
              type="radio"
              name="destino"
              className="mt-1"
              checked={destino === 'FAZENDA'}
              disabled={processada}
              onChange={() => setDestino('FAZENDA')}
            />
            <span>
              <span className="block font-bold">Fazenda</span>
              <span className="text-xs text-muted-foreground">
                Centro de custo fazenda · alimenta estoque · depois Financeiro
              </span>
            </span>
          </label>
          <label
            className={`flex gap-3 rounded-xl border p-4 ${
              processada ? 'cursor-not-allowed' : 'cursor-pointer'
            } ${destino === 'TRANSPORTE' ? 'border-primary bg-primary/5' : 'border-input'} ${
              processada ? 'opacity-60' : ''
            }`}
          >
            <input
              type="radio"
              name="destino"
              className="mt-1"
              checked={destino === 'TRANSPORTE'}
              disabled={processada}
              onChange={() => setDestino('TRANSPORTE')}
            />
            <span>
              <span className="block font-bold">Transportes</span>
              <span className="text-xs text-muted-foreground">
                Custos da frota · depois Financeiro
              </span>
            </span>
          </label>
          <label
            className={`flex gap-3 rounded-xl border p-4 ${
              processada ? 'cursor-not-allowed' : 'cursor-pointer'
            } ${destino === 'PESSOAL' ? 'border-primary bg-primary/5' : 'border-input'} ${
              processada ? 'opacity-60' : ''
            }`}
          >
            <input
              type="radio"
              name="destino"
              className="mt-1"
              checked={destino === 'PESSOAL'}
              disabled={processada}
              onChange={() => setDestino('PESSOAL')}
            />
            <span>
              <span className="block font-bold">Não utilizar nota</span>
              <span className="text-xs text-muted-foreground">
                Compra pessoal ou irrelevante — exclui o lançamento da fila de Compras
              </span>
            </span>
          </label>
        </div>

        {destino === 'PESSOAL' ? (
          <div className="mt-8 rounded-xl border border-dashed border-input bg-muted/30 p-4 text-sm text-muted-foreground">
            A NF-e sai da fila de Compras. Não gera estoque, frota nem contas a pagar. Continua
            visível em Notas (contra o produtor), sem reaparecer em Compras.
          </div>
        ) : (
          <div className="mt-8 rounded-xl border border-input bg-card p-4">
            <h2 className="text-base font-bold">Pagamento → Financeiro</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Refino final desta decisão. O título entra no Financeiro como{' '}
              <strong>{statusPagamento === 'PAGO' ? 'Pago' : 'A pagar'}</strong>
              {destino === 'TRANSPORTE' ? ' e o custo da frota fica com o mesmo status.' : '.'}
            </p>
            <label className="mt-3 block max-w-sm text-sm">
              <span className="font-semibold">Situação</span>
              <select
                className="mt-1.5 h-11 w-full rounded-lg border border-input px-3 text-sm font-semibold"
                disabled={processada}
                value={statusPagamento}
                onChange={(e) => setStatusPagamento(e.target.value as StatusPagamentoCusto)}
              >
                {STATUS_PAGAMENTO_CUSTO.map((op) => (
                  <option key={op.value} value={op.value}>
                    {op.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}

        {destino === 'PESSOAL' ? null : destino === 'FAZENDA' ? (
          <div className="mt-8">
            <h2 className="text-base font-bold">Itens → Estoque ou Despesa direta</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Entrada no estoque não duplica no painel de custos (conta no consumo). Despesa direta
              vincula ao centro de custo da fazenda.
            </p>
            <div className="mt-3 space-y-4">
              {itens.map((item, idx) => (
                <div key={item.nItem} className="rounded-xl border border-border p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold">{item.descricao}</p>
                      <p className="text-xs text-muted-foreground">
                        NCM {item.ncm || '—'} · {item.quantidade} {item.unidade} ·{' '}
                        {formatBRL(item.valorUnitario)}
                      </p>
                    </div>
                    <select
                      className="h-10 rounded-lg border border-input px-2 text-sm font-semibold"
                      disabled={processada}
                      value={item.destinoFazenda}
                      onChange={(e) =>
                        setItens((lista) =>
                          lista.map((x, i) =>
                            i === idx
                              ? {
                                  ...x,
                                  destinoFazenda: e.target.value as 'ESTOQUE' | 'DESPESA_DIRETA',
                                }
                              : x,
                          ),
                        )
                      }
                    >
                      <option value="ESTOQUE">Entrada no estoque</option>
                      <option value="DESPESA_DIRETA">Despesa direta da fazenda</option>
                    </select>
                  </div>

                  {item.destinoFazenda === 'DESPESA_DIRETA' ? (
                    <div className="mt-3 grid gap-3 sm:grid-cols-3">
                      <label className="block text-sm">
                        <span className="font-semibold">Centro de custo</span>
                        <select
                          className="mt-1 h-10 w-full rounded-lg border border-input px-2 text-sm"
                          disabled={processada}
                          value={item.centroCustoId}
                          onChange={(e) =>
                            setItens((lista) =>
                              lista.map((x, i) =>
                                i === idx ? { ...x, centroCustoId: e.target.value } : x,
                              ),
                            )
                          }
                        >
                          <option value="">Selecione…</option>
                          {centrosFazenda.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.nome}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block text-sm">
                        <span className="font-semibold">Safra (opcional)</span>
                        <select
                          className="mt-1 h-10 w-full rounded-lg border border-input px-2 text-sm"
                          disabled={processada}
                          value={item.safraId}
                          onChange={(e) =>
                            setItens((lista) =>
                              lista.map((x, i) =>
                                i === idx ? { ...x, safraId: e.target.value } : x,
                              ),
                            )
                          }
                        >
                          <option value="">—</option>
                          {safras.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.nome}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block text-sm">
                        <span className="font-semibold">Máquina agrícola (opc.)</span>
                        <select
                          className="mt-1 h-10 w-full rounded-lg border border-input px-2 text-sm"
                          disabled={processada}
                          value={item.maquinaId}
                          onChange={(e) =>
                            setItens((lista) =>
                              lista.map((x, i) =>
                                i === idx ? { ...x, maquinaId: e.target.value } : x,
                              ),
                            )
                          }
                        >
                          <option value="">—</option>
                          {maquinas.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.nome}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  ) : (
                    <div className="mt-3">
                      <label className="mb-2 flex items-center gap-2 text-xs">
                        <input
                          type="checkbox"
                          checked={item.criarNovo}
                          disabled={processada}
                          onChange={(e) =>
                            setItens((lista) =>
                              lista.map((x, i) =>
                                i === idx
                                  ? { ...x, criarNovo: e.target.checked, itemEstoqueId: '' }
                                  : x,
                              ),
                            )
                          }
                        />
                        Criar item novo no almoxarifado
                      </label>
                      {item.criarNovo ? (
                        <div className="grid gap-2 sm:grid-cols-2">
                          <input
                            className="h-9 w-full rounded-lg border border-input px-2 text-sm"
                            disabled={processada}
                            value={item.nomeItem}
                            onChange={(e) =>
                              setItens((lista) =>
                                lista.map((x, i) =>
                                  i === idx ? { ...x, nomeItem: e.target.value } : x,
                                ),
                              )
                            }
                            placeholder="Nome no estoque"
                          />
                          <select
                            className="h-9 rounded-lg border border-input px-2 text-sm"
                            disabled={processada}
                            value={item.categoriaItem}
                            onChange={(e) =>
                              setItens((lista) =>
                                lista.map((x, i) =>
                                  i === idx ? { ...x, categoriaItem: e.target.value } : x,
                                ),
                              )
                            }
                          >
                            <option value="INSUMO">Insumo</option>
                            <option value="SEMENTE">Semente</option>
                            <option value="ADUBO">Adubo</option>
                            <option value="DEFENSIVO">Defensivo</option>
                            <option value="PECA">Peça / máquina</option>
                            <option value="COMBUSTIVEL">Combustível</option>
                            <option value="OUTRO">Outro</option>
                          </select>
                        </div>
                      ) : (
                        <SelectComMais
                          label=""
                          value={item.itemEstoqueId}
                          placeholder="Selecione item existente…"
                          disabled={processada}
                          onChange={(valor) =>
                            setItens((lista) =>
                              lista.map((x, i) =>
                                i === idx ? { ...x, itemEstoqueId: valor } : x,
                              ),
                            )
                          }
                          options={estoque.map((e) => ({
                            value: e.id,
                            label: `${e.nome} (${e.categoria})`,
                          }))}
                          onNovo={processada ? undefined : () => setModalEstoqueIdx(idx)}
                          novoLabel="Cadastrar item"
                        />
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="mt-8">
            <h2 className="text-base font-bold">Direcionamento para frota</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Cada produto da NF-e vira um lançamento. Use <strong>Dividir</strong> para ratear o
              mesmo item entre veículos (ex.: 2 UN em um e 2 UN em outro).
            </p>
            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              <SelectComMais
                label="Veículo padrão"
                value={placa}
                disabled={processada}
                onChange={(valor) => {
                  setPlaca(valor)
                  const v = veiculos.find((x) => x.placa === valor)
                  if (v) setHodometro(String(v.hodometroAtual || ''))
                }}
                options={veiculos.map((v) => ({
                  value: v.placa,
                  label: `${v.placa} — ${v.marca} ${v.modelo}`,
                }))}
                onNovo={processada ? undefined : () => setModalVeiculo(true)}
                novoLabel="Cadastrar veículo"
              />
              <label className="block text-sm">
                <span className="font-semibold">Código viagem / frete</span>
                <input
                  className="mt-1.5 h-11 w-full rounded-lg border border-input px-3 text-sm"
                  disabled={processada}
                  value={codigoViagem}
                  onChange={(e) => setCodigoViagem(e.target.value)}
                  placeholder="Ex: I87-004"
                />
              </label>
              <label className="block text-sm">
                <span className="font-semibold">Hodômetro (km)</span>
                <input
                  className="mt-1.5 h-11 w-full rounded-lg border border-input px-3 text-sm"
                  disabled={processada}
                  value={hodometro}
                  onChange={(e) => setHodometro(e.target.value)}
                />
              </label>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[980px] border-collapse text-sm">
                <thead>
                  <tr className="border-b text-left text-xs font-bold uppercase text-muted-foreground">
                    <th className="px-2 py-2">Lançar</th>
                    <th className="px-2 py-2">Produto NF</th>
                    <th className="px-2 py-2">Veículo</th>
                    <th className="px-2 py-2">Qtd</th>
                    <th className="px-2 py-2">Total</th>
                    <th className="px-2 py-2">Categoria frota</th>
                    <th className="px-2 py-2">Extras</th>
                    <th className="px-2 py-2">Rateio</th>
                  </tr>
                </thead>
                <tbody>
                  {itens.map((item, idx) => {
                    const partesDoItem = itens.filter((x) => x.nItem === item.nItem).length
                    const podeDividir =
                      !processada &&
                      item.incluirFrota &&
                      Number(item.quantidade) > 0 &&
                      (item.unidade.toUpperCase() !== 'UN' || Number(item.quantidade) >= 2)
                    return (
                      <tr key={item.linhaId} className="border-b align-top">
                        <td className="px-2 py-3">
                          <input
                            type="checkbox"
                            disabled={processada}
                            checked={item.incluirFrota}
                            onChange={(e) =>
                              setItens((lista) =>
                                lista.map((x, i) =>
                                  i === idx ? { ...x, incluirFrota: e.target.checked } : x,
                                ),
                              )
                            }
                          />
                        </td>
                        <td className="px-2 py-3">
                          <div className="font-semibold">{item.descricao}</div>
                          <div className="text-xs text-muted-foreground">
                            Item {item.nItem}
                            {partesDoItem > 1 ? ` · parte ${item.parteFrota}/${partesDoItem}` : ''} ·
                            NCM {item.ncm || '—'} · {formatBRL(item.valorUnitario)}/{item.unidade}
                          </div>
                        </td>
                        <td className="px-2 py-3 min-w-[11rem]">
                          <select
                            className="h-9 w-full rounded-lg border border-input px-2 text-sm"
                            disabled={processada || !item.incluirFrota}
                            value={item.veiculoPlaca || placa}
                            onChange={(e) =>
                              setItens((lista) =>
                                lista.map((x, i) =>
                                  i === idx ? { ...x, veiculoPlaca: e.target.value } : x,
                                ),
                              )
                            }
                          >
                            {!item.veiculoPlaca && !placa ? (
                              <option value="">Selecione…</option>
                            ) : null}
                            {veiculos.map((v) => (
                              <option key={v.id} value={v.placa}>
                                {v.placa} — {v.marca} {v.modelo}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-2 py-3">
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              min={0}
                              step={item.unidade.toUpperCase() === 'UN' ? 1 : 0.01}
                              className="h-9 w-20 rounded-lg border border-input px-2 text-sm tabular-nums"
                              disabled={processada || !item.incluirFrota}
                              value={item.quantidade}
                              onChange={(e) =>
                                setItens((lista) =>
                                  atualizarQtdParteFrota(lista, idx, Number(e.target.value)),
                                )
                              }
                            />
                            <span className="text-xs text-muted-foreground">{item.unidade}</span>
                          </div>
                          {partesDoItem > 1 ? (
                            <div className="mt-1 text-[11px] text-muted-foreground">
                              de {item.quantidadeNf} na NF
                            </div>
                          ) : null}
                        </td>
                        <td className="px-2 py-3 tabular-nums font-semibold">
                          {formatBRL(item.valorTotal)}
                        </td>
                        <td className="px-2 py-3">
                          <select
                            className="h-9 w-full rounded-lg border border-input px-2 text-sm"
                            disabled={processada || !item.incluirFrota}
                            value={item.categoriaFrota}
                            onChange={(e) =>
                              setItens((lista) =>
                                lista.map((x, i) =>
                                  i === idx ? { ...x, categoriaFrota: e.target.value } : x,
                                ),
                              )
                            }
                          >
                            {CATEGORIAS_DESPESA_TRANSPORTE.filter((c) =>
                              CATS_FROTA.includes(c.value),
                            ).map((c) => (
                              <option key={c.value} value={c.value}>
                                {c.label}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-2 py-3">
                          {item.categoriaFrota === 'MANUTENCAO' ? (
                            <select
                              className="h-9 w-full rounded-lg border border-input px-2 text-sm"
                              disabled={processada || !item.incluirFrota}
                              value={item.tipoManutencao}
                              onChange={(e) =>
                                setItens((lista) =>
                                  lista.map((x, i) =>
                                    i === idx ? { ...x, tipoManutencao: e.target.value } : x,
                                  ),
                                )
                              }
                            >
                              {TIPOS_MANUTENCAO.map((t) => (
                                <option key={t.value} value={t.value}>
                                  {t.label}
                                </option>
                              ))}
                            </select>
                          ) : item.categoriaFrota === 'DIESEL' ? (
                            <label className="flex items-center gap-2 text-xs">
                              <input
                                type="checkbox"
                                disabled={processada || !item.incluirFrota}
                                checked={item.tanqueCheio}
                                onChange={(e) =>
                                  setItens((lista) =>
                                    lista.map((x, i) =>
                                      i === idx ? { ...x, tanqueCheio: e.target.checked } : x,
                                    ),
                                  )
                                }
                              />
                              Tanque cheio (km/L)
                            </label>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="px-2 py-3">
                          <div className="flex flex-col gap-1">
                            <button
                              type="button"
                              className="text-left text-xs font-semibold text-primary underline-offset-2 hover:underline disabled:opacity-40"
                              disabled={!podeDividir}
                              onClick={() =>
                                setItens((lista) => dividirLinhaFrota(lista, idx, placa))
                              }
                            >
                              Dividir
                            </button>
                            {partesDoItem > 1 ? (
                              <button
                                type="button"
                                className="text-left text-xs font-semibold text-muted-foreground underline-offset-2 hover:underline disabled:opacity-40"
                                disabled={processada}
                                onClick={() =>
                                  setItens((lista) => removerParteFrota(lista, idx))
                                }
                              >
                                Remover parte
                              </button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-sm font-semibold">
              Total a lançar: {formatBRL(totalFrotaSelecionado)} (
              {itens.filter((i) => i.incluirFrota).length} lançamento
              {itens.filter((i) => i.incluirFrota).length === 1 ? '' : 's'})
            </p>
          </div>
        )}

        <div className="mt-8 flex flex-wrap justify-end gap-3">
          <GhostButton onClick={() => router.push('/compras')}>Cancelar</GhostButton>
          {!processada ? (
            <PrimaryButton onClick={() => void concluir()} disabled={salvando}>
              {salvando
                ? 'Processando…'
                : destino === 'PESSOAL'
                  ? 'Excluir da fila de Compras'
                  : destino === 'FAZENDA'
                    ? 'Concluir e abrir Estoque'
                    : 'Concluir e abrir Custos'}
            </PrimaryButton>
          ) : (
            <NextButton onClick={() => router.push(destinoRedirect(destino))}>
              {destino === 'PESSOAL'
                ? 'Voltar às compras'
                : destino === 'FAZENDA'
                  ? 'Abrir Estoque'
                  : 'Abrir Custos'}
            </NextButton>
          )}
        </div>
      </Panel>
      <EstoqueRapidoModal
        open={modalEstoqueIdx != null}
        onClose={() => setModalEstoqueIdx(null)}
        onCriado={(item) => {
          setEstoque((atual) => [...atual.filter((e) => e.id !== item.id), { ...item, unidadeMedida: 'KG' }])
          if (modalEstoqueIdx != null) {
            const idx = modalEstoqueIdx
            setItens((lista) =>
              lista.map((x, i) => (i === idx ? { ...x, itemEstoqueId: item.id, criarNovo: false } : x)),
            )
          }
          setModalEstoqueIdx(null)
        }}
      />
      <VeiculoRapidoModal
        open={modalVeiculo}
        onClose={() => setModalVeiculo(false)}
        onCriado={(item) => {
          setVeiculos((atual) => [...atual.filter((v) => v.id !== item.id), item as VeiculoDto])
          setPlaca(item.placa)
          setHodometro(String(item.hodometroAtual || ''))
        }}
      />
      <Toast message={toast.text} tick={toast.tick} />
    </PageShell>
  )
}

function destinoInicial(status: string, linhas: ItemLinha[]): Destino {
  if (status === 'PROCESSADA_FAZENDA') return 'FAZENDA'
  if (status === 'PROCESSADA_TRANSPORTE') return 'TRANSPORTE'
  if (status === 'IGNORADA_PESSOAL') return 'PESSOAL'
  if (pareceNotaFrota(linhas)) return 'TRANSPORTE'
  return 'FAZENDA'
}

function pareceNotaFrota(linhas: ItemLinha[]) {
  if (!linhas.length) return false
  return linhas.every((i) => i.categoriaFrota === 'DIESEL' || i.categoriaFrota === 'ARLA')
}

function sugerirCategoriaFrotaLocal(descricao: string): string {
  const d = String(descricao || '').toUpperCase()
  if (/\bARLA\b/.test(d)) return 'ARLA'
  if (/\bDIESEL\b|\bS-?10\b|COMBUST[IÍ]VEL/.test(d)) return 'DIESEL'
  if (/\bPNEU|\bBORRACH/.test(d)) return 'PNEUS'
  if (/\b[OÓ]LEO\b|LUBRIF|FILTRO|PE[CÇ]A|SERVI[CÇ]O|OFICINA|MANUTEN/.test(d)) return 'MANUTENCAO'
  if (/\bSEGURO|AP[OÓ]LICE/.test(d)) return 'SEGUROS'
  return 'RODAGEM'
}

function novoLinhaId() {
  return `L${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
}

function arred2(n: number) {
  return Math.round((Number(n) || 0) * 100) / 100
}

function mapItens(dados: DadosXml): ItemLinha[] {
  return (dados.produtos || []).map((p, i) => {
    const categoriaFrota = sugerirCategoriaFrotaLocal(p.descricao)
    const quantidade = Number(p.quantidade) || 0
    const valorTotal = arred2(p.valorTotal || quantidade * (p.valorUnitario || 0))
    return {
      linhaId: novoLinhaId(),
      nItem: i + 1,
      descricao: p.descricao,
      ncm: p.ncm || '',
      quantidade,
      quantidadeNf: quantidade,
      valorUnitario: p.valorUnitario,
      valorTotal,
      valorTotalNf: valorTotal,
      unidade: p.unidade || 'UN',
      destinoFazenda: 'ESTOQUE' as const,
      itemEstoqueId: '',
      criarNovo: true,
      nomeItem: p.descricao,
      categoriaItem: 'INSUMO',
      centroCustoId: '',
      safraId: '',
      maquinaId: '',
      categoriaFrota,
      tipoManutencao: 'CORRETIVA',
      incluirFrota: true,
      tanqueCheio: categoriaFrota === 'DIESEL',
      veiculoPlaca: '',
      parteFrota: 1,
    }
  })
}

/** Divide a linha ao meio (ex.: 4 UN → 2 + 2) para ratear entre veículos. */
function dividirLinhaFrota(lista: ItemLinha[], idx: number, placaPadrao: string): ItemLinha[] {
  const item = lista[idx]
  if (!item || !item.incluirFrota) return lista
  const qtd = Number(item.quantidade) || 0
  if (qtd < 2 && item.unidade.toUpperCase() === 'UN') return lista
  if (!(qtd > 0)) return lista

  const inteiro = item.unidade.toUpperCase() === 'UN' && Number.isInteger(qtd)
  const q1 = inteiro ? Math.floor(qtd / 2) : arred2(qtd / 2)
  const q2 = inteiro ? qtd - q1 : arred2(qtd - q1)
  if (!(q1 > 0) || !(q2 > 0)) return lista

  const v1 = arred2(item.valorUnitario * q1)
  const v2 = arred2(item.valorTotal - v1)
  const partesMesmoItem = lista.filter((x) => x.nItem === item.nItem).length
  const parte1 = { ...item, quantidade: q1, valorTotal: v1, parteFrota: item.parteFrota || 1 }
  const parte2: ItemLinha = {
    ...item,
    linhaId: novoLinhaId(),
    quantidade: q2,
    valorTotal: v2 > 0 ? v2 : arred2(item.valorUnitario * q2),
    veiculoPlaca: '',
    parteFrota: partesMesmoItem + 1,
  }
  // Se a 1ª parte ainda não tem placa, usa o padrão global.
  if (!parte1.veiculoPlaca && placaPadrao) parte1.veiculoPlaca = placaPadrao
  return [...lista.slice(0, idx), parte1, parte2, ...lista.slice(idx + 1)]
}

function removerParteFrota(lista: ItemLinha[], idx: number): ItemLinha[] {
  const item = lista[idx]
  if (!item) return lista
  const irmas = lista.filter((x) => x.nItem === item.nItem)
  if (irmas.length <= 1) return lista
  const restante = lista.filter((_, i) => i !== idx)
  const destIdx = restante.findIndex((x) => x.nItem === item.nItem)
  if (destIdx < 0) return restante
  return restante.map((x, i) => {
    if (i !== destIdx) return x
    const quantidade = arred2(x.quantidade + item.quantidade)
    const valorTotal = arred2(x.valorTotal + item.valorTotal)
    return { ...x, quantidade, valorTotal, parteFrota: 1 }
  })
}

function atualizarQtdParteFrota(lista: ItemLinha[], idx: number, novaQtd: number): ItemLinha[] {
  const item = lista[idx]
  if (!item) return lista
  const qtd = Math.max(0, Number(novaQtd) || 0)
  const valorTotal = arred2(item.valorUnitario * qtd)
  return lista.map((x, i) => (i === idx ? { ...x, quantidade: qtd, valorTotal } : x))
}

function Campo({ label, valor }: { label: string; valor: string }) {
  return (
    <div>
      <div className="text-xs font-semibold uppercase text-muted-foreground">{label}</div>
      <div className="mt-0.5 break-all font-semibold">{valor || '—'}</div>
    </div>
  )
}

function rotuloStatus(status: string) {
  if (status === 'PROCESSADA_FAZENDA') return 'Processada · Fazenda'
  if (status === 'PROCESSADA_TRANSPORTE') return 'Processada · Frota'
  if (status === 'IGNORADA_PESSOAL') return 'Pessoal'
  if (status === 'EM_REVISAO') return 'Em revisão'
  return 'Pendente'
}

function badgeClass(status: string) {
  if (status === 'PROCESSADA_FAZENDA' || status === 'PROCESSADA_TRANSPORTE') {
    return 'bg-emerald-100 text-emerald-800'
  }
  if (status === 'IGNORADA_PESSOAL') return 'bg-slate-200 text-slate-700'
  if (status === 'EM_REVISAO') return 'bg-amber-100 text-amber-900'
  return 'bg-slate-100 text-slate-700'
}
