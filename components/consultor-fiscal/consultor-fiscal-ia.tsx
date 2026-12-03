'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Copy, Loader2, Sparkles, Trash2, X } from 'lucide-react'
import { FarmProLogo } from '@/components/padrao/FarmProLogo'
import {
  idMensagemFiscal,
  useConsultorFiscal,
  type MensagemChatFiscal,
} from '@/components/consultor-fiscal/consultor-fiscal-context'
import { MarkdownLeve } from '@/components/consultor-fiscal/markdown-leve'
import { mensagemDePayload, mensagemErroCatch, mensagemErroResposta } from '@/lib/api-cliente'

const PERGUNTAS_RAPIDAS = [
  'Qual CFOP usar nesta operação?',
  'Como calcular Funrural e Senar?',
  'Quando preciso emitir MDF-e?',
  'O que entra como despesa no LCDPR?',
]

function rotuloContexto(ctx: Record<string, unknown> | null) {
  if (!ctx) return null
  const modulo = String(ctx.modulo || '').toUpperCase()
  if (ctx.erroSefaz || ctx.cStat) return `Diagnóstico SEFAZ${ctx.cStat ? ` · cStat ${ctx.cStat}` : ''}`
  if (modulo === 'NFE' || modulo === 'NF-E') return 'Lendo dados da NF-e aberta'
  if (modulo === 'MDFE' || modulo === 'MDF-E') return 'Lendo dados do MDF-e'
  if (modulo === 'CTE' || modulo === 'CT-E') return 'Lendo dados do CT-e'
  if (modulo) return `Contexto: ${modulo}`
  return 'Contexto da tela ativo'
}

export function ConsultorFiscalIA() {
  const {
    aberto,
    fechar,
    abrir,
    mensagens,
    setMensagens,
    contextoTela,
    limparChat,
    consumirPendenteAutoenvio,
    pendenteAutoenvio,
    definirSugestaoObs,
  } = useConsultorFiscal()
  const [rascunho, setRascunho] = useState('')
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState('')
  const fimRef = useRef<HTMLDivElement>(null)
  const enviandoRef = useRef(false)

  const enviar = useCallback(
    async (texto: string, historicoBase?: MensagemChatFiscal[]) => {
      const pergunta = texto.trim()
      if (!pergunta || enviandoRef.current) return
      enviandoRef.current = true
      setErro('')
      setCarregando(true)
      const userMsg: MensagemChatFiscal = {
        id: idMensagemFiscal(),
        papel: 'user',
        texto: pergunta,
      }
      const base = historicoBase ?? mensagens
      const proximoHistorico = [...base, userMsg]
      setMensagens(proximoHistorico)
      setRascunho('')
      try {
        const res = await fetch('/api/ia/fiscal', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mensagem: pergunta,
            historico: base.map((m) => ({ papel: m.papel, texto: m.texto })),
            contextoTela: contextoTela || undefined,
            modo: 'chat',
          }),
        })
        const json = (await res.json()) as { ok?: boolean; texto?: string; erro?: string }
        if (!res.ok || json.ok === false) {
          const msg =
            mensagemDePayload(json) ||
            (await mensagemErroResposta(res, 'Não foi possível consultar o consultor fiscal.'))
          setErro(msg)
          setMensagens([
            ...proximoHistorico,
            {
              id: idMensagemFiscal(),
              papel: 'model',
              texto: `⚠️ ${msg || 'Falha na consulta. Verifique a chave Gemini em Configurações → Integrações.'}`,
            },
          ])
          return
        }
        setMensagens([
          ...proximoHistorico,
          { id: idMensagemFiscal(), papel: 'model', texto: json.texto || '' },
        ])
      } catch (erro) {
        setErro(mensagemErroCatch(erro, 'Não foi possível consultar o consultor fiscal.'))
      } finally {
        setCarregando(false)
        enviandoRef.current = false
      }
    },
    [contextoTela, mensagens, setMensagens],
  )

  useEffect(() => {
    if (!aberto || !pendenteAutoenvio) return
    const msg = consumirPendenteAutoenvio()
    if (msg) void enviar(msg, mensagens)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só dispara no pendente
  }, [aberto, pendenteAutoenvio])

  useEffect(() => {
    fimRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [mensagens, aberto, carregando])

  async function copiar(texto: string) {
    try {
      await navigator.clipboard.writeText(texto)
      definirSugestaoObs(texto)
    } catch {
      /* ignore */
    }
  }

  const badge = rotuloContexto(contextoTela)

  return (
    <>
      {!aberto ? (
        <button
          type="button"
          onClick={() => abrir()}
          className="fixed right-4 bottom-4 z-40 flex items-center gap-2 rounded-full border border-[#D97706]/50 bg-[#0F2537] px-3.5 py-2.5 text-sm font-bold text-white shadow-lg shadow-black/20 hover:bg-[#16334B] sm:right-6 sm:bottom-6"
          aria-label="Abrir Consultor Fiscal IA"
        >
          <span className="relative flex size-8 items-center justify-center overflow-hidden rounded-full bg-white/10">
            <FarmProLogo showText={false} scale="sm" iconSize={32} theme="dark" />
            <Sparkles className="absolute -top-0.5 -right-0.5 size-3 text-[#D97706]" />
          </span>
          <span className="hidden sm:inline">Consultor Fiscal IA</span>
        </button>
      ) : null}

      {aberto ? (
        <div className="fixed inset-0 z-40 flex items-end justify-center sm:items-stretch sm:justify-end">
          <button
            type="button"
            className="absolute inset-0 bg-black/35"
            aria-label="Fechar consultor"
            onClick={fechar}
          />
          <aside
            className="absolute inset-x-3 bottom-3 z-[1] flex max-h-[80dvh] w-auto max-w-none flex-col overflow-hidden rounded-2xl bg-white shadow-2xl sm:static sm:inset-auto sm:bottom-auto sm:h-full sm:max-h-none sm:w-full sm:max-w-md sm:rounded-none"
            style={{ paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))' }}
          >
            <header className="flex shrink-0 items-start justify-between gap-3 border-b border-[#e7ebe9] px-4 py-3">
              <div className="min-w-0">
                <p className="flex items-center gap-2 text-base font-bold text-[#0F2537]">
                  <FarmProLogo showText={false} scale="sm" iconSize={22} theme="light" />
                  Consultor Fiscal IA
                </p>
                <p className="mt-0.5 text-xs text-[#5b625f]">
                  Farm Pro + · NF-e · CT-e · MDF-e · LCDPR
                </p>
                {badge ? (
                  <span className="mt-2 inline-flex rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-900">
                    {badge}
                  </span>
                ) : null}
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  title="Limpar conversa"
                  onClick={limparChat}
                  className="rounded-md p-1.5 text-[#5b625f] hover:bg-[#f4f5f4]"
                >
                  <Trash2 className="size-4" />
                </button>
                <button
                  type="button"
                  aria-label="Fechar"
                  onClick={fechar}
                  className="rounded-md p-1.5 text-[#5b625f] hover:bg-[#f4f5f4]"
                >
                  <X className="size-5" />
                </button>
              </div>
            </header>

            <div className="flex shrink-0 flex-wrap gap-2 border-b border-[#e7ebe9] px-4 py-3">
              {PERGUNTAS_RAPIDAS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={carregando}
                  onClick={() => void enviar(q)}
                  className="rounded-full border border-[#d8dbd8] bg-[#f8f9f8] px-2.5 py-1 text-[11px] font-medium text-[#3d4441] hover:border-amber-400 hover:bg-amber-50 hover:text-amber-900 disabled:opacity-50"
                >
                  {q}
                </button>
              ))}
            </div>

            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4">
              {mensagens.length === 0 && !carregando ? (
                <p className="rounded-xl bg-slate-50 px-3 py-3 text-sm text-[#5b625f]">
                  Sou o consultor do Farm Pro +. Pergunte sobre CFOP, Funrural, MDF-e, rejeições da
                  SEFAZ ou use um atalho acima.
                </p>
              ) : null}
              {mensagens.map((m) => (
                <div
                  key={m.id}
                  className={`rounded-xl px-3 py-2.5 ${
                    m.papel === 'user'
                      ? 'ml-6 bg-[#0F2537] text-sm text-white'
                      : 'mr-2 border border-[#e7ebe9] bg-white'
                  }`}
                >
                  {m.papel === 'user' ? (
                    <p className="whitespace-pre-wrap">{m.texto}</p>
                  ) : (
                    <>
                      <MarkdownLeve texto={m.texto} />
                      <button
                        type="button"
                        onClick={() => void copiar(m.texto)}
                        className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-amber-800 hover:underline"
                      >
                        <Copy className="size-3" />
                        Copiar texto para Inf. Complementares
                      </button>
                    </>
                  )}
                </div>
              ))}
              {carregando ? (
                <p className="flex items-center gap-2 text-sm text-[#5b625f]">
                  <Loader2 className="size-4 animate-spin text-amber-600" />
                  Analisando legislação…
                </p>
              ) : null}
              <div ref={fimRef} />
            </div>

            {erro ? <p className="shrink-0 px-4 text-xs font-semibold text-[#8a1f15]">{erro}</p> : null}

            <form
              className="shrink-0 border-t border-[#e7ebe9] p-3"
              onSubmit={(e) => {
                e.preventDefault()
                void enviar(rascunho)
              }}
            >
              <div className="flex gap-2">
                <textarea
                  value={rascunho}
                  onChange={(e) => setRascunho(e.target.value)}
                  rows={2}
                  placeholder="Digite sua dúvida fiscal…"
                  className="min-h-[44px] min-w-0 flex-1 resize-none rounded-lg border border-[#d8dbd8] px-3 py-2 text-sm outline-none focus:border-amber-600 focus:ring-2 focus:ring-amber-600/20"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault()
                      void enviar(rascunho)
                    }
                  }}
                />
                <button
                  type="submit"
                  disabled={carregando || !rascunho.trim()}
                  className="shrink-0 self-end rounded-lg bg-amber-600 px-3 py-2 text-sm font-bold text-white hover:bg-amber-700 disabled:opacity-50"
                >
                  Enviar
                </button>
              </div>
            </form>
          </aside>
        </div>
      ) : null}
    </>
  )
}
