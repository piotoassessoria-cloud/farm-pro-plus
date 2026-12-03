import { Sprout } from 'lucide-react'
import { cn } from '@/lib/utils'

/** Marca Farm Pro + em uma linha — + em esmeralda. */
export function MarcaFarmPro({
  className,
  tone = 'light',
  showIcon = false,
  size = 'md',
}: {
  className?: string
  /** light = texto escuro (login); dark = texto branco (sidebar). */
  tone?: 'light' | 'dark'
  showIcon?: boolean
  size?: 'sm' | 'md' | 'lg'
}) {
  const nome =
    size === 'lg'
      ? 'text-xl font-black tracking-tight'
      : size === 'sm'
        ? 'text-sm font-black tracking-tight'
        : 'text-base font-black tracking-tight'
  const cor = tone === 'dark' ? 'text-white' : 'text-[#1d201f]'

  return (
    <span className={cn('inline-flex items-center gap-2 whitespace-nowrap', className)}>
      {showIcon ? (
        <span
          className={cn(
            'flex shrink-0 items-center justify-center rounded-xl bg-[#16A34A] text-white',
            size === 'lg' ? 'size-12' : size === 'sm' ? 'size-8' : 'size-10',
          )}
        >
          <Sprout className={size === 'lg' ? 'size-7' : 'size-5'} aria-hidden />
        </span>
      ) : null}
      <span className={cn(nome, cor)}>
        Farm Pro
        <span className="text-emerald-500 font-extrabold">+</span>
      </span>
    </span>
  )
}

export const MARCA_NOME = 'Farm Pro +'
export const MARCA_SUBTITULO = 'Gestão Rural, Fiscal & Frota'
export const MARCA_TITULO_CURTO = 'Farm Pro+'
