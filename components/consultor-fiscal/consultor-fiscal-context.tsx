'use client'

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import type { ContextoTelaFiscal } from '@/lib/ia/fiscal-system'

export type MensagemChatFiscal = {
  id: string
  papel: 'user' | 'model'
  texto: string
}

type AbrirOpcoes = {
  mensagem?: string
  contextoTela?: ContextoTelaFiscal | null
  enviarImediatamente?: boolean
}

type ConsultorFiscalCtx = {
  aberto: boolean
  mensagens: MensagemChatFiscal[]
  contextoTela: ContextoTelaFiscal | null
  pendenteAutoenvio: string | null
  /** Última observação sugerida pela IA para Inf. Complementares. */
  ultimaSugestaoObs: string | null
  definirSugestaoObs: (texto: string | null) => void
  abrir: (opcoes?: AbrirOpcoes) => void
  fechar: () => void
  definirContextoTela: (ctx: ContextoTelaFiscal | null) => void
  setMensagens: React.Dispatch<React.SetStateAction<MensagemChatFiscal[]>>
  limparChat: () => void
  consumirPendenteAutoenvio: () => string | null
}

const Ctx = createContext<ConsultorFiscalCtx | null>(null)

function idMsg() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

export function ConsultorFiscalProvider({ children }: { children: ReactNode }) {
  const [aberto, setAberto] = useState(false)
  const [mensagens, setMensagens] = useState<MensagemChatFiscal[]>([])
  const [contextoTela, setContextoTela] = useState<ContextoTelaFiscal | null>(null)
  const [pendenteAutoenvio, setPendenteAutoenvio] = useState<string | null>(null)
  const [ultimaSugestaoObs, setUltimaSugestaoObs] = useState<string | null>(null)
  const pendenteRef = useRef<string | null>(null)

  const definirSugestaoObs = useCallback((texto: string | null) => {
    const t = String(texto || '').trim()
    setUltimaSugestaoObs(t || null)
  }, [])

  const abrir = useCallback((opcoes?: AbrirOpcoes) => {
    if (opcoes?.contextoTela) setContextoTela(opcoes.contextoTela)
    setAberto(true)
    const msg = opcoes?.mensagem?.trim()
    if (!msg) return
    if (opcoes?.enviarImediatamente === false) {
      setMensagens((atual) => [...atual, { id: idMsg(), papel: 'user', texto: msg }])
      return
    }
    pendenteRef.current = msg
    setPendenteAutoenvio(msg)
  }, [])

  const fechar = useCallback(() => setAberto(false), [])

  const limparChat = useCallback(() => {
    setMensagens([])
    pendenteRef.current = null
    setPendenteAutoenvio(null)
  }, [])

  const consumirPendenteAutoenvio = useCallback(() => {
    const valor = pendenteRef.current
    pendenteRef.current = null
    setPendenteAutoenvio(null)
    return valor
  }, [])

  const value = useMemo(
    () => ({
      aberto,
      mensagens,
      contextoTela,
      pendenteAutoenvio,
      ultimaSugestaoObs,
      definirSugestaoObs,
      abrir,
      fechar,
      definirContextoTela: setContextoTela,
      setMensagens,
      limparChat,
      consumirPendenteAutoenvio,
    }),
    [
      aberto,
      mensagens,
      contextoTela,
      pendenteAutoenvio,
      ultimaSugestaoObs,
      definirSugestaoObs,
      abrir,
      fechar,
      limparChat,
      consumirPendenteAutoenvio,
    ],
  )

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useConsultorFiscal() {
  const ctx = useContext(Ctx)
  if (!ctx) {
    throw new Error('useConsultorFiscal deve ser usado dentro de ConsultorFiscalProvider')
  }
  return ctx
}

export function useConsultorFiscalOpcional() {
  return useContext(Ctx)
}

export { idMsg as idMensagemFiscal }
