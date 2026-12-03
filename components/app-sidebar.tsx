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
  X,
  type LucideIcon,
} from 'lucide-react'
import { FarmProLogo } from '@/components/padrao/FarmProLogo'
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
    href: '/notas',
    icon: FileText,
    isActive: (pathname) =>
      pathname === '/' ||
      pathname.startsWith('/notas') ||
      pathname.startsWith('/emitir') ||
      pathname.startsWith('/historico'),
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

export function AppSidebar({
  open = false,
  onClose,
}: {
  open?: boolean
  onClose?: () => void
}) {
  return (
    <Suspense fallback={<SidebarShell />}>
      <AppSidebarNav open={open} onClose={onClose} />
    </Suspense>
  )
}

function NavLinks({
  itens,
  pathname,
  onNavigate,
  dense,
}: {
  itens: NavItem[]
  pathname: string
  onNavigate?: () => void
  dense?: boolean
}) {
  return (
    <nav
      aria-label="Menu principal"
      className={
        dense
          ? 'flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto overscroll-contain px-2 pb-6'
          : 'mt-2 flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain pb-12'
      }
    >
      {itens.map(({ label, href, icon: Icon, isActive }) => {
        const active = isActive(pathname)
        return (
          <Link
            key={label}
            href={href}
            aria-current={active ? 'page' : undefined}
            onClick={onNavigate}
            className={`relative flex items-center gap-3 px-4 py-2.5 text-left text-[13px] font-bold transition-colors ${
              active
                ? 'bg-[#D97706] text-white'
                : 'text-white/70 hover:bg-[#16334B] hover:text-white'
            }`}
          >
            <Icon className="size-5 shrink-0" aria-hidden="true" />
            <span className="min-w-0 truncate">{label}</span>
          </Link>
        )
      })}
    </nav>
  )
}

function AppSidebarNav({ open, onClose }: { open?: boolean; onClose?: () => void }) {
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

  useEffect(() => {
    if (!open) return
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  const itens = navItems.filter((item) => !item.soAdmin || ehAdmin)

  return (
    <>
      {/* Desktop ≥ lg: sidebar permanente */}
      <aside
        className="sticky top-0 z-30 hidden h-dvh w-56 shrink-0 flex-col overflow-x-hidden border-r border-[#1E3A5F] bg-[#0F2537] text-white lg:flex"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <Link
          href="/notas"
          className="flex min-h-16 shrink-0 items-center justify-start px-3 py-3"
          aria-label="Farm Pro +"
        >
          <FarmProLogo showText scale="lg" theme="dark" />
        </Link>
        <NavLinks itens={itens} pathname={pathname} />
      </aside>

      {/* < lg: drawer lateral */}
      {open ? (
        <div className="fixed inset-0 z-[45] lg:hidden">
          <button
            type="button"
            aria-label="Fechar menu"
            className="absolute inset-0 bg-black/45"
            onClick={onClose}
          />
          <aside
            className="absolute inset-y-0 left-0 flex w-[min(18rem,calc(100vw-2.5rem))] flex-col bg-[#0F2537] text-white shadow-2xl"
            style={{ paddingTop: 'env(safe-area-inset-top)' }}
            role="dialog"
            aria-modal="true"
            aria-label="Menu principal"
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#1E3A5F] px-3 py-3">
              <Link
                href="/notas"
                aria-label="Farm Pro +"
                onClick={onClose}
                className="min-w-0 shrink overflow-hidden"
              >
                <FarmProLogo showText scale="sm" theme="dark" className="shrink-0" />
              </Link>
              <button
                type="button"
                aria-label="Fechar menu"
                onClick={onClose}
                className="shrink-0 rounded-md p-2 text-white/80 hover:bg-[#16334B] hover:text-white"
              >
                <X className="size-5" />
              </button>
            </div>
            <NavLinks itens={itens} pathname={pathname} onNavigate={onClose} dense />
          </aside>
        </div>
      ) : null}
    </>
  )
}

function SidebarShell() {
  return (
    <aside
      className="sticky top-0 z-30 hidden h-dvh w-56 shrink-0 border-r border-[#1E3A5F] bg-[#0F2537] lg:block"
      style={{ paddingTop: 'env(safe-area-inset-top)' }}
    />
  )
}
