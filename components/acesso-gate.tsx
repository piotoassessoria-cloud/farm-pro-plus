'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import { AppShell, AppShellSkeleton } from '@/components/padrao/app-shell'
import { ConsultorFiscalIA } from '@/components/consultor-fiscal/consultor-fiscal-ia'
import { ConsultorFiscalProvider } from '@/components/consultor-fiscal/consultor-fiscal-context'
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
        await logoutApi()
        definirSessaoLocal(null)
        const next = encodeURIComponent(pathnameRef.current || '/')
        window.location.replace(`/login?next=${next}`)
        return
      }

      definirSessaoLocal(atual)
      setSessao(atual)
      resetarDadosLocais()

      try {
        await hidratarArmazenamento()
        await hidratarDadosLocais()
      } catch {
        // SQLite/API indisponível: telas ainda leem o que houver no cache local.
      }
      if (!ativo) return
      window.dispatchEvent(new Event('farmpro:notas-atualizadas'))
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
      <div className="relative">
        <AppShellSkeleton hideChromeMobile={imersivoMobile} />
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-background text-sm text-muted-foreground">
          Verificando acesso…
        </div>
      </div>
    )
  }

  return (
    <ConsultorFiscalProvider>
      <div key={sessao.id}>
        <AppShell hideChromeMobile={imersivoMobile}>{children}</AppShell>
      </div>
      <ConsultorFiscalIA />
    </ConsultorFiscalProvider>
  )
}
