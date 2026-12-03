'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { Suspense } from 'react'
import { usePathname } from 'next/navigation'
import { AppSidebar } from '@/components/app-sidebar'
import { AppTopbar } from '@/components/app-topbar'
import { CertificadoBannerTopo } from '@/components/certificado-alerta'
import { OperandoComoBarra } from '@/components/operando-como-barra'

export function AppShell({
  children,
  hideChromeMobile,
}: {
  children: ReactNode
  /** Oculta sidebar/topbar no mobile (ex.: /emitir). */
  hideChromeMobile?: boolean
}) {
  const pathname = usePathname()
  const [navAberta, setNavAberta] = useState(false)
  const chromeClass = hideChromeMobile ? 'hidden sm:block' : undefined

  // Fecha o drawer ao navegar (telas < lg)
  useEffect(() => {
    setNavAberta(false)
  }, [pathname])

  return (
    <div className="relative flex min-h-dvh flex-col overflow-x-hidden lg:flex-row">
      <div className={chromeClass}>
        <Suspense
          fallback={
            <aside className="sticky top-0 hidden h-dvh w-56 shrink-0 border-r border-[#1E3A5F] bg-[#0F2537] lg:block" />
          }
        >
          <AppSidebar open={navAberta} onClose={() => setNavAberta(false)} />
        </Suspense>
      </div>
      <div className="relative flex min-w-0 flex-1 flex-col overflow-x-hidden">
        <div className={chromeClass}>
          <Suspense
            fallback={
              <header className="sticky top-0 h-14 border-b border-[#e3e6e4] bg-white sm:h-16" />
            }
          >
            <AppTopbar onOpenNav={() => setNavAberta(true)} />
          </Suspense>
          <CertificadoBannerTopo />
          <OperandoComoBarra />
        </div>
        <div className="min-w-0 flex-1 overflow-x-hidden">{children}</div>
      </div>
    </div>
  )
}

export function AppShellSkeleton({ hideChromeMobile }: { hideChromeMobile?: boolean }) {
  const chromeClass = hideChromeMobile ? 'hidden sm:block' : undefined
  return (
    <div className="relative flex min-h-dvh flex-col overflow-x-hidden lg:flex-row">
      <aside
        className={`sticky top-0 hidden h-dvh w-56 shrink-0 border-r border-[#1E3A5F] bg-[#0F2537] lg:block ${chromeClass || ''}`}
        aria-hidden
      />
      <div className="relative flex min-w-0 flex-1 flex-col overflow-x-hidden">
        <header
          className={`sticky top-0 h-14 border-b border-[#e3e6e4] bg-white sm:h-16 ${chromeClass || ''}`}
          aria-hidden
        />
        <div className="min-w-0 flex-1" />
      </div>
    </div>
  )
}
