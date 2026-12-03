'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'

const links = [
  { href: '/plantio/operacoes', label: 'Operações de campo' },
  { href: '/plantio/colheita', label: 'Colheita' },
  { href: '/plantio/custos', label: 'Custos e Resultado' },
  { href: '/plantio/maquinario', label: 'Maquinário' },
  { href: '/plantio', label: 'Painel', exact: true },
  { href: '/plantio/talhoes', label: 'Talhões' },
  { href: '/estoque', label: 'Insumos / Estoque' },
]

export function PlantioSubnav() {
  const pathname = usePathname()
  return (
    <nav aria-label="Plantio" className="mb-4 flex flex-wrap gap-1 border-b border-slate-200">
      {links.map((link) => {
        const active = link.exact
          ? pathname === link.href
          : pathname === link.href || pathname.startsWith(`${link.href}/`)
        return (
          <Link
            key={link.href}
            href={link.href}
            className={cn(
              'relative inline-flex items-center px-3 py-2.5 text-sm font-semibold transition-colors',
              active ? 'text-emerald-700' : 'text-slate-500 hover:text-slate-800',
            )}
          >
            {link.label}
            {active ? (
              <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-emerald-600" />
            ) : null}
          </Link>
        )
      })}
    </nav>
  )
}
