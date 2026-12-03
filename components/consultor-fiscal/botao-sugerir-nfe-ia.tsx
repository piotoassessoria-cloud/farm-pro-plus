'use client'

import { useState } from 'react'
import { Loader2, Sparkles } from 'lucide-react'
import { useConsultorFiscalOpcional } from '@/components/consultor-fiscal/consultor-fiscal-context'
import { mensagemDePayload, mensagemErroCatch, mensagemErroResposta } from '@/lib/api-cliente'
import type { ContextoTelaFiscal } from '@/lib/ia/fiscal-system'

export function BotaoSugerirNfeIa({
  contexto,
  onAplicar,
}: {
  contexto: ContextoTelaFiscal
  onAplicar: (sugestao: {
    cfop?: string
    cst?: string
    observacoes?: string
    explicacao?: string
  }) => void
}) {
  const consultor = useConsultorFiscalOpcional()
  const [carregando, setCarregando] = useState(false)
  const [aviso, setAviso] = useState('')

  async function sugerir() {
    setCarregando(true)
    setAviso('')
    consultor?.definirContextoTela(contexto)
    try {
      const res = await fetch('/api/ia/fiscal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mensagem:
            'Sugira CFOP, CST/CSOSN e texto padrão de Informações Complementares para esta operação de produtor rural.',
          contextoTela: contexto,
          modo: 'sugerir_nfe',
        }),
      })
      const json = (await res.json()) as {
        ok?: boolean
        erro?: string
        texto?: string
        sugestao?: {
          cfop?: string
          cst?: string
          observacoes?: string
          explicacao?: string
        } | null
      }
      if (!res.ok || json.ok === false) {
        setAviso(
          mensagemDePayload(json) ||
            (await mensagemErroResposta(res, 'Não foi possível obter sugestão.')),
        )
        consultor?.abrir({
          mensagem: `Explique qual CFOP/CST usar nesta operação e proponha texto de Inf. Complementares.\n\nContexto: ${JSON.stringify(contexto)}`,
          contextoTela: contexto,
          enviarImediatamente: true,
        })
        return
      }
      const sugestao = json.sugestao || { explicacao: json.texto }
      if (sugestao.observacoes?.trim()) {
        consultor?.definirSugestaoObs(sugestao.observacoes.trim())
      }
      onAplicar(sugestao)
      setAviso(
        [
          sugestao.cfop ? `CFOP ${sugestao.cfop}` : null,
          sugestao.cst ? `CST ${sugestao.cst}` : null,
          sugestao.observacoes ? 'obs. sugerida' : null,
          'aplicados pela IA — revise antes de transmitir.',
        ]
          .filter(Boolean)
          .join(' · '),
      )
      if (sugestao.explicacao && consultor) {
        consultor.definirContextoTela(contexto)
        consultor.abrir()
        consultor.setMensagens((atual) => [
          ...atual,
          {
            id: `${Date.now()}-sug`,
            papel: 'model',
            texto: sugestao.explicacao || '',
          },
        ])
      }
    } catch (erro) {
      setAviso(mensagemErroCatch(erro, 'Não foi possível consultar a IA.'))
    } finally {
      setCarregando(false)
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        disabled={carregando}
        onClick={() => void sugerir()}
        className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#1fa34a] bg-[#eaf7ef] px-3 py-2 text-sm font-bold text-[#1a8f40] hover:bg-[#dff3e6] disabled:opacity-50"
      >
        {carregando ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
        Sugerir CFOP / Obs. com IA
      </button>
      {aviso ? <p className="text-xs font-medium text-[#5b625f]">{aviso}</p> : null}
    </div>
  )
}
