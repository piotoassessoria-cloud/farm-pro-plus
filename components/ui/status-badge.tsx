import { cn } from '@/lib/utils'

export type StatusTone = 'pendente' | 'pago' | 'a_pagar' | 'recebido' | 'processado' | 'rejeitado' | 'cancelado' | 'neutro' | 'ativo' | 'inativo'

const TONES: Record<StatusTone, string> = {
  pendente: 'bg-amber-50 text-amber-800 border-amber-200',
  a_pagar: 'bg-sky-50 text-sky-800 border-sky-200',
  pago: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  recebido: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  processado: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  rejeitado: 'bg-rose-50 text-rose-800 border-rose-200',
  cancelado: 'bg-rose-50 text-rose-800 border-rose-200',
  ativo: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  inativo: 'bg-slate-50 text-slate-600 border-slate-200',
  neutro: 'bg-slate-50 text-slate-700 border-slate-200',
}

export function statusToneFromLabel(label: string): StatusTone {
  const t = label
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/\s+/g, '_')
  if (t.includes('CANCEL') || t.includes('REJEIT')) return t.includes('REJEIT') ? 'rejeitado' : 'cancelado'
  if (t.includes('PAGO') || t.includes('RECEBID') || t.includes('PROCESS') || t.includes('FECHAD') || t.includes('CONCLUID'))
    return t.includes('RECEBID') ? 'recebido' : 'pago'
  if (t.includes('A_PAGAR') || t.includes('APAGAR') || t === 'ABERTO') return 'a_pagar'
  if (t.includes('PEND')) return 'pendente'
  if (t === 'ATIVO') return 'ativo'
  if (t === 'INATIVO') return 'inativo'
  return 'neutro'
}

export function StatusBadge({
  children,
  tone,
  className,
}: {
  children: string
  tone?: StatusTone
  className?: string
}) {
  const resolved = tone ?? statusToneFromLabel(children)
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide',
        TONES[resolved],
        className,
      )}
    >
      {children}
    </span>
  )
}
