'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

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
    <nav aria-label="Plantio" className="mb-4 flex flex-wrap gap-2">
      {links.map((link) => {
        const active = link.exact ? pathname === link.href : pathname === link.href || pathname.startsWith(`${link.href}/`)
        return (
          <Link
            key={link.href}
            href={link.href}
            className={`rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${
              active ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground hover:bg-muted/80'
            }`}
          >
            {link.label}
          </Link>
        )
      })}
    </nav>
  )
}
