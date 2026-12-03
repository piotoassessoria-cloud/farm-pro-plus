'use client'

import { cn } from '@/lib/utils'

export type FarmProLogoScale = 'sm' | 'md' | 'lg'

export type FarmProLogoProps = {
  /** @deprecated Prefira `iconSize` ou `scale`. */
  size?: number
  iconSize?: number
  scale?: FarmProLogoScale
  showText?: boolean
  theme?: 'dark' | 'light'
  className?: string
}

const SCALE_PRESETS: Record<
  FarmProLogoScale,
  {
    icon: number
    title: string
    subtitle: string
  }
> = {
  sm: {
    icon: 42,
    title: 'text-sm leading-none',
    subtitle: 'text-[8px] tracking-[0.12em]',
  },
  md: {
    icon: 50,
    title: 'text-base leading-tight',
    subtitle: 'text-[9px] tracking-[0.14em]',
  },
  lg: {
    icon: 60,
    title: 'text-lg leading-none',
    subtitle: 'text-[9.5px] tracking-[0.14em]',
  },
}

/** Emblema Farm Pro + — arco duplo, folhas e colinas/talhões. */
export function FarmProIcon({
  size = 60,
  className,
}: {
  size?: number
  className?: string
}) {
  return (
    <span
      className={cn(
        'flex shrink-0 items-center justify-center rounded-full bg-[#F8FAF9] p-1.5 shadow-sm ring-1 ring-amber-400/35',
        className,
      )}
      style={{ width: size, height: size }}
    >
      <svg
        width="100%"
        height="100%"
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden
      >
        {/* Arco externo duplo */}
        <path
          d="M23 11C13.5 14.5 7 23.5 7 34C7 47.8 18.2 59 32 59C40.5 59 48 54.8 52.5 48.3"
          stroke="#0B2B11"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        <path
          d="M46 18C41.8 15.2 36.8 13.8 31.5 14.2C20.5 15 12 24.2 12 35.2C12 46.2 21 55 32 55C39.2 55 45.5 51.2 49 45.5"
          stroke="#0B2B11"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        {/* Folhas superiores */}
        <path
          d="M31 11.5C32.5 8.2 36.5 6.8 40.5 7.5C39.2 11.2 35.2 12.8 31 11.5Z"
          fill="#0B2B11"
        />
        <path
          d="M41.5 13C43.2 9.8 47.2 8.8 51 9.8C49.2 13.4 45.2 14.5 41.5 13Z"
          fill="#0B2B11"
        />
        {/* Folhas ao longo do ramo */}
        <path
          d="M21 19.5C24.8 19.2 28.2 21.8 29 25.5C25.2 25.8 21.8 23.2 21 19.5Z"
          fill="#0B2B11"
        />
        <path
          d="M28.5 17.5C32.2 17.5 35.2 20.5 35.5 24.2C31.8 24.2 28.8 21.2 28.5 17.5Z"
          fill="#0B2B11"
        />
        <path
          d="M36.5 17.5C40.2 17.8 43 20.8 43 24.5C39.2 24.2 36.5 21.2 36.5 17.5Z"
          fill="#0B2B11"
        />
        <path
          d="M44 18.8C47.8 19.2 50.5 22.2 50.5 26C46.8 25.6 44 22.6 44 18.8Z"
          fill="#0B2B11"
        />
        {/* Colinas e talhões em camadas */}
        <path
          d="M13 37.5C19.5 33.5 27.5 34.5 33.5 39.5L23.5 51.5C17.5 48.5 13.8 43.5 13 37.5Z"
          fill="#22C55E"
        />
        <path
          d="M15 41.5C20.5 38.8 26.5 39.8 31 43.2L26.5 48.5C21.5 46.8 17.5 44.5 15 41.5Z"
          fill="#A3E635"
        />
        <path
          d="M23.5 51.5C30 41 42 36.5 54 38.5C51.5 48.2 42.5 55 32 55C29 55 26 53.8 23.5 51.5Z"
          fill="#16A34A"
        />
        <path
          d="M26 49.5C32.5 43.5 42 41 51.5 42.5C49 48.8 42.5 53.5 35 54.5C31.5 54.2 28.5 52.2 26 49.5Z"
          fill="#84CC16"
        />
        <path
          d="M28.5 52C34.5 47.5 42.5 46 49.5 47.2C45.5 52 39.2 55 32 55C30.8 55 29.6 53.6 28.5 52Z"
          fill="#BEF264"
        />
        {/* Contornos internos das colinas */}
        <path
          d="M13 37.5C19.5 33.5 27.5 34.5 33.5 39.5"
          stroke="#0B2B11"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <path
          d="M23.5 51.5C30 41 42 36.5 54 38.5"
          stroke="#0B2B11"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        <path
          d="M26.5 53C33 45.5 42.5 43 52 44.5"
          stroke="#0B2B11"
          strokeWidth="2.3"
          strokeLinecap="round"
        />
      </svg>
    </span>
  )
}

export function FarmProLogo({
  size,
  iconSize,
  scale = 'lg',
  showText = true,
  theme = 'dark',
  className,
}: FarmProLogoProps) {
  const preset = SCALE_PRESETS[scale]
  const resolvedIcon = iconSize ?? size ?? preset.icon

  const titleColor = theme === 'dark' ? 'text-white' : 'text-[#0B2B11]'
  const plus = theme === 'dark' ? 'text-amber-400' : 'text-amber-600'
  const subtitle = theme === 'dark' ? 'text-slate-400' : 'text-slate-500'

  return (
    <span className={cn('inline-flex max-w-full items-center gap-2.5 whitespace-nowrap', className)}>
      <FarmProIcon size={resolvedIcon} />
      {showText ? (
        <span className="min-w-0 shrink leading-none">
          <span
            className={cn(
              'block whitespace-nowrap font-extrabold tracking-wide uppercase',
              preset.title,
              titleColor,
            )}
          >
            Farm
          </span>
          <span
            className={cn(
              'block whitespace-nowrap font-extrabold uppercase',
              preset.title,
              titleColor,
            )}
          >
            Pro
            <span className={cn('ml-1 font-black', plus)}>+</span>
          </span>
          <span
            className={cn(
              'mt-1 block whitespace-nowrap font-semibold uppercase',
              preset.subtitle,
              subtitle,
            )}
          >
            Gestão rural & frota
          </span>
        </span>
      ) : null}
    </span>
  )
}
