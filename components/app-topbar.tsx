'use client'

import { Suspense } from 'react'
import { HelpCircle, Megaphone, Menu } from 'lucide-react'
import { BackupDadosButton } from '@/components/backup-dados-button'
import { CertificadoAlerta } from '@/components/certificado-alerta'
import { ContaAtivaSeletor } from '@/components/conta-ativa-seletor'
import { AccountMenu } from '@/components/ui/navigation'
import { ImportKeysButton } from '@/components/import-keys-dialog'

const actions = [
  { label: 'Novidades', icon: Megaphone },
  { label: 'Ajuda', icon: HelpCircle },
]

export function AppTopbar({ onOpenNav }: { onOpenNav?: () => void }) {
  return (
    <header className="sticky top-0 z-20 flex h-16 min-w-0 items-center gap-1 overflow-visible border-b border-[#e3e6e4] bg-white px-1 max-sm:h-14 sm:gap-0 sm:px-0">
      <button
        type="button"
        aria-label="Abrir menu"
        onClick={onOpenNav}
        className="ml-1 inline-flex size-10 shrink-0 items-center justify-center rounded-lg text-[#0F2537] hover:bg-amber-50 lg:hidden"
      >
        <Menu className="size-5" aria-hidden />
      </button>
      <div className="min-w-0 flex-1 overflow-hidden">
        <div className="hidden min-w-0 truncate lg:block">
          <CertificadoAlerta />
        </div>
      </div>
      <div className="flex h-full shrink-0 items-center overflow-visible">
        <div className="hidden items-center xl:contents">
          <ImportKeysButton />
          <BackupDadosButton />
        </div>
        {actions.map(({ label, icon: Icon }) => (
          <button
            key={label}
            type="button"
            className="flex h-full shrink-0 items-center gap-1.5 border-l border-[#e3e6e4] px-2.5 text-sm font-bold text-[#3c4240] transition-colors hover:bg-[#f5f7f6] lg:gap-2 lg:px-3 xl:px-4"
          >
            <Icon className="size-5 shrink-0" aria-hidden="true" />
            <span className="hidden lg:inline">{label}</span>
          </button>
        ))}
        <Suspense fallback={null}>
          <ContaAtivaSeletor />
        </Suspense>
        <Suspense
          fallback={
            <span className="inline-flex h-full min-w-20 items-center border-l border-[#e3e6e4] px-3 text-sm font-bold text-[#3c4240]">
              Conta
            </span>
          }
        >
          <AccountMenu />
        </Suspense>
      </div>
    </header>
  )
}
