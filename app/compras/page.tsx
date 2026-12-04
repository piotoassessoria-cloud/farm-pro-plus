'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Download, Loader2, Plus, RefreshCw, ShoppingCart, ThumbsUp } from 'lucide-react'
import {
  GhostButton,
  ListCard,
  ListCardActionButton,
  ListCardActions,
  ListCardHeader,
  ListCardMeta,
  PageShell,
  Panel,
  Toast,
} from '@/components/cadastro-ui'
import {
  BtnOutline,
  BtnPrimary,
  KpiCard,
  KpiGrid,
  PageHeader,
  StatusBadge,
  TD_LANCAMENTO,
  TD_LANCAMENTO_NUM,
  TH_LANCAMENTO,
  type StatusTone,
} from '@/components/padrao'
import { CertificadoBannerBloqueante } from '@/components/certificado-alerta'
import { ManifestacaoDialog } from '@/components/nota-fiscal/manifestacao-dialog'
import {
  CAD_PRODUTORES_KEY,
  loadCadastro,
  produtoresIniciais,
  type ProdutorCadastro,
} from '@/components/nota-fiscal/types'
import { carregarContextoContaAtiva, confirmarAcaoNaContaAtiva } from '@/lib/conta-ativa-cliente'
import { buscarNotasContra, carregarNotasContraApi } from '@/lib/notas-contra'
import { formatBRL } from '@/lib/invoices'
import { formatDataBr } from '@/lib/plantio'
import { entrarNaContaEIr } from '@/lib/trocar-conta-ativa'
import { mensagemDePayload, mensagemErroCatch, mensagemErroResposta } from '@/lib/api-cliente'

type StatusProc =
  | 'PENDENTE'
  | 'AGUARDANDO_XML'
  | 'XML_COMPLETO'
  | 'EM_REVISAO'
  | 'PROCESSADA_FAZENDA'
  | 'PROCESSADA_TRANSPORTE'
  | 'IGNORADA_PESSOAL'

type PedidoAvulso = {
  id: string
  dataPedido: string
  valorTotal: number
  status: string
  chaveAcessoNfe?: string | null
  itens: Array<{ descricao: string; quantidade: number; valorUnitario: number }>
}

type LinhaNfe = {
  chave: string
  numero: string
  serie: string
  data: string
  dataIso?: string
  emitente: string
  valor: number
  status: StatusProc
  temXml: boolean
  cancelada: boolean
  produtorId: string
  contaId: string
  nomeConta: string
}

export default function ComprasPage() {
  const router = useRouter()
  const [carregando, setCarregando] = useState(true)
  const [buscandoSefaz, setBuscandoSefaz] = useState(false)
  const [avisoSefaz, setAvisoSefaz] = useState<{ texto: string; erro: boolean } | null>(null)
  const [toast, setToast] = useState({ text: '', tick: 0 })
  const [linhas, setLinhas] = useState<LinhaNfe[]>([])
  const [avulsos, setAvulsos] = useState<PedidoAvulso[]>([])
  const [filtroStatus, setFiltroStatus] = useState('')
  const [manifestar, setManifestar] = useState<LinhaNfe | null>(null)
  const [baixandoXml, setBaixandoXml] = useState<string | null>(null)
  const [ehAdmin, setEhAdmin] = useState(false)
  const [escopo, setEscopo] = useState<'ativa' | 'todas'>('ativa')
  const [baixandoLote, setBaixandoLote] = useState(false)
  const [triando, setTriando] = useState<string | null>(null)

  const avisar = useCallback((text: string) => setToast({ text, tick: Date.now() }), [])

  useEffect(() => {
    void carregarContextoContaAtiva().then((ctx) => {
      setEhAdmin(Boolean(ctx?.ehAdmin))
    })
  }, [])

  const montarLista = useCallback(async () => {
    setCarregando(true)
    try {
      const todasContas = ehAdmin && escopo === 'todas'
      const [contra, resAvulso] = await Promise.all([
        carregarNotasContraApi({ todasContas }),
        fetch('/api/compras/avulso', { cache: 'no-store' }),
      ])
      if (!resAvulso.ok) throw new Error(await mensagemErroResposta(resAvulso, 'Falha ao carregar avulsos.'))
      const json = (await resAvulso.json()) as { ok?: boolean; pedidosAvulsos?: PedidoAvulso[] }
      if (json.ok === false) throw new Error(mensagemDePayload(json) || 'Falha ao carregar avulsos.')

      const lista: LinhaNfe[] = contra
        .map((n) => {
          const chave = (n.chave || n.id || '').replace(/\D/g, '')
          const status = (n.statusProcessamento || 'PENDENTE') as StatusProc
          return {
            chave,
            numero: n.numero,
            serie: n.serie,
            data: n.dataEmissao,
            dataIso: n.dataIso,
            emitente: n.emitente,
            valor: n.valor,
            status,
            temXml: /<(?:\w+:)?nfeProc\b/i.test(n.xmlContra || '') || /<(?:\w+:)?NFe\b/i.test(n.xmlContra || ''),
            cancelada: n.situacao === 'Cancelada',
            produtorId: n.produtorId || '',
            contaId: n.contaId || '',
            nomeConta: n.nomeConta || n.cliente || '',
          }
        })
        .filter((n) => n.chave.length === 44 && n.status !== 'IGNORADA_PESSOAL')
        .sort((a, b) => {
          const ta = Date.parse(a.dataIso || a.data) || 0
          const tb = Date.parse(b.dataIso || b.data) || 0
          return tb - ta
        })

      setLinhas(lista)
      setAvulsos(todasContas ? [] : json.pedidosAvulsos || [])
    } catch (error) {
      avisar(mensagemErroCatch(error, 'Falha ao carregar compras.'))
    } finally {
      setCarregando(false)
    }
  }, [avisar, ehAdmin, escopo])

  const baixarXmlCompleto = useCallback(
    async (n: LinhaNfe) => {
      if (baixandoXml) return
      setBaixandoXml(n.chave)
      try {
        const res = await fetch('/api/sefaz/baixar-xml', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chave: n.chave, produtorId: n.produtorId || undefined }),
        })
        const json = (await res.json()) as {
          ok?: boolean
          erro?: string
          mensagem?: string
        }
        if (!res.ok || json.ok === false) {
          avisar(
            mensagemDePayload(json) ||
              (await mensagemErroResposta(res, 'Não foi possível baixar o XML.')),
          )
          return
        }
        avisar(json.mensagem || 'XML baixado.')
        await montarLista()
      } catch (erro) {
        avisar(mensagemErroCatch(erro, 'Falha ao baixar o XML.'))
      } finally {
        setBaixandoXml(null)
      }
    },
    [avisar, baixandoXml, montarLista],
  )

  useEffect(() => {
    void montarLista()
    function onAtualizar() {
      void montarLista()
    }
    window.addEventListener('farmpro:notas-atualizadas', onAtualizar)
    return () => window.removeEventListener('farmpro:notas-atualizadas', onAtualizar)
  }, [montarLista])

  async function sincronizarSefaz() {
    if (!(await confirmarAcaoNaContaAtiva('Sincronizar SEFAZ / DistDFe'))) return
    setBuscandoSefaz(true)
    setAvisoSefaz({ texto: 'Buscando notas na SEFAZ…', erro: false })
    try {
      // Catch-up DistDFe: até 3 rodadas por clique (10 lotes cada no servidor).
      let rodadas = 0
      let aindaHaBacklog = true
      let ultimaMsg = ''
      let ultimoErro = false
      while (aindaHaBacklog && rodadas < 3) {
        rodadas += 1
        const r = await buscarNotasContra()
        ultimaMsg = r.mensagem
        // Cooldown / 656 / NSU em dia: aviso informativo — não reconsulta DistDFe.
        ultimoErro = Boolean(r.erro) && !r.bloqueado && r.cStat !== 'COOLDOWN'
        aindaHaBacklog =
          Boolean(r.aindaHaBacklog) &&
          !r.erro &&
          !r.bloqueado &&
          r.cStat !== '656' &&
          r.cStat !== 'COOLDOWN'
        setAvisoSefaz({
          texto: aindaHaBacklog ? `${r.mensagem} (rodada ${rodadas}/3…)` : r.mensagem,
          erro: ultimoErro,
        })
        await montarLista()
        if (!aindaHaBacklog) break
        avisar(`${r.mensagem} (rodada ${rodadas}/3…)`)
      }
      const textoFinal = aindaHaBacklog
        ? `${ultimaMsg} — ainda há fila na SEFAZ; clique em Sincronizar de novo.`
        : ultimaMsg
      setAvisoSefaz({ texto: textoFinal, erro: ultimoErro })
      avisar(textoFinal)
    } finally {
      setBuscandoSefaz(false)
    }
  }

  async function baixarXmlsPendentesLote() {
    if (baixandoLote) return
    setBaixandoLote(true)
    try {
      const contaIds =
        escopo === 'todas'
          ? [...new Set(linhas.filter((l) => !l.temXml).map((l) => l.contaId).filter(Boolean))]
          : undefined
      const res = await fetch('/api/sefaz/baixar-xml-lote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contaIds, limitePorConta: 12 }),
      })
      const json = (await res.json()) as { ok?: boolean; mensagem?: string; erro?: string }
      if (!res.ok || json.ok === false) {
        throw new Error(
          mensagemDePayload(json) || (await mensagemErroResposta(res, 'Falha ao baixar XMLs em lote.')),
        )
      }
      avisar(json.mensagem || mensagemDePayload(json) || 'Lote concluído.')
      await montarLista()
    } catch (erro) {
      avisar(mensagemErroCatch(erro, 'Falha ao baixar XMLs em lote.'))
    } finally {
      setBaixandoLote(false)
    }
  }

  async function abrirTriagem(n: LinhaNfe) {
    const destino = `/compras/revisar/${n.chave}`
    if (ehAdmin && escopo === 'todas' && n.contaId) {
      setTriando(n.chave)
      try {
        await entrarNaContaEIr(n.contaId, destino)
      } catch (e) {
        avisar(e instanceof Error ? e.message : 'Falha ao entrar na fazenda.')
        setTriando(null)
      }
      return
    }
    router.push(destino)
  }

  async function baixarXmlArquivo(n: LinhaNfe) {
    try {
      if (ehAdmin && escopo === 'todas' && n.contaId) {
        const trocar = await fetch('/api/auth/conta-ativa', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contaId: n.contaId }),
        })
        const tj = (await trocar.json()) as { ok?: boolean; erro?: string }
        if (!trocar.ok || tj.ok === false) {
          avisar(
            mensagemDePayload(tj) ||
              (await mensagemErroResposta(trocar, 'Não foi possível entrar na fazenda da nota.')),
          )
          return
        }
        window.dispatchEvent(new Event('farmpro:conta-ativa'))
      }
      const res = await fetch(`/api/notas/recebidas/${encodeURIComponent(n.chave)}`, {
        cache: 'no-store',
      })
      const json = (await res.json()) as {
        ok?: boolean
        nota?: { payloadXml?: string }
        erro?: string
      }
      const xml = json.nota?.payloadXml?.trim()
      if (!res.ok || json.ok === false || !xml) {
        avisar(
          mensagemDePayload(json) ||
            (await mensagemErroResposta(res, 'XML não disponível nesta nota.')),
        )
        return
      }
      const blob = new Blob([xml], { type: 'application/xml;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `NFe-${n.chave}.xml`
      a.click()
      URL.revokeObjectURL(url)
    } catch (erro) {
      avisar(mensagemErroCatch(erro, 'Falha ao baixar o XML.'))
    }
  }

  const filtradas = useMemo(() => {
    if (!filtroStatus) return linhas
    if (filtroStatus === 'AGUARDANDO_XML') {
      return linhas.filter((l) => !l.temXml && !l.cancelada)
    }
    if (filtroStatus === 'XML_COMPLETO') {
      return linhas.filter(
        (l) =>
          l.temXml &&
          (l.status === 'XML_COMPLETO' || l.status === 'PENDENTE' || l.status === 'EM_REVISAO'),
      )
    }
    return linhas.filter((l) => l.status === filtroStatus)
  }, [linhas, filtroStatus])

  const resumo = useMemo(() => {
    const pendentes = linhas.filter(
      (l) =>
        l.status === 'PENDENTE' ||
        l.status === 'AGUARDANDO_XML' ||
        l.status === 'XML_COMPLETO' ||
        l.status === 'EM_REVISAO',
    ).length
    const aguardandoXml = linhas.filter((l) => !l.temXml && !l.cancelada).length
    const fazenda = linhas.filter((l) => l.status === 'PROCESSADA_FAZENDA').length
    const frota = linhas.filter((l) => l.status === 'PROCESSADA_TRANSPORTE').length
    return { pendentes, aguardandoXml, fazenda, frota, total: linhas.length }
  }, [linhas])

  return (
    <PageShell>
      <CertificadoBannerBloqueante contexto="sincronização SEFAZ / Compras" />
      <PageHeader
        title="Compras"
        description="NF-e recebidas (SEFAZ): decida fazenda, transportes ou não utilizar; também lançamentos avulsos sem nota."
        actions={
          <BtnOutline
            tone="emerald"
            onClick={() => void sincronizarSefaz()}
            disabled={buscandoSefaz || escopo === 'todas'}
          >
            {buscandoSefaz ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <RefreshCw className="size-4" />
            )}
            {buscandoSefaz ? 'Sincronizando…' : 'Sincronizar SEFAZ'}
          </BtnOutline>
        }
        primaryAction={
          <BtnPrimary
            onClick={() => {
              void (async () => {
                if (!(await confirmarAcaoNaContaAtiva('Lançar compra avulsa'))) return
                router.push('/compras/avulso')
              })()
            }}
          >
            <Plus className="size-4" />
            Lançar Compra Avulsa
          </BtnPrimary>
        }
      />

      <KpiGrid className="mt-2">
        <KpiCard label="Pendentes" value={String(resumo.pendentes)} tone="amber" />
        <KpiCard label="Aguardando XML" value={String(resumo.aguardandoXml)} tone="sky" />
        <KpiCard label="Fazenda" value={String(resumo.fazenda)} tone="emerald" />
        <KpiCard label="Frota" value={String(resumo.frota)} tone="violet" icon={ShoppingCart} />
      </KpiGrid>

      {avisoSefaz ? (
        <div
          role="status"
          className={`mt-3 rounded-xl border px-4 py-3 text-sm font-medium ${
            avisoSefaz.erro
              ? 'border-[#e7b2ac] bg-[#fdeceb] text-[#8a1f15]'
              : 'border-[#d7e8dc] bg-[#f0f8f2] text-[#1d201f]'
          }`}
        >
          {avisoSefaz.texto}
        </div>
      ) : null}

      {ehAdmin ? (
        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <span className="text-xs font-bold uppercase text-muted-foreground">Escopo</span>
          <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">
            <button
              type="button"
              onClick={() => setEscopo('ativa')}
              className={`min-h-11 rounded-xl px-3 py-2 text-sm font-bold sm:min-h-0 sm:rounded-full sm:px-3 sm:py-1.5 sm:text-xs ${
                escopo === 'ativa' ? 'bg-[#1fa34a] text-white' : 'bg-[#eef0ef] text-[#5b625f]'
              }`}
            >
              Fazenda ativa
            </button>
            <button
              type="button"
              onClick={() => setEscopo('todas')}
              className={`min-h-11 rounded-xl px-3 py-2 text-sm font-bold sm:min-h-0 sm:rounded-full sm:px-3 sm:py-1.5 sm:text-xs ${
                escopo === 'todas' ? 'bg-[#1fa34a] text-white' : 'bg-[#eef0ef] text-[#5b625f]'
              }`}
            >
              <span className="sm:hidden">Todas as fazendas</span>
              <span className="hidden sm:inline">Todas as fazendas (fila consolidada)</span>
            </button>
          </div>
        </div>
      ) : null}

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <CardResumo rotulo="NF-e na fila" valor={String(resumo.pendentes)} />
        <CardResumo rotulo="Fazenda" valor={String(resumo.fazenda)} />
        <CardResumo rotulo="Frota" valor={String(resumo.frota)} />
        <CardResumo rotulo="Total NF-e" valor={String(resumo.total)} />
      </div>

      <Panel>
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <h2 className="text-base font-bold">
            {escopo === 'todas' ? 'Fila consolidada' : 'NF-e contra o produtor'}
          </h2>
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
            {(filtroStatus === 'AGUARDANDO_XML' || resumo.aguardandoXml > 0) && (
              <GhostButton onClick={() => void baixarXmlsPendentesLote()} disabled={baixandoLote}>
                {baixandoLote ? (
                  <Loader2 className="mr-1 inline size-4 animate-spin" />
                ) : (
                  <Download className="mr-1 inline size-4" />
                )}
                Baixar XMLs pendentes ({resumo.aguardandoXml})
              </GhostButton>
            )}
            <select
              className="h-11 w-full rounded-lg border border-input bg-card px-3 text-sm font-semibold sm:h-10 sm:w-auto"
              value={filtroStatus}
              onChange={(e) => setFiltroStatus(e.target.value)}
            >
              <option value="">Todos os status</option>
              <option value="AGUARDANDO_XML">Aguardando XML (Resumo)</option>
              <option value="XML_COMPLETO">Pronto para Triagem</option>
              <option value="PENDENTE">Pendente</option>
              <option value="EM_REVISAO">Em revisão</option>
              <option value="PROCESSADA_FAZENDA">Processada · Fazenda</option>
              <option value="PROCESSADA_TRANSPORTE">Processada · Frota</option>
            </select>
          </div>
        </div>

        {carregando ? (
          <div className="flex items-center gap-2 py-10 text-muted-foreground">
            <Loader2 className="size-5 animate-spin" />
            Carregando…
          </div>
        ) : filtradas.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            Nenhuma NF-e recebida. Busque na SEFAZ ou importe o XML em Notas.
          </p>
        ) : (
          <>
            <ul className="grid min-w-0 gap-3 sm:hidden">
              {filtradas.map((n) => (
                <ListCard key={n.chave}>
                  <ListCardHeader
                    title={n.emitente}
                    subtitle={`NF ${n.serie}/${n.numero} · ${n.data}`}
                    badge={
                      <StatusBadge tone={toneStatusCompra(n.status, n.temXml)}>
                        {rotuloStatus(n.status, n.temXml)}
                      </StatusBadge>
                    }
                  />
                  {escopo === 'todas' && n.nomeConta ? (
                    <span className="mt-2 inline-flex max-w-full truncate rounded-full bg-[#e8f7ee] px-2.5 py-1 text-[11px] font-bold text-[#1a8f40]">
                      {n.nomeConta}
                    </span>
                  ) : null}
                  <dl className="mt-3 space-y-1.5">
                    <ListCardMeta label="Valor" value={formatBRL(n.valor)} />
                    <ListCardMeta label="Data" value={n.data} />
                  </dl>
                  <ListCardActions className={!n.temXml || n.cancelada ? 'grid-cols-1' : 'grid-cols-2'}>
                    {n.cancelada ? (
                      <p className="text-center text-xs text-muted-foreground">Cancelada</p>
                    ) : !n.temXml ? (
                      <ListCardActionButton
                        onClick={() => void baixarXmlCompleto(n)}
                        disabled={baixandoXml === n.chave}
                        className="border-[#1fa34a] text-[#1fa34a]"
                      >
                        {baixandoXml === n.chave ? (
                          <Loader2 className="size-3.5 shrink-0 animate-spin" />
                        ) : (
                          <Download className="size-3.5 shrink-0" />
                        )}
                        <span>Baixar XML</span>
                      </ListCardActionButton>
                    ) : (
                      <>
                        <ListCardActionButton
                          disabled={triando === n.chave}
                          onClick={() => void abrirTriagem(n)}
                          className="border-transparent bg-primary/10 text-primary"
                        >
                          <ShoppingCart className="size-3.5 shrink-0" />
                          {triando === n.chave
                            ? 'Abrindo…'
                            : n.status.startsWith('PROCESSADA')
                              ? 'Consultar'
                              : 'Triar'}
                        </ListCardActionButton>
                        <ListCardActionButton onClick={() => void baixarXmlArquivo(n)}>
                          <Download className="size-3.5 shrink-0" />
                          <span>Ver XML</span>
                        </ListCardActionButton>
                        <ListCardActionButton
                          onClick={() => {
                            const produtores = loadCadastro<ProdutorCadastro>(
                              CAD_PRODUTORES_KEY,
                              produtoresIniciais,
                            )
                            const produtorId =
                              n.produtorId ||
                              (produtores.length === 1 ? produtores[0]?.id || '' : '')
                            setManifestar({ ...n, produtorId })
                          }}
                          className="col-span-2"
                        >
                          <ThumbsUp className="size-3.5 shrink-0" />
                          Manifestar
                        </ListCardActionButton>
                      </>
                    )}
                  </ListCardActions>
                </ListCard>
              ))}
            </ul>
            <div className="hidden max-w-full min-w-0 overflow-x-hidden sm:block">
              <table className="w-full table-fixed border-collapse text-sm">
                <colgroup>
                  <col className="w-[5.5rem]" />
                  <col className="w-[4.75rem]" />
                  {escopo === 'todas' ? <col className="w-[7rem]" /> : null}
                  <col />
                  <col className="w-[6.25rem]" />
                  <col className="w-[8.25rem]" />
                  <col className="w-[9.5rem]" />
                </colgroup>
                <thead>
                  <tr className="border-b border-slate-200">
                    <th className={`${TH_LANCAMENTO} px-2`}>Data</th>
                    <th className={`${TH_LANCAMENTO} px-2`}>NF</th>
                    {escopo === 'todas' ? <th className={`${TH_LANCAMENTO} px-2`}>Fazenda</th> : null}
                    <th className={`${TH_LANCAMENTO} px-2`}>Emitente</th>
                    <th className={`${TH_LANCAMENTO} px-2 text-right`}>Valor</th>
                    <th className={`${TH_LANCAMENTO} px-2`}>Status</th>
                    <th className={`${TH_LANCAMENTO} px-2 text-right`}>Ação</th>
                  </tr>
                </thead>
                <tbody>
                  {filtradas.map((n) => (
                    <tr key={n.chave} className="border-b border-slate-100 last:border-b-0 hover:bg-slate-50/80">
                      <td className={`${TD_LANCAMENTO} whitespace-nowrap px-2`}>{n.data}</td>
                      <td className={`${TD_LANCAMENTO} px-2 tabular-nums`}>
                        {n.serie}/{n.numero}
                      </td>
                      {escopo === 'todas' ? (
                        <td className={`${TD_LANCAMENTO} min-w-0 px-2`}>
                          <span className="block truncate rounded-full bg-[#e8f7ee] px-2 py-0.5 text-[11px] font-bold text-[#1a8f40]">
                            {n.nomeConta || '—'}
                          </span>
                        </td>
                      ) : null}
                      <td className={`${TD_LANCAMENTO} min-w-0 truncate px-2`} title={n.emitente}>
                        {n.emitente}
                      </td>
                      <td className={`${TD_LANCAMENTO_NUM} px-2 font-semibold`}>
                        {formatBRL(n.valor)}
                      </td>
                      <td className={`${TD_LANCAMENTO} min-w-0 px-2`}>
                        <StatusBadge tone={toneStatusCompra(n.status, n.temXml)}>
                          {rotuloStatus(n.status, n.temXml)}
                        </StatusBadge>
                      </td>
                      <td className="min-w-0 px-2 py-2.5 text-right">
                        <div className="flex flex-col items-stretch gap-1">
                          {!n.cancelada && n.temXml ? (
                            <button
                              type="button"
                              className="inline-flex w-full items-center justify-center gap-1 rounded-lg border border-[#d5d8d6] bg-white px-2 py-1.5 text-[11px] font-bold text-[#2b2f2d] hover:bg-[#f4f6f5]"
                              onClick={() => {
                                const produtores = loadCadastro<ProdutorCadastro>(CAD_PRODUTORES_KEY, produtoresIniciais)
                                const produtorId =
                                  n.produtorId ||
                                  (produtores.length === 1 ? produtores[0]?.id || '' : '')
                                setManifestar({ ...n, produtorId })
                              }}
                              title="Ciência, confirmação, desconhecimento ou operação não realizada"
                            >
                              <ThumbsUp className="size-3.5 shrink-0" />
                              Manifestar
                            </button>
                          ) : null}
                          {n.cancelada ? (
                            <span className="text-xs text-muted-foreground">Cancelada</span>
                          ) : !n.temXml ? (
                            <button
                              type="button"
                              className="inline-flex w-full items-center justify-center gap-1 rounded-lg border border-[#1fa34a] bg-white px-2 py-1.5 text-[11px] font-bold text-[#1fa34a] hover:bg-[#e8f7ee] disabled:opacity-50"
                              disabled={baixandoXml === n.chave}
                              onClick={() => void baixarXmlCompleto(n)}
                              title="Ciência 210210 + consChNFe — força descarga do procNFe"
                            >
                              {baixandoXml === n.chave ? (
                                <Loader2 className="size-3.5 shrink-0 animate-spin" />
                              ) : (
                                <Download className="size-3.5 shrink-0" />
                              )}
                              Baixar XML
                            </button>
                          ) : n.status.startsWith('PROCESSADA') ? (
                            <button
                              type="button"
                              className="inline-flex w-full items-center justify-center gap-1 rounded-lg bg-slate-100 px-2 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-200 disabled:opacity-50"
                              disabled={triando === n.chave}
                              onClick={() => void abrirTriagem(n)}
                              title="Consulta somente leitura — decisão já registrada"
                            >
                              <ShoppingCart className="size-3.5 shrink-0" />
                              {triando === n.chave ? 'Abrindo…' : 'Consultar'}
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="inline-flex w-full items-center justify-center gap-1 rounded-lg bg-primary/10 px-2 py-1.5 text-[11px] font-bold text-primary hover:bg-primary/20 disabled:opacity-50"
                              disabled={triando === n.chave}
                              onClick={() => void abrirTriagem(n)}
                              title="Triar / Processar"
                            >
                              <ShoppingCart className="size-3.5 shrink-0" />
                              {triando === n.chave ? 'Abrindo…' : 'Triar'}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Panel>

      <Panel>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold">Lançamentos avulsos (sem NF-e)</h2>
          <Link
            href="/compras/avulso"
            className="text-sm font-semibold text-primary underline-offset-2 hover:underline"
          >
            Novo avulso
          </Link>
        </div>
        {avulsos.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            Nenhum avulso ainda. Use para serviços e compras que não vieram da SEFAZ.
          </p>
        ) : (
          <>
            <ul className="grid min-w-0 gap-3 sm:hidden">
              {avulsos.map((p) => (
                <ListCard key={p.id}>
                  <ListCardHeader
                    title={p.itens?.[0]?.descricao || 'Pedido avulso'}
                    subtitle={
                      p.itens && p.itens.length > 1 ? `+${p.itens.length - 1} item(ns)` : undefined
                    }
                    badge={<StatusBadge>{p.status}</StatusBadge>}
                  />
                  <dl className="mt-3 space-y-1.5">
                    <ListCardMeta label="Data" value={formatDataBr(p.dataPedido)} />
                    <ListCardMeta label="Valor" value={formatBRL(p.valorTotal)} />
                  </dl>
                </ListCard>
              ))}
            </ul>
            <div className="hidden max-w-full min-w-0 overflow-x-hidden sm:block">
              <table className="w-full table-fixed border-collapse text-sm">
                <colgroup>
                  <col className="w-[6rem]" />
                  <col />
                  <col className="w-[8rem]" />
                  <col className="w-[7rem]" />
                </colgroup>
                <thead>
                  <tr className="border-b border-slate-200">
                    <th className={`${TH_LANCAMENTO} px-2`}>Data</th>
                    <th className={`${TH_LANCAMENTO} px-2`}>Descrição</th>
                    <th className={`${TH_LANCAMENTO} px-2`}>Status</th>
                    <th className={`${TH_LANCAMENTO} px-2 text-right`}>Valor</th>
                  </tr>
                </thead>
                <tbody>
                  {avulsos.map((p) => (
                    <tr key={p.id} className="border-b border-slate-100 last:border-b-0 hover:bg-slate-50/80">
                      <td className={`${TD_LANCAMENTO} whitespace-nowrap px-2`}>
                        {formatDataBr(p.dataPedido)}
                      </td>
                      <td className={`${TD_LANCAMENTO} min-w-0 truncate px-2`}>
                        {p.itens?.[0]?.descricao || 'Pedido avulso'}
                        {p.itens && p.itens.length > 1 ? (
                          <span className="text-xs text-muted-foreground"> +{p.itens.length - 1}</span>
                        ) : null}
                      </td>
                      <td className={`${TD_LANCAMENTO} min-w-0 px-2`}>
                        <StatusBadge>{p.status}</StatusBadge>
                      </td>
                      <td className={`${TD_LANCAMENTO_NUM} px-2 font-semibold`}>
                        {formatBRL(p.valorTotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        <div className="mt-4 flex flex-wrap gap-4 text-sm">
          <Link href="/estoque" className="font-semibold text-primary underline-offset-2 hover:underline">
            Estoque / fazenda
          </Link>
          <Link
            href="/transportes/custos"
            className="font-semibold text-primary underline-offset-2 hover:underline"
          >
            Custos / frota
          </Link>
          <Link
            href="/financeiro"
            className="font-semibold text-primary underline-offset-2 hover:underline"
          >
            Financeiro
          </Link>
        </div>
      </Panel>

      <ManifestacaoDialog
        open={Boolean(manifestar)}
        chave={manifestar?.chave || ''}
        numero={manifestar ? `${manifestar.serie}/${manifestar.numero}` : ''}
        produtorId={manifestar?.produtorId || ''}
        onOpenChange={(aberto) => {
          if (!aberto) setManifestar(null)
        }}
        onConcluido={(texto, erro) => {
          avisar(texto)
          if (!erro) void montarLista()
        }}
      />

      <Toast message={toast.text} tick={toast.tick} />
    </PageShell>
  )
}

function CardResumo({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="rounded-xl border border-input bg-card px-4 py-3">
      <div className="text-xs font-semibold uppercase text-muted-foreground">{rotulo}</div>
      <div className="mt-1 text-2xl font-bold tabular-nums">{valor}</div>
    </div>
  )
}

function rotuloStatus(status: string, temXml: boolean) {
  if (status === 'PROCESSADA_FAZENDA') return 'Fazenda'
  if (status === 'PROCESSADA_TRANSPORTE') return 'Frota'
  if (status === 'IGNORADA_PESSOAL') return 'Pessoal'
  // XML completo manda — mesmo se o status ficou preso em AGUARDANDO_XML.
  if (!temXml) return 'Aguardando XML'
  if (
    status === 'XML_COMPLETO' ||
    status === 'EM_REVISAO' ||
    status === 'PENDENTE' ||
    status === 'AGUARDANDO_XML'
  ) {
    return 'Pronto para Triagem'
  }
  return 'Pendente'
}

function toneStatusCompra(status: string, temXml: boolean): StatusTone {
  if (status === 'PROCESSADA_FAZENDA') return 'fazenda'
  if (status === 'PROCESSADA_TRANSPORTE') return 'frota'
  if (status === 'IGNORADA_PESSOAL') return 'neutro'
  if (!temXml) return 'pendente'
  if (
    status === 'XML_COMPLETO' ||
    status === 'EM_REVISAO' ||
    status === 'PENDENTE' ||
    status === 'AGUARDANDO_XML'
  ) {
    return 'info'
  }
  return 'pendente'
}
