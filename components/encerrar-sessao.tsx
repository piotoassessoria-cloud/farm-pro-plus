'use client'

import { useRouter } from 'next/navigation'
import { GhostButton, PageTitle, Panel, PrimaryButton } from '@/components/cadastro-ui'
import { confirmarESair } from '@/lib/auth-client'
import { definirSessaoLocal, reiniciarArmazenamento } from '@/lib/sessao'

export function EncerrarSessao() {
  const router = useRouter()

  async function sairAgora() {
    const ok = await confirmarESair()
    if (!ok) return
    definirSessaoLocal(null)
    reiniciarArmazenamento()
    window.location.replace('/login')
  }

  return (
    <main className="mx-auto max-w-lg p-6">
      <PageTitle>Sair do sistema</PageTitle>
      <p className="mt-1 text-sm text-muted-foreground">Encerra a sessão neste navegador (cookie HTTP-only).</p>
      <Panel>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Sair não apaga notas nem cadastros. Os lançamentos permanecem no SQLite; basta entrar de novo com o mesmo
          e-mail em qualquer navegador desta máquina.
        </p>
        <div className="mt-5 flex flex-wrap justify-end gap-3">
          <GhostButton onClick={() => router.back()}>Cancelar</GhostButton>
          <PrimaryButton onClick={() => void sairAgora()}>Sair do sistema</PrimaryButton>
        </div>
      </Panel>
    </main>
  )
}
