import { Suspense, type ReactNode } from 'react'

export default function LoginLayout({ children }: { children: ReactNode }) {
  return <Suspense fallback={<main className="flex min-h-dvh items-center justify-center text-sm text-muted-foreground">Carregando…</main>}>{children}</Suspense>
}
