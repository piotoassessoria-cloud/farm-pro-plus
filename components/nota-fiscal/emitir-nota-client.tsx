'use client'

import { CertificadoBannerBloqueante } from '@/components/certificado-alerta'
import { EmissaoDialogs } from './emissao-dialogs'
import { EmissaoMobileWizard } from './mobile/emissao-mobile-wizard'
import { NotaFiscalForm } from './nota-fiscal-form'
import { useEmissaoNota } from './use-emissao-nota'

export function EmitirNotaClient() {
  const api = useEmissaoNota()
  const usarWizardMobile = !api.modoEspecialMobile

  return (
    <>
      <div className="px-4 pt-4 sm:px-0 sm:pt-0">
        <CertificadoBannerBloqueante contexto="emissão de NF-e" />
      </div>
      {usarWizardMobile ? <EmissaoMobileWizard api={api} /> : null}
      <div className={usarWizardMobile ? 'hidden sm:block' : undefined}>
        <NotaFiscalForm api={api} />
      </div>
      <EmissaoDialogs api={api} />
    </>
  )
}
