'use client'

import { SimulacaoPainel } from '@/components/simulacao-painel'
import { PageHeader } from '@/components/padrao'
import { PageShell } from '@/components/ui/page-shell'

export default function SimulacaoPage() {
  return (
    <PageShell className="gap-5 space-y-0 sm:space-y-0">
      <PageHeader
        title="Simulação de IR"
        description="LCDPR e apuração da atividade rural da conta ativa (frete próprio isolado)."
      />
      <div className="mt-2">
        <SimulacaoPainel />
      </div>
    </PageShell>
  )
}
