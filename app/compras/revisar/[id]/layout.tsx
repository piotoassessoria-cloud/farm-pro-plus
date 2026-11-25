import { Suspense, type ReactNode } from 'react'

export default function RevisarNotaLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="flex items-center gap-2 p-6 text-sm text-muted-foreground">
          Carregando revisão da NF-e…
        </div>
      }
    >
      {children}
    </Suspense>
  )
}
