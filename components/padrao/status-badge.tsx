import { cn } from '@/lib/utils'
import {
  StatusBadge as StatusBadgeBase,
  statusToneFromLabel as statusToneFromLabelBase,
  type StatusTone as StatusToneBase,
} from '@/components/ui/status-badge'

export type StatusTone = StatusToneBase | 'cte' | 'info' | 'vencido' | 'autorizada' | 'atrasado' | 'frota' | 'fazenda'

const EXTRA: Record<string, string> = {
  cte: 'bg-sky-50 text-sky-800 border-sky-200',
  info: 'bg-sky-50 text-sky-800 border-sky-200',
  vencido: 'bg-rose-50 text-rose-800 border-rose-200',
  autorizada: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  atrasado: 'bg-rose-50 text-rose-800 border-rose-200',
  frota: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  fazenda: 'bg-lime-50 text-lime-900 border-lime-200',
}

export function statusToneFromLabel(label: string): StatusTone {
  const t = label
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/\s+/g, '_')
  if (t.includes('CT-E') || t.includes('CTE') || t.includes('INFORMAT')) return 'cte'
  if (t.includes('AUTORIZ')) return 'autorizada'
  if (t.includes('ATRASAD')) return 'atrasado'
  if (t.includes('FROTA')) return 'frota'
  if (t.includes('FAZENDA') || t.includes('LAVOURA')) return 'fazenda'
  if (t.includes('VENCID') || t.includes('VENCIDO')) return 'vencido'
  if (t.includes('EM_DIA') || t === 'EM_DIA') return 'pago'
  if (t.includes('VENCE')) return 'pendente'
  return statusToneFromLabelBase(label)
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
  if (resolved in EXTRA) {
    return (
      <span
        className={cn(
          'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide',
          EXTRA[resolved],
          className,
        )}
      >
        {children}
      </span>
    )
  }
  return (
    <StatusBadgeBase tone={resolved as StatusToneBase} className={className}>
      {children}
    </StatusBadgeBase>
  )
}
