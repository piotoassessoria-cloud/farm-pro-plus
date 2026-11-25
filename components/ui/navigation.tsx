'use client'

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { confirmarESair, rotuloFuncao } from '@/lib/auth-client'
import { definirSessaoLocal, lerSessao, reiniciarArmazenamento } from '@/lib/sessao'
import {
  ArrowRightLeft,
  BadgeCheck,
  Calculator,
  ChevronDown,
  ClipboardList,
  CreditCard,
  FileText,
  FileStack,
  FolderOpen,
  Fuel,
  Gift,
  HardDrive,
  Hash,
  KeyRound,
  LayoutDashboard,
  LayoutGrid,
  LandPlot,
  LogOut,
  Package,
  Percent,
  Plug,
  Route,
  Settings,
  ShoppingCart,
  Sprout,
  Wheat,
  Truck,
  UserRound,
  Users,
  Wallet,
  Warehouse,
  Wrench,
  X,
  type LucideIcon,
} from 'lucide-react'

type MenuItem = {
  href: string
  label: string
  icon: LucideIcon
  emBreve?: boolean
  /** Visível apenas para perfil ADMIN */
  soAdmin?: boolean
}

const columns: { title: string; items: MenuItem[] }[] = [
  {
    title: 'Cadastros',
    items: [
      { href: '/cadastros/produtores', label: 'Produtores do grupo', icon: UserRound },
      { href: '/cadastros/propriedades', label: 'Propriedades', icon: LandPlot },
      { href: '/cadastros/clientes', label: 'Clientes e fornecedores', icon: Users },
      { href: '/cadastros/produtos', label: 'Produtos', icon: Package },
      { href: '/cadastros/naturezas', label: 'Natureza de operações', icon: ArrowRightLeft },
    ],
  },
  {
    title: 'Gestão Agrícola',
    items: [
      { href: '/plantio/operacoes', label: 'Operações de campo', icon: ClipboardList },
      { href: '/plantio/colheita', label: 'Colheita', icon: Wheat },
      { href: '/plantio/custos', label: 'Custos e resultado', icon: Wallet },
      { href: '/plantio/maquinario', label: 'Maquinário', icon: Truck },
      { href: '/plantio', label: 'Painel de safras', icon: Sprout },
      { href: '/plantio/talhoes', label: 'Talhões', icon: LandPlot },
      { href: '/estoque', label: 'Estoque e almoxarifado', icon: Warehouse },
    ],
  },
  {
    title: 'Financeiro & RH',
    items: [
      { href: '/financeiro', label: 'Financeiro', icon: Wallet },
      { href: '/rh', label: 'RH e mão de obra', icon: Users },
      { href: '/documentos', label: 'Documentos & Anexos', icon: FolderOpen },
    ],
  },
  {
    title: 'Compras',
    items: [
      { href: '/compras', label: 'NF-e recebidas e avulsos', icon: ShoppingCart },
      { href: '/compras/avulso', label: 'Lançamento avulso', icon: ShoppingCart },
    ],
  },
  {
    title: 'Transportes & Logística',
    items: [
      { href: '/transportes/dashboard', label: 'Painel Transportes', icon: LayoutDashboard },
      { href: '/transportes/fretes', label: 'Fretes', icon: Route },
      { href: '/transportes/custos', label: 'Custos', icon: Fuel },
      { href: '/transportes/manutencao', label: 'Manutenção', icon: Wrench },
      { href: '/transportes/documentos', label: 'Documentos da Frota', icon: FileStack },
      { href: '/transportes/veiculos', label: 'Veículos e Máquinas', icon: Truck },
    ],
  },
  {
    title: 'Configurações',
    items: [
      { href: '/admin/portfolio', label: 'Portfólio multi-fazenda', icon: LayoutGrid, soAdmin: true },
      { href: '/configuracoes/usuarios', label: 'Usuários e Permissões', icon: KeyRound, soAdmin: true },
      { href: '/configuracoes/backup', label: 'Backup e Segurança', icon: HardDrive, soAdmin: true },
      { href: '/configuracoes/certificados', label: 'Certificados digitais', icon: BadgeCheck },
      { href: '/configuracoes/nota-fiscal', label: 'Nota fiscal', icon: FileText },
      { href: '/configuracoes/numeracao', label: 'Numeração das notas', icon: Hash },
      { href: '/configuracoes/funrural', label: 'Funrural', icon: Percent },
      { href: '/configuracoes/integracoes', label: 'Integrações', icon: Plug },
      { href: '/configuracoes/contador', label: 'Dados do contador', icon: Calculator },
    ],
  },
  {
    title: 'Conta',
    items: [
      { href: '/conta/minha-conta', label: 'Minha Conta', icon: UserRound },
      { href: '/conta/plano', label: 'Gestão de planos', icon: CreditCard, emBreve: true },
      { href: '/conta/indique', label: 'Indique e ganhe', icon: Gift },
    ],
  },
]

type MenuPos = { top: number; right: number; maxHeight: number }

function MenuLinks({
  pathname,
  ehAdmin,
  dense,
}: {
  pathname: string
  ehAdmin: boolean
  dense?: boolean
}) {
  return (
    <div className={dense ? 'flex flex-col gap-5' : 'grid gap-6 sm:grid-cols-2 lg:grid-cols-3'}>
      {columns.map((column) => {
        const itens = column.items.filter((item) => !item.soAdmin || ehAdmin)
        if (itens.length === 0) return null
        return (
          <div key={column.title}>
            <p className="mb-2 text-sm font-bold text-[#1d201f]">{column.title}</p>
            <ul className="flex flex-col">
              {itens.map((item) => {
                const Icon = item.icon
                const active = pathname === item.href || pathname.startsWith(`${item.href}/`)
                const classe = `flex w-full items-center gap-2 rounded-md px-2 py-2.5 text-left text-sm text-[#3c4240] transition-colors hover:bg-[#f5f7f6] ${
                  active ? 'bg-[#f0f8f2] font-semibold text-[#1a8f40]' : ''
                } ${item.emBreve ? 'opacity-70' : ''}`
                if (item.emBreve) {
                  return (
                    <li key={item.href}>
                      <span role="menuitem" aria-disabled="true" title="Em breve" className={`${classe} cursor-not-allowed`}>
                        <Icon className="size-4 shrink-0 text-[#5b625f]" aria-hidden="true" />
                        <span className="flex-1">{item.label}</span>
                        <span className="rounded bg-[#eef0ef] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#6b726e]">
                          Em breve
                        </span>
                      </span>
                    </li>
                  )
                }
                return (
                  <li key={item.href}>
                    <Link href={item.href} role="menuitem" aria-current={active ? 'page' : undefined} className={classe}>
                      <Icon className="size-4 shrink-0 text-[#5b625f]" aria-hidden="true" />
                      {item.label}
                    </Link>
                  </li>
                )
              })}
            </ul>
          </div>
        )
      })}
    </div>
  )
}

function BotaoSair() {
  return (
    <button
      type="button"
      role="menuitem"
      className="flex w-full items-center justify-center gap-2 rounded-full border border-[#e3e6e4] bg-white px-4 py-3 text-sm font-bold text-[#b42318] transition-colors hover:bg-[#fef3f2] sm:rounded-lg sm:py-2.5"
      onClick={() => {
        void (async () => {
          if (!(await confirmarESair())) return
          definirSessaoLocal(null)
          reiniciarArmazenamento()
          window.location.assign('/login')
        })()
      }}
    >
      <LogOut className="size-4" aria-hidden="true" />
      Sair do sistema
    </button>
  )
}

export function AccountMenu() {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const [nome, setNome] = useState('Conta')
  const [perfil, setPerfil] = useState('')
  const [ehAdmin, setEhAdmin] = useState(false)
  const [pos, setPos] = useState<MenuPos | null>(null)
  const [mounted, setMounted] = useState(false)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const menuDesktopRef = useRef<HTMLDivElement>(null)
  const menuMobileRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setMounted(true)
    const sessao = lerSessao()
    if (sessao) {
      setNome(sessao.nome)
      setPerfil(rotuloFuncao(sessao.funcao))
      setEhAdmin(sessao.funcao === 'ADMIN')
    }
  }, [])

  useEffect(() => {
    setOpen(false)
  }, [pathname])

  function atualizarPosicao() {
    const btn = buttonRef.current
    if (!btn) return
    const rect = btn.getBoundingClientRect()
    const gap = 8
    const top = rect.bottom + gap
    const right = Math.max(12, window.innerWidth - rect.right)
    const maxHeight = Math.max(240, window.innerHeight - top - 16)
    setPos({ top, right, maxHeight })
  }

  useLayoutEffect(() => {
    if (!open) return
    atualizarPosicao()
  }, [open])

  useEffect(() => {
    if (!open) return

    function onPointerDown(event: MouseEvent) {
      const alvo = event.target as Node
      if (
        buttonRef.current?.contains(alvo) ||
        menuDesktopRef.current?.contains(alvo) ||
        menuMobileRef.current?.contains(alvo)
      ) {
        return
      }
      setOpen(false)
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }

    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    window.addEventListener('resize', atualizarPosicao)
    window.addEventListener('scroll', atualizarPosicao, true)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('resize', atualizarPosicao)
      window.removeEventListener('scroll', atualizarPosicao, true)
    }
  }, [open])

  const cabecalho = (
    <div className="shrink-0 border-b border-[#e3e6e4] px-5 py-4">
      <p className="text-sm font-black tracking-wide text-[#1d201f]">{nome.toUpperCase()}</p>
      {perfil ? <p className="mt-0.5 text-xs font-semibold text-[#5b625f]">{perfil}</p> : null}
    </div>
  )

  const painel: ReactNode =
    open && mounted
      ? createPortal(
          <>
            {/* App / celular: sheet full-screen estilo app */}
            <div className="fixed inset-0 z-[100] sm:hidden">
              <button type="button" aria-label="Fechar menu" className="absolute inset-0 bg-black/45" onClick={() => setOpen(false)} />
              <div
                ref={menuMobileRef}
                role="menu"
                className="absolute inset-x-0 bottom-0 flex max-h-[92dvh] flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl"
                style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
              >
                <div className="flex shrink-0 flex-col items-center px-4 pt-3">
                  <span className="mb-2 h-1.5 w-10 rounded-full bg-[#d7dbd9]" aria-hidden />
                  <div className="mb-2 flex w-full items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-base font-bold text-[#1d201f]">{nome}</p>
                      {perfil ? <p className="text-xs font-semibold text-[#5b625f]">{perfil}</p> : null}
                    </div>
                    <button
                      type="button"
                      aria-label="Fechar"
                      onClick={() => setOpen(false)}
                      className="rounded-md p-2 text-[#5b625f] hover:bg-[#f5f7f6]"
                    >
                      <X className="size-5" />
                    </button>
                  </div>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-3">
                  <MenuLinks pathname={pathname} ehAdmin={ehAdmin} dense />
                </div>
                <div className="shrink-0 border-t border-[#e3e6e4] bg-[#fafbfa] px-4 pt-3">
                  <BotaoSair />
                </div>
              </div>
            </div>

            {/* Navegador web / desktop: painel flutuante sobre o layout */}
            {pos ? (
              <div
                ref={menuDesktopRef}
                role="menu"
                className="fixed z-[100] hidden w-[min(52rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-xl border border-[#e3e6e4] bg-white shadow-2xl sm:flex"
                style={{ top: pos.top, right: pos.right, maxHeight: pos.maxHeight }}
              >
                {cabecalho}
                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5">
                  <MenuLinks pathname={pathname} ehAdmin={ehAdmin} />
                </div>
                <div className="shrink-0 border-t border-[#e3e6e4] bg-[#fafbfa] px-5 py-3">
                  <BotaoSair />
                </div>
              </div>
            ) : null}
          </>,
          document.body,
        )
      : null

  return (
    <div className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((current) => !current)}
        className="mx-2 flex items-center gap-3 rounded-lg border border-[#e3e6e4] bg-white px-4 py-2.5 text-xs font-black uppercase tracking-wide text-[#2b2f2d] shadow-sm transition-colors hover:bg-[#f5f7f6]"
      >
        <Settings className="size-4" aria-hidden="true" />
        <span className="hidden max-w-[10rem] truncate md:inline" title={perfil ? `${nome} · ${perfil}` : nome}>
          {nome}
          {perfil ? <span className="ml-1 font-semibold normal-case tracking-normal text-[#5b625f]">· {perfil}</span> : null}
        </span>
        <ChevronDown className="size-4" aria-hidden="true" />
      </button>
      {painel}
    </div>
  )
}
