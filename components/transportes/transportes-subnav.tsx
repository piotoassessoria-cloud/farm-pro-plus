'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

const links = [
  { href: '/transportes/dashboard', label: 'Painel' },
  { href: '/transportes/fretes', label: 'Fretes' },
  { href: '/transportes/custos', label: 'Custos' },
  { href: '/transportes/manutencao', label: 'Manutenção' },
  { href: '/transportes/documentos', label: 'Documentos' },
  { href: '/transportes/veiculos', label: 'Veículos' },
]

export function TransportesSubnav() {
  const pathname = usePathname()
  return (
    <nav aria-label="Transportes" className="mb-4 flex flex-wrap gap-2">
      {links.map((link) => {
        const active = pathname === link.href || pathname.startsWith(`${link.href}/`)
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
