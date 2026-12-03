'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'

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
    <nav
      aria-label="Transportes"
      className="mb-4 flex flex-wrap gap-1 border-b border-slate-200"
    >
      {links.map((link) => {
        const active = pathname === link.href || pathname.startsWith(`${link.href}/`)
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
