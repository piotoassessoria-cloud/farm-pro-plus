'use client'

import { RelatoriosPainel } from '@/components/relatorios-painel'
import { PageShell } from '@/components/ui/page-shell'

export default function RelatoriosPage() {
  return (
    <PageShell className="gap-5 space-y-0 sm:space-y-0">
      <h1 className="text-2xl font-black tracking-tight text-[#1d201f] sm:text-3xl sm:text-foreground">Relatórios</h1>
      <div className="mt-5">
        <RelatoriosPainel />
      </div>
    </PageShell>
  )
}
