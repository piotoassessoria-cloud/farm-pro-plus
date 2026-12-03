'use client'

import { Sparkles } from 'lucide-react'
import { useConsultorFiscalOpcional } from '@/components/consultor-fiscal/consultor-fiscal-context'

export function BotaoExplicarRejeicaoIa({
  cStat,
  motivo,
  modulo = 'NFE',
  className,
}: {
  cStat?: string | null
  motivo?: string | null
  modulo?: 'NFE' | 'CTE' | 'MDFE'
  className?: string
}) {
  const consultor = useConsultorFiscalOpcional()
  const textoErro = [cStat, motivo].filter(Boolean).join(' — ').trim()
  if (!textoErro || !consultor) return null

  return (
    <button
      type="button"
      className={
        className ||
        'inline-flex items-center gap-1 text-xs font-bold text-[#1a8f40] hover:underline'
      }
      onClick={() =>
        consultor.abrir({
          contextoTela: {
            modulo,
            cStat: cStat || undefined,
            erroSefaz: textoErro,
          },
          mensagem: `Explique esta rejeição da SEFAZ (${modulo}) e diga como corrigir passo a passo:\n${textoErro}`,
          enviarImediatamente: true,
        })
      }
    >
      <Sparkles className="size-3.5" />
      Explicar rejeição com IA
    </button>
  )
}
