'use client'

import { RelatoriosPainel } from '@/components/relatorios-painel'
import { PageHeader } from '@/components/padrao'
import { PageShell } from '@/components/ui/page-shell'

export default function RelatoriosPage() {
  return (
    <PageShell className="gap-5 space-y-0 sm:space-y-0">
      <PageHeader
        title="Relatórios"
        description="Consolidações por período, fazenda e frota da conta ativa."
      />
      <div className="mt-2">
        <RelatoriosPainel />
      </div>
    </PageShell>
  )
}
