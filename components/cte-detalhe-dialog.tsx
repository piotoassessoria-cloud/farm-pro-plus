'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { mensagemDePayload, mensagemErroCatch, mensagemErroResposta } from '@/lib/api-cliente'
import { formatBRL } from '@/lib/invoices'
import type { CteApi } from '@/lib/cte/ui'
import {
  rotuloStatus,
  statusFinanceiroNormalizado,
  type LancamentoDto,
} from '@/lib/financeiro'
import { Button } from '@/components/ui/button'

type CentroOpt = { id: string; nome: string; codigo?: string }
type SafraOpt = { id: string; nome: string }

export function CteDetalheDialog({
  cte,
  onClose,
  onAtualizado,
}: {
  cte: CteApi
  onClose: () => void
  onAtualizado?: (cte: CteApi) => void
}) {
  const tomado = cte.origem === 'RECEBIDA_CONTRA'
  const semXml =
    cte.statusXml === 'SEM_XML_TERCEIRO' || !String(cte.xmlOriginal || '').trim()
  const [centros, setCentros] = useState<CentroOpt[]>([])
  const [safras, setSafras] = useState<SafraOpt[]>([])
  const [centroId, setCentroId] = useState(cte.centroCustoFazendaId || '')
  const [safraId, setSafraId] = useState(cte.safraId || '')
  const [salvando, setSalvando] = useState(false)
  const [anexando, setAnexando] = useState(false)
  const [erro, setErro] = useState('')
  const [okMsg, setOkMsg] = useState(
    cte.centroCustoFazendaId ? 'Frete já classificado no centro de custo da fazenda.' : '',
  )
  const [lancamento, setLancamento] = useState<LancamentoDto | null>(null)
  const [carregandoFin, setCarregandoFin] = useState(tomado)
  const inputAnexo = useRef<HTMLInputElement>(null)
  const secaoClassificar = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!tomado) return
    void Promise.all([
      fetch('/api/cadastros/centros-custo?tipo=FAZENDA&ativos=1', { cache: 'no-store' }),
      fetch('/api/plantio/safras', { cache: 'no-store' }),
    ]).then(async ([resC, resS]) => {
      if (resC.ok) {
        const json = (await resC.json()) as { itens?: CentroOpt[] }
        setCentros(json.itens || [])
      }
      if (resS.ok) {
        const json = (await resS.json()) as { safras?: SafraOpt[] }
        setSafras(json.safras || [])
      }
    })
  }, [tomado])

  useEffect(() => {
    if (!tomado) {
      setCarregandoFin(false)
      return
    }
    let cancel = false
    setCarregandoFin(true)
    void fetch('/api/financeiro', { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) return
        const json = (await res.json()) as { lancamentos?: LancamentoDto[] }
        if (cancel) return
        const lista = Array.isArray(json.lancamentos) ? json.lancamentos : []
        const vinculo =
          lista.find(
            (item) => item.origemTipo === 'CTE_IMPORTADO' && item.origemId === cte.id,
          ) ||
          (cte.despesaId ? lista.find((item) => item.id === cte.despesaId) : undefined) ||
          null
        setLancamento(vinculo)
      })
      .finally(() => {
        if (!cancel) setCarregandoFin(false)
      })
    return () => {
      cancel = true
    }
  }, [tomado, cte.id, cte.despesaId])

  async function classificar() {
    if (!centroId) {
      setErro('Selecione o centro de custo da fazenda.')
      return
    }
    setSalvando(true)
    setErro('')
    try {
      const res = await fetch('/api/cte', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: cte.id,
          centroCustoFazendaId: centroId,
          safraId: safraId || null,
        }),
      })
      const json = (await res.json()) as { ok?: boolean; item?: CteApi; erro?: string }
      if (!res.ok || !json.ok || !json.item) {
        const msg =
          mensagemDePayload(json) || (await mensagemErroResposta(res, 'Falha ao classificar.'))
        throw new Error(msg)
      }
      setOkMsg('Frete classificado: contas a pagar e despesa rural (LCDPR) atualizados.')
      onAtualizado?.(json.item)
      // Recarrega vínculo financeiro
      const resFin = await fetch('/api/financeiro', { cache: 'no-store' })
      if (resFin.ok) {
        const fin = (await resFin.json()) as { lancamentos?: LancamentoDto[] }
        const lista = Array.isArray(fin.lancamentos) ? fin.lancamentos : []
        setLancamento(
          lista.find(
            (item) => item.origemTipo === 'CTE_IMPORTADO' && item.origemId === cte.id,
          ) || null,
        )
      }
    } catch (error) {
      setErro(mensagemErroCatch(error, 'Falha ao classificar.'))
    } finally {
      setSalvando(false)
    }
  }

  async function anexarArquivo(file: File) {
    setAnexando(true)
    setErro('')
    try {
      const nome = file.name.toLowerCase()
      if (nome.endsWith('.xml') || file.type.includes('xml') || file.type === 'text/plain') {
        const xml = await file.text()
        const res = await fetch('/api/cte/importar', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ xml }),
        })
        const json = (await res.json()) as { ok?: boolean; mensagem?: string; erro?: string }
        if (!res.ok || json.ok === false) {
          const msg =
            mensagemDePayload(json) ||
            (json.mensagem && String(json.mensagem).trim()) ||
            (await mensagemErroResposta(res, 'Falha ao anexar XML.'))
          throw new Error(msg)
        }
        setOkMsg(json.mensagem || 'XML anexado ao CT-e.')
        const resCte = await fetch('/api/cte', { cache: 'no-store' })
        const cteJson = (await resCte.json()) as { ok?: boolean; ctes?: CteApi[] }
        const atualizado = cteJson.ctes?.find((c) => c.id === cte.id)
        if (atualizado) onAtualizado?.(atualizado)
        return
      }

      const body = new FormData()
      body.append('arquivo', file)
      body.append('chave', cte.chaveAcesso || '')
      const res = await fetch('/api/cte/ler-dacte', { method: 'POST', body })
      const json = (await res.json()) as { ok?: boolean; erro?: string; mensagem?: string }
      if (!res.ok || !json.ok) {
        const msg =
          mensagemDePayload(json) ||
          (await mensagemErroResposta(res, 'Não foi possível ler o DACTE PDF.'))
        throw new Error(msg)
      }
      setOkMsg(
        'DACTE lido. Confira os dados na importação rápida (Importar chaves) se ainda faltar XML.',
      )
    } catch (error) {
      setErro(mensagemErroCatch(error, 'Falha ao anexar arquivo.'))
    } finally {
      setAnexando(false)
      if (inputAnexo.current) inputAnexo.current.value = ''
    }
  }

  const centroNome =
    centros.find((c) => c.id === (lancamento?.centroCustoId || centroId))?.nome ||
    lancamento?.centroCusto?.nome ||
    '—'
  const safraNome = safras.find((s) => s.id === safraId)?.nome || (safraId ? 'Safra vinculada' : '—')
  const statusFin = lancamento
    ? rotuloStatus(lancamento.status, lancamento.tipo)
    : null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" onMouseDown={onClose}>
      <div
        className="max-h-[90vh] w-full max-w-xl overflow-auto rounded-2xl bg-white p-6 shadow-2xl"
        role="dialog"
        aria-label="Detalhes do CT-e"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <h2 className="text-xl font-bold text-[#0F2537]">
          CT-e {cte.serie}/{cte.numero}
        </h2>
        <p className="mt-1 text-sm text-slate-500">{cte.chaveAcesso}</p>
        <dl className="mt-5 grid gap-3 text-sm sm:grid-cols-2">
          <Item label="Emitente" valor={cte.emitenteNome} />
          <Item label="Tomador" valor={cte.tomadorNome} />
          <Item label="Percurso" valor={`${cte.ufInicio || '—'} → ${cte.ufFim || '—'}`} />
          <Item label="Municípios" valor={`${cte.municipioInicio || '—'} → ${cte.municipioFim || '—'}`} />
          <Item label="CFOP" valor={cte.cfop || '—'} />
          <Item label="Natureza" valor={cte.naturezaOperacao || '—'} />
          <Item label="Valor prestação" valor={formatBRL(cte.valorPrestacao)} />
          <Item label="Valor a receber" valor={formatBRL(cte.valorReceber || cte.valorPrestacao)} />
          <Item label="Placa" valor={cte.placaVeiculo || '—'} />
          <Item label="Motorista" valor={cte.motoristaNome || cte.motoristaCpf || '—'} />
          <Item label="Protocolo" valor={cte.protocolo || '—'} />
          <Item label="Origem" valor={cte.origem === 'EMITIDA' ? 'Emitido (receita)' : 'Tomado (despesa)'} />
          <Item
            label="XML"
            valor={semXml ? 'SEM_XML_TERCEIRO (SEFAZ não liberou)' : 'Disponível'}
          />
        </dl>
        {cte.observacao ? (
          <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            {cte.observacao}
          </p>
        ) : null}
        {cte.chavesNfeVinculadas?.length ? (
          <div className="mt-5">
            <p className="text-sm font-semibold text-[#0F2537]">NF-e transportadas</p>
            <ul className="mt-2 max-h-40 space-y-1 overflow-auto rounded-lg border border-slate-200 p-3 font-mono text-xs">
              {cte.chavesNfeVinculadas.map((chave) => (
                <li key={chave}>{chave}</li>
              ))}
            </ul>
          </div>
        ) : null}

        {tomado ? (
          <div className="mt-5 rounded-xl border border-[#0F2537]/15 bg-slate-50 p-4">
            <p className="text-sm font-semibold text-[#0F2537]">Vínculo Financeiro & Fiscal</p>
            {carregandoFin ? (
              <p className="mt-2 text-xs text-slate-500">Buscando lançamento na conta ativa…</p>
            ) : lancamento ? (
              <div className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
                <Item label="Valor rateado" valor={formatBRL(lancamento.valor)} />
                <Item
                  label="Status"
                  valor={
                    statusFinanceiroNormalizado(lancamento.status) === 'PAGO' ? 'Pago' : 'Pendente'
                  }
                />
                <Item label="Centro de custo" valor={centroNome} />
                <Item label="Safra" valor={safraNome} />
                <div className="sm:col-span-2 mt-1">
                  <Link
                    href={`/financeiro?lancamentoId=${encodeURIComponent(lancamento.id)}`}
                    className="inline-flex h-10 items-center justify-center rounded-lg bg-amber-600 px-4 text-sm font-bold text-white hover:bg-amber-700"
                  >
                    Abrir no Financeiro
                  </Link>
                  {statusFin ? (
                    <span className="ml-2 text-xs text-slate-500">({statusFin})</span>
                  ) : null}
                </div>
              </div>
            ) : (
              <p className="mt-2 text-xs text-slate-600">
                Nenhum título financeiro gerado ainda. Classifique o frete abaixo para ratear no
                Financeiro / LCDPR.
              </p>
            )}
          </div>
        ) : null}

        {tomado && semXml ? (
          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4">
            <p className="text-sm font-semibold text-amber-900">CT-e Sem XML (terceiro)</p>
            <p className="mt-1 text-xs text-amber-800">
              A SEFAZ não liberou o XML completo. Anexe o XML/DACTE quando disponível ou rateie o
              frete no Financeiro mesmo assim.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <input
                ref={inputAnexo}
                type="file"
                accept=".xml,application/xml,text/xml,.pdf,application/pdf"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file) void anexarArquivo(file)
                }}
              />
              <Button
                type="button"
                variant="secondary"
                disabled={anexando}
                onClick={() => inputAnexo.current?.click()}
              >
                {anexando ? 'Anexando…' : 'Anexar XML/DACTE PDF'}
              </Button>
              {!lancamento ? (
                <Button
                  type="button"
                  disabled={salvando}
                  onClick={() => {
                    secaoClassificar.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
                    if (centroId) void classificar()
                    else setErro('Selecione o centro de custo abaixo para ratear no Financeiro.')
                  }}
                >
                  Ratear no Financeiro
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}

        {tomado ? (
          <div
            ref={secaoClassificar}
            className="mt-5 rounded-xl border border-slate-200 bg-white p-4"
          >
            <p className="text-sm font-semibold text-[#0F2537]">Classificar frete tomado</p>
            <p className="mt-1 text-xs text-slate-500">
              Gera contas a pagar no Financeiro e despesa rural na Simulação de IR (LCDPR).
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="text-sm">
                <span className="mb-1 block text-xs font-semibold text-slate-500">Centro de custo</span>
                <select
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3"
                  value={centroId}
                  onChange={(e) => setCentroId(e.target.value)}
                >
                  <option value="">Selecione…</option>
                  {centros.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm">
                <span className="mb-1 block text-xs font-semibold text-slate-500">Safra (opcional)</span>
                <select
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3"
                  value={safraId}
                  onChange={(e) => setSafraId(e.target.value)}
                >
                  <option value="">Sem safra</option>
                  {safras.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nome}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {erro ? <p className="mt-2 text-sm text-red-600">{erro}</p> : null}
            {okMsg ? <p className="mt-2 text-sm text-emerald-700">{okMsg}</p> : null}
            <Button
              type="button"
              className="mt-3"
              disabled={salvando || !centroId}
              onClick={() => void classificar()}
            >
              {salvando
                ? 'Salvando…'
                : cte.centroCustoFazendaId || lancamento
                  ? 'Atualizar classificação'
                  : 'Classificar frete'}
            </Button>
          </div>
        ) : null}

        <div className="mt-6 flex justify-end">
          <Button type="button" variant="secondary" onClick={onClose}>
            Fechar
          </Button>
        </div>
      </div>
    </div>
  )
}

function Item({ label, valor }: { label: string; valor: string }) {
  return (
    <div>
      <dt className="text-xs font-semibold text-slate-500">{label}</dt>
      <dd className="mt-0.5 font-medium text-[#0F2537]">{valor}</dd>
    </div>
  )
}
