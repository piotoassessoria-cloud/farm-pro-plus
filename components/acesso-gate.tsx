'use client'

import { Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import { AppSidebar } from '@/components/app-sidebar'
import { AppTopbar } from '@/components/app-topbar'
import { CertificadoBannerTopo } from '@/components/certificado-alerta'
import { OperandoComoBarra } from '@/components/operando-como-barra'
import { buscarSessao, logoutApi, type UsuarioPublico } from '@/lib/auth-client'
import { hidratarDadosLocais, resetarDadosLocais } from '@/lib/dados-locais'
import { definirSessaoLocal, hidratarArmazenamento } from '@/lib/sessao'

export function AcessoGate({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const pathnameRef = useRef(pathname)
  pathnameRef.current = pathname

  const [pronto, setPronto] = useState(false)
  const [sessao, setSessao] = useState<UsuarioPublico | null>(null)
  const ehLogin = pathname === '/login'

  useEffect(() => {
    if (ehLogin) {
      setPronto(true)
      setSessao(null)
      return
    }

    let ativo = true
    ;(async () => {
      const atual = await buscarSessao()
      if (!ativo) return

      if (!atual) {
        // Cookie JWT pode existir no proxy sem usuário no Prisma → loop login↔home.
        await logoutApi()
        definirSessaoLocal(null)
        const next = encodeURIComponent(pathnameRef.current || '/')
        window.location.replace(`/login?next=${next}`)
        return
      }

      definirSessaoLocal(atual)
      setSessao(atual)
      resetarDadosLocais()

      // Hidratar ANTES de liberar a UI — senão Notas/Cadastros montam com cache vazio
      // (conta isolada não usa LS legado) e ficam [] sem ouvir o fim do /api/notas.
      try {
        await hidratarArmazenamento()
        await hidratarDadosLocais()
      } catch {
        // SQLite/API indisponível: telas ainda leem o que houver no cache local.
      }
      if (!ativo) return
      window.dispatchEvent(new Event('agronota:notas-atualizadas'))
      setPronto(true)
    })()

    return () => {
      ativo = false
    }
  }, [ehLogin])

  if (ehLogin) {
    return <>{children}</>
  }

  const imersivoMobile = pathname.startsWith('/emitir')

  if (!pronto || !sessao) {
    return (
      <div className="relative flex min-h-dvh flex-col sm:flex-row">
        <aside
          className={`sticky top-0 h-14 w-full shrink-0 bg-sidebar sm:h-dvh sm:w-24 ${imersivoMobile ? 'hidden sm:block' : ''}`}
          aria-hidden
        />
        <div className="relative flex min-w-0 flex-1 flex-col">
          <header
            className={`sticky top-0 h-14 border-b border-[#e3e6e4] bg-white sm:h-16 ${imersivoMobile ? 'hidden sm:block' : ''}`}
            aria-hidden
          />
          <div className="min-w-0 flex-1">{children}</div>
        </div>
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-background text-sm text-muted-foreground">
          Verificando acesso…
        </div>
      </div>
    )
  }

  return (
    <div className="relative flex min-h-dvh flex-col sm:flex-row">
      <div className={imersivoMobile ? 'hidden sm:block' : undefined}>
        <Suspense fallback={<aside className="sticky top-0 h-14 w-full shrink-0 bg-sidebar sm:h-dvh sm:w-24" />}>
          <AppSidebar />
        </Suspense>
      </div>
      <div key={sessao.id} className="relative flex min-w-0 flex-1 flex-col">
        <div className={imersivoMobile ? 'hidden sm:block' : undefined}>
          <Suspense fallback={<header className="sticky top-0 h-14 border-b border-[#e3e6e4] bg-white sm:h-16" />}>
            <AppTopbar />
          </Suspense>
          <CertificadoBannerTopo />
          <OperandoComoBarra />
        </div>
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </div>
  )
}
