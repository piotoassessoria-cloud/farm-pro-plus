'use client'

import { Suspense, useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  BarChart3,
  Calculator,
  FileText,
  FolderOpen,
  LayoutGrid,
  ShoppingCart,
  Sprout,
  Truck,
  Users,
  Warehouse,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import { buscarSessao } from '@/lib/auth-client'

type NavItem = {
  label: string
  href: string
  icon: LucideIcon
  isActive: (pathname: string) => boolean
  soAdmin?: boolean
}

const navItems: NavItem[] = [
  {
    label: 'Portfólio',
    href: '/admin/portfolio',
    icon: LayoutGrid,
    soAdmin: true,
    isActive: (pathname) => pathname.startsWith('/admin/portfolio'),
  },
  {
    label: 'Notas Fiscais',
    href: '/',
    icon: FileText,
    isActive: (pathname) =>
      pathname === '/' || pathname.startsWith('/emitir') || pathname.startsWith('/historico'),
  },
  {
    label: 'Plantio & custos',
    href: '/plantio/operacoes',
    icon: Sprout,
    isActive: (pathname) =>
      pathname.startsWith('/plantio') ||
      pathname.startsWith('/centro-custos') ||
      pathname.startsWith('/cadastros/centros-custo'),
  },
  {
    label: 'Estoque',
    href: '/estoque',
    icon: Warehouse,
    isActive: (pathname) => pathname.startsWith('/estoque'),
  },
  {
    label: 'Financeiro',
    href: '/financeiro',
    icon: Wallet,
    isActive: (pathname) => pathname.startsWith('/financeiro'),
  },
  {
    label: 'RH',
    href: '/rh',
    icon: Users,
    isActive: (pathname) => pathname.startsWith('/rh'),
  },
  {
    label: 'Documentos',
    href: '/documentos',
    icon: FolderOpen,
    isActive: (pathname) => pathname.startsWith('/documentos'),
  },
  {
    label: 'Compras',
    href: '/compras',
    icon: ShoppingCart,
    isActive: (pathname) => pathname.startsWith('/compras'),
  },
  {
    label: 'Transportes',
    href: '/transportes/veiculos',
    icon: Truck,
    isActive: (pathname) => pathname.startsWith('/transportes'),
  },
  {
    label: 'Simulação IR',
    href: '/simulacao',
    icon: Calculator,
    isActive: (pathname) => pathname.startsWith('/simulacao'),
  },
  {
    label: 'Relatórios',
    href: '/relatorios',
    icon: BarChart3,
    isActive: (pathname) => pathname.startsWith('/relatorios'),
  },
]

export function AppSidebar() {
  return (
    <Suspense fallback={<SidebarShell />}>
      <AppSidebarNav />
    </Suspense>
  )
}

function AppSidebarNav() {
  const pathname = usePathname()
  const [ehAdmin, setEhAdmin] = useState(false)

  useEffect(() => {
    let ativo = true
    void buscarSessao().then((u) => {
      if (ativo) setEhAdmin(u?.funcao === 'ADMIN')
    })
    return () => {
      ativo = false
    }
  }, [])

  const itens = navItems.filter((item) => !item.soAdmin || ehAdmin)

  return (
    <aside
      className="sticky top-0 z-30 flex w-full shrink-0 flex-row overflow-x-hidden bg-sidebar text-sidebar-foreground sm:h-dvh sm:w-24 sm:flex-col sm:overflow-x-visible"
      style={{ paddingTop: 'env(safe-area-inset-top)' }}
    >
      <Link
        href="/"
        className="flex h-14 w-14 shrink-0 items-center justify-center bg-primary sm:h-16 sm:w-auto"
        aria-label="AgroNota"
      >
        <Sprout className="size-7 sm:size-8" aria-hidden="true" />
      </Link>
      <nav
        aria-label="Menu principal"
        className="flex min-w-0 flex-1 flex-row items-stretch overflow-x-auto overscroll-x-contain [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mt-2 sm:flex-col sm:overflow-x-hidden sm:overflow-y-auto sm:pb-4"
      >
        {itens.map(({ label, href, icon: Icon, isActive }) => {
          const active = isActive(pathname)
          return (
            <Link
              key={label}
              href={href}
              aria-current={active ? 'page' : undefined}
              className={`relative flex shrink-0 flex-col items-center justify-center gap-0.5 px-3 py-2 text-center text-[10px] leading-tight font-bold whitespace-nowrap transition-colors sm:gap-1 sm:px-2 sm:py-3 sm:text-[11px] ${
                active
                  ? 'bg-sidebar-active text-sidebar-foreground after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:rounded-full after:bg-primary sm:after:hidden sm:before:absolute sm:before:inset-y-0 sm:before:left-0 sm:before:w-1 sm:before:bg-primary'
                  : 'text-sidebar-foreground/70 hover:bg-white/5 hover:text-sidebar-foreground'
              }`}
            >
              <Icon className="size-5 sm:size-6" aria-hidden="true" />
              {label}
            </Link>
          )
        })}
      </nav>
    </aside>
  )
}

function SidebarShell() {
  return (
    <aside
      className="sticky top-0 z-30 h-14 w-full shrink-0 bg-sidebar sm:h-dvh sm:w-24"
      style={{ paddingTop: 'env(safe-area-inset-top)' }}
    />
  )
}
