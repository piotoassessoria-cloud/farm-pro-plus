import { Suspense } from 'react'
import { AvisoProducao } from '@/components/aviso-producao'
import { CertificadoBannerBloqueante } from '@/components/certificado-alerta'
import { ExportContadorBotao } from '@/components/export-contador-dialog'
import { PortfolioAtalhoAdmin } from '@/components/portfolio-atalho-admin'
import { EmitirNotaAtalho } from '@/components/emitir-nota-atalho'
import { InvoicesPanel } from '@/components/invoices-panel'
import { PageShell } from '@/components/ui/page-shell'

export const instant = false

export default function Page() {
  return (
    <PageShell className="gap-5 space-y-0 sm:space-y-0">
      <CertificadoBannerBloqueante contexto="emissão e consulta SEFAZ" />
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-4">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-[#1d201f] sm:text-3xl sm:text-foreground">Notas fiscais</h1>
          <p className="mt-1 text-sm text-muted-foreground">Visão da fazenda ativa</p>
          <div className="mt-3"><AvisoProducao /></div>
        </div>
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
          <PortfolioAtalhoAdmin />
          <ExportContadorBotao label="Pacote contador" />
          <EmitirNotaAtalho />
        </div>
      </div>
      <Suspense fallback={<div className="mt-5 rounded-2xl bg-card p-8 text-sm text-muted-foreground">Carregando notas…</div>}>
        <div className="mt-5">
          <InvoicesPanel />
        </div>
      </Suspense>
    </PageShell>
  )
}
