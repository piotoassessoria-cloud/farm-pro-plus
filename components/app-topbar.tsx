import { Suspense } from 'react'
import { HelpCircle, Megaphone } from 'lucide-react'
import { BackupDadosButton } from '@/components/backup-dados-button'
import { CertificadoAlerta } from '@/components/certificado-alerta'
import { ContaAtivaSeletor } from '@/components/conta-ativa-seletor'
import { AccountMenu } from '@/components/ui/navigation'
import { ImportKeysButton } from '@/components/import-keys-dialog'

const actions = [
  { label: 'Novidades', icon: Megaphone },
  { label: 'Ajuda', icon: HelpCircle },
]

export function AppTopbar() {
  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-end overflow-visible border-b border-[#e3e6e4] bg-white max-sm:h-14">
      <div className="hidden min-w-0 sm:block">
        <CertificadoAlerta />
      </div>
      <div className="flex h-full shrink-0 items-center overflow-visible">
        <div className="hidden sm:contents">
          <ImportKeysButton />
          <BackupDadosButton />
        </div>
        {actions.map(({ label, icon: Icon }) => (
          <button
            key={label}
            type="button"
            className="flex h-full items-center gap-2 border-l border-[#e3e6e4] px-3 text-sm font-bold text-[#3c4240] transition-colors hover:bg-[#f5f7f6] sm:px-5"
          >
            <Icon className="size-5" aria-hidden="true" />
            <span className="hidden sm:inline">{label}</span>
          </button>
        ))}
        <Suspense fallback={null}>
          <ContaAtivaSeletor />
        </Suspense>
        <Suspense fallback={<span className="inline-flex h-full min-w-28 items-center border-l border-[#e3e6e4] px-3 text-sm font-bold text-[#3c4240] sm:px-5">Conta</span>}>
          <AccountMenu />
        </Suspense>
      </div>
    </header>
  )
}
