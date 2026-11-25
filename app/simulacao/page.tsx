'use client'

import { SimulacaoPainel } from '@/components/simulacao-painel'
import { PageShell } from '@/components/ui/page-shell'

export default function SimulacaoPage() {
  return (
    <PageShell className="gap-5 space-y-0 sm:space-y-0">
      <h1 className="text-2xl font-black tracking-tight text-[#1d201f] sm:text-3xl sm:text-foreground">Simulação de IR</h1>
      <div className="mt-5">
        <SimulacaoPainel />
      </div>
    </PageShell>
  )
}
