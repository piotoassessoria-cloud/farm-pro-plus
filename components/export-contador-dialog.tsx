'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Download, Loader2, Package } from 'lucide-react'
import type { ContaOpcaoDto, UsuarioPublico } from '@/lib/auth-client'
import { buscarSessao } from '@/lib/auth-client'
import type {
  ContagemExportContador,
  PastasExportContador,
  PreviewExportContador,
} from '@/lib/export-contador-tipos'
import { PASTAS_EXPORT_PADRAO } from '@/lib/export-contador-tipos'
import { GhostButton, Modal, NextButton, PrimaryButton } from '@/components/cadastro-ui'
import { mensagemDePayload, mensagemErroCatch, mensagemErroResposta } from '@/lib/api-cliente'

const MESES = [
  { v: 1, l: 'Janeiro' },
  { v: 2, l: 'Fevereiro' },
  { v: 3, l: 'Março' },
  { v: 4, l: 'Abril' },
  { v: 5, l: 'Maio' },
  { v: 6, l: 'Junho' },
  { v: 7, l: 'Julho' },
  { v: 8, l: 'Agosto' },
  { v: 9, l: 'Setembro' },
  { v: 10, l: 'Outubro' },
  { v: 11, l: 'Novembro' },
  { v: 12, l: 'Dezembro' },
]

type Props = {
  aberto: boolean
  onClose: () => void
  /** Pré-seleciona fazenda (ex.: linha do portfólio). */
  contaIdInicial?: string
  mesInicial?: number
  anoInicial?: number
}

function resumoTexto(c: ContagemExportContador): string {
  const partes: string[] = []
  if (c.emitidas) partes.push(`${c.emitidas} NF-e emitida${c.emitidas === 1 ? '' : 's'}`)
  if (c.comprasComXml) partes.push(`${c.comprasComXml} compra${c.comprasComXml === 1 ? '' : 's'} com XML`)
  if (c.canceladas) partes.push(`${c.canceladas} cancelada${c.canceladas === 1 ? '' : 's'}`)
  if (c.cce) partes.push(`${c.cce} CC-e`)
  if (c.mdfe) partes.push(`${c.mdfe} MDF-e`)
  if (c.cteEmitidos) partes.push(`${c.cteEmitidos} CT-e emitido${c.cteEmitidos === 1 ? '' : 's'}`)
  if (c.cteRecebidos) partes.push(`${c.cteRecebidos} CT-e recebido${c.cteRecebidos === 1 ? '' : 's'}`)
  return partes.length ? partes.join(', ') : 'Nenhum documento com XML no período.'
}

export function ExportContadorDialog({
  aberto,
  onClose,
  contaIdInicial,
  mesInicial,
  anoInicial,
}: Props) {
  const agora = useMemo(() => new Date(), [])
  const [eu, setEu] = useState<UsuarioPublico | null>(null)
  const [contas, setContas] = useState<ContaOpcaoDto[]>([])
  const [mes, setMes] = useState(mesInicial || agora.getMonth() + 1)
  const [ano, setAno] = useState(anoInicial || agora.getFullYear())
  const [contaId, setContaId] = useState(contaIdInicial || '')
  const [todas, setTodas] = useState(false)
  const [pastas, setPastas] = useState<PastasExportContador>({ ...PASTAS_EXPORT_PADRAO })
  const [preview, setPreview] = useState<PreviewExportContador | null>(null)
  const [carregandoPreview, setCarregandoPreview] = useState(false)
  const [baixando, setBaixando] = useState(false)
  const [buscandoXml, setBuscandoXml] = useState(false)
  const [erro, setErro] = useState('')

  useEffect(() => {
    if (!aberto) return
    setMes(mesInicial || agora.getMonth() + 1)
    setAno(anoInicial || agora.getFullYear())
    setContaId(contaIdInicial || '')
    setTodas(false)
    setPastas({ ...PASTAS_EXPORT_PADRAO })
    setPreview(null)
    setErro('')
    void (async () => {
      const sessao = await buscarSessao()
      setEu(sessao)
      if (sessao?.funcao === 'ADMIN') {
        try {
          const res = await fetch('/api/auth/me', { cache: 'no-store' })
          const json = (await res.json()) as { contas?: ContaOpcaoDto[]; usuario?: UsuarioPublico }
          setContas(Array.isArray(json.contas) ? json.contas : [])
          if (!contaIdInicial && json.usuario?.contaId) setContaId(json.usuario.contaId)
        } catch {
          setContas([])
        }
      } else if (sessao?.contaId) {
        setContaId(sessao.contaId)
      }
    })()
  }, [aberto, contaIdInicial, mesInicial, anoInicial, agora])

  const carregarPreview = useCallback(async () => {
    if (!aberto) return
    setCarregandoPreview(true)
    setErro('')
    try {
      const qs = new URLSearchParams({
        mes: String(mes),
        ano: String(ano),
      })
      if (eu?.funcao === 'ADMIN') {
        if (todas) qs.set('todas', '1')
        else if (contaId) qs.set('contaId', contaId)
      }
      for (const [k, v] of Object.entries(pastas)) {
        qs.set(k, v ? '1' : '0')
      }
      const res = await fetch(`/api/export/contador/preview?${qs}`, { cache: 'no-store' })
      const json = (await res.json()) as PreviewExportContador & { ok?: boolean; erro?: string }
      if (!res.ok || !('totais' in json)) {
        setPreview(null)
        setErro(
          mensagemDePayload(json) ||
            (await mensagemErroResposta(res, 'Não foi possível montar a prévia.')),
        )
        return
      }
      setPreview(json)
    } catch (erro) {
      setPreview(null)
      setErro(mensagemErroCatch(erro, 'Não foi possível montar a prévia.'))
    } finally {
      setCarregandoPreview(false)
    }
  }, [aberto, mes, ano, contaId, todas, pastas, eu?.funcao])

  useEffect(() => {
    if (!aberto) return
    const t = setTimeout(() => void carregarPreview(), 250)
    return () => clearTimeout(t)
  }, [aberto, carregarPreview])

  async function baixar() {
    setBaixando(true)
    setErro('')
    try {
      const res = await fetch('/api/export/contador', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mes,
          ano,
          pastas,
          ...(eu?.funcao === 'ADMIN'
            ? todas
              ? { todas: true }
              : { contaId: contaId || undefined }
            : {}),
        }),
      })
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { erro?: string }
        throw new Error(
          mensagemDePayload(json) || (await mensagemErroResposta(res, 'Falha ao gerar o ZIP.')),
        )
      }
      const blob = await res.blob()
      const nome =
        res.headers.get('X-FarmPro-Arquivo') ||
        // Cabeçalho legado (pré-rebrand), se algum proxy/cache ainda o devolver
        res.headers.get('X-AgroNota-Arquivo') ||
        `Contador_${ano}-${String(mes).padStart(2, '0')}.zip`
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = nome
      a.click()
      URL.revokeObjectURL(url)
      onClose()
    } catch (e) {
      setErro(mensagemErroCatch(e, 'Falha ao baixar.'))
    } finally {
      setBaixando(false)
    }
  }

  async function buscarXmlPendentes() {
    setBuscandoXml(true)
    setErro('')
    try {
      if (eu?.funcao === 'ADMIN' && contaId && !todas) {
        await fetch('/api/auth/conta-ativa', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contaId }),
        })
      }
      const res = await fetch('/api/sefaz/consultar-contra', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })
      const json = (await res.json()) as { mensagem?: string; erro?: boolean }
      if (!res.ok) {
        throw new Error(
          mensagemDePayload(json) || (await mensagemErroResposta(res, 'Falha ao consultar a SEFAZ.')),
        )
      }
      await carregarPreview()
    } catch (e) {
      setErro(mensagemErroCatch(e, 'Falha ao buscar XMLs.'))
    } finally {
      setBuscandoXml(false)
    }
  }

  if (!aberto) return null

  const anos = [ano - 1, ano, ano + 1].filter((y, i, arr) => arr.indexOf(y) === i)

  return (
    <Modal
      title="Exportar pacote para o contador"
      onClose={onClose}
      footer={
        <>
          <GhostButton onClick={onClose}>Cancelar</GhostButton>
          <NextButton onClick={() => void baixar()} disabled={baixando || carregandoPreview}>
            {baixando ? (
              <>
                <Loader2 className="mr-1 inline size-4 animate-spin" /> Gerando…
              </>
            ) : (
              <>
                <Download className="mr-1 inline size-4" /> Baixar .zip
              </>
            )}
          </NextButton>
        </>
      }
    >
      <div className="flex items-start gap-3 rounded-xl bg-[#e8f7ee] px-4 py-3 text-sm text-[#1a8f40]">
        <Package className="mt-0.5 size-5 shrink-0" />
        <p>
          Gera um ZIP com XMLs organizados (emitidas, eventos, compras, MDF-e) e planilha CSV
          (UTF-8 com BOM, separador <strong>;</strong>) para o Excel.
        </p>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="text-sm font-semibold text-[#2b2f2d]">Mês</span>
          <select
            value={mes}
            onChange={(e) => setMes(Number(e.target.value))}
            className="mt-1.5 h-11 w-full rounded-lg border border-[#d7dbd8] px-3 text-sm outline-none focus:border-[#1fa34a]"
          >
            {MESES.map((m) => (
              <option key={m.v} value={m.v}>
                {m.l}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-sm font-semibold text-[#2b2f2d]">Ano</span>
          <select
            value={ano}
            onChange={(e) => setAno(Number(e.target.value))}
            className="mt-1.5 h-11 w-full rounded-lg border border-[#d7dbd8] px-3 text-sm outline-none focus:border-[#1fa34a]"
          >
            {anos.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </label>
      </div>

      {eu?.funcao === 'ADMIN' ? (
        <div className="mt-3 space-y-2">
          <label className="flex items-center gap-2 text-sm font-semibold text-[#2b2f2d]">
            <input
              type="checkbox"
              checked={todas}
              onChange={(e) => setTodas(e.target.checked)}
            />
            Exportar todas as fazendas (subpastas no ZIP)
          </label>
          {!todas ? (
            <label className="block">
              <span className="text-sm font-semibold text-[#2b2f2d]">Fazenda</span>
              <select
                value={contaId}
                onChange={(e) => setContaId(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-lg border border-[#d7dbd8] px-3 text-sm outline-none focus:border-[#1fa34a]"
              >
                {contas.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
        </div>
      ) : null}

      <fieldset className="mt-4">
        <legend className="text-sm font-semibold text-[#2b2f2d]">Incluir no ZIP</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {(
            [
              ['emitidas', '01 — NF-e emitidas autorizadas'],
              ['eventos', '02 — Canceladas / CC-e'],
              ['compras', '03 — Compras (procNFe)'],
              ['mdfe', '04 — MDF-e transportes'],
              ['cteEmitidos', '05 — CT-e emitidos'],
              ['cteRecebidos', '06 — CT-e recebidos'],
              ['resumo', 'Resumo fiscal CSV'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="flex items-center gap-2 text-sm text-[#3c4240]">
              <input
                type="checkbox"
                checked={pastas[key]}
                onChange={(e) => setPastas((p) => ({ ...p, [key]: e.target.checked }))}
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="mt-4 rounded-xl border border-[#e3e6e4] bg-[#f8faf9] px-4 py-3 text-sm">
        <p className="font-bold text-[#1d201f]">Prévia</p>
        {carregandoPreview ? (
          <p className="mt-1 inline-flex items-center gap-2 text-[#6b726e]">
            <Loader2 className="size-4 animate-spin" /> Contando documentos…
          </p>
        ) : preview ? (
          <p className="mt-1 text-[#2b2f2d]">{resumoTexto(preview.totais)}</p>
        ) : (
          <p className="mt-1 text-[#6b726e]">Sem prévia.</p>
        )}
      </div>

      {preview?.avisoAguardandoXml ? (
        <div className="mt-3 rounded-xl border border-[#f0c36a] bg-[#fff4d6] px-4 py-3 text-sm text-[#8a5a00]">
          <p className="flex items-start gap-2 font-semibold">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            {preview.totais.comprasAguardandoXml} compra(s) no período ainda sem XML completo
            (AGUARDANDO_XML).
          </p>
          <PrimaryButton
            onClick={() => void buscarXmlPendentes()}
            disabled={buscandoXml || todas}
          >
            {buscandoXml ? (
              <>
                <Loader2 className="mr-1 inline size-4 animate-spin" /> Consultando SEFAZ…
              </>
            ) : (
              'Baixar XMLs pendentes agora'
            )}
          </PrimaryButton>
          {todas ? (
            <p className="mt-2 text-xs">
              Para buscar XML, desmarque “todas as fazendas” e escolha uma conta.
            </p>
          ) : null}
        </div>
      ) : null}

      {erro ? <p className="mt-3 text-sm font-semibold text-[#8a1f15]">{erro}</p> : null}
    </Modal>
  )
}

/** Botão + diálogo reutilizável. */
export function ExportContadorBotao({
  label = 'Pacote contador',
  contaIdInicial,
  mesInicial,
  anoInicial,
  className,
}: {
  label?: string
  contaIdInicial?: string
  mesInicial?: number
  anoInicial?: number
  className?: string
}) {
  const [aberto, setAberto] = useState(false)
  return (
    <>
      <button
        type="button"
        onClick={() => setAberto(true)}
        className={
          className ||
          'inline-flex items-center gap-2 rounded-lg border border-[#d7dbd8] bg-white px-3 py-2 text-sm font-bold text-[#3c4240] hover:bg-[#f5f7f6]'
        }
      >
        <Package className="size-4 text-[#1fa34a]" aria-hidden />
        {label}
      </button>
      <ExportContadorDialog
        aberto={aberto}
        onClose={() => setAberto(false)}
        contaIdInicial={contaIdInicial}
        mesInicial={mesInicial}
        anoInicial={anoInicial}
      />
    </>
  )
}
