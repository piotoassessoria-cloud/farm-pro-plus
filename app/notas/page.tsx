import { Suspense } from 'react'
import { AvisoProducao } from '@/components/aviso-producao'
import { CertificadoBannerBloqueante } from '@/components/certificado-alerta'
import { ExportContadorBotao } from '@/components/export-contador-dialog'
import { PortfolioAtalhoAdmin } from '@/components/portfolio-atalho-admin'
import { EmitirNotaAtalho } from '@/components/emitir-nota-atalho'
import { InvoicesPanel } from '@/components/invoices-panel'
import { PageHeader } from '@/components/padrao'
import { PageShell } from '@/components/ui/page-shell'

export const instant = false

/** Rota canônica de Notas Fiscais (deep-link CT-e: ?aba=cte&cteId=). */
export default function NotasPage() {
  return (
    <PageShell className="gap-5 space-y-0 sm:space-y-0">
      <CertificadoBannerBloqueante contexto="emissão e consulta SEFAZ" />
      <PageHeader
        title="Notas fiscais"
        description="Visão da fazenda ativa — emissão, consulta SEFAZ e pacote do contador."
        actions={
          <>
            <PortfolioAtalhoAdmin />
            <ExportContadorBotao label="Pacote contador" />
          </>
        }
        primaryAction={<EmitirNotaAtalho />}
      />
      <div className="mt-1">
        <AvisoProducao />
      </div>
      <Suspense
        fallback={
          <div className="mt-5 rounded-2xl bg-card p-8 text-sm text-muted-foreground">
            Carregando notas…
          </div>
        }
      >
        <div className="mt-5 min-w-0">
          <InvoicesPanel />
        </div>
      </Suspense>
    </PageShell>
  )
}
