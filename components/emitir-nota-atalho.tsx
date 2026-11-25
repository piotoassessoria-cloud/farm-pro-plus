'use client'

import { useRouter } from 'next/navigation'
import { PlusCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { confirmarAcaoNaContaAtiva } from '@/lib/conta-ativa-cliente'

export function EmitirNotaAtalho() {
  const router = useRouter()
  return (
    <Button
      type="button"
      className="w-full rounded-full px-5 text-base sm:w-auto sm:rounded-lg"
      onClick={() => {
        void (async () => {
          if (!(await confirmarAcaoNaContaAtiva('Emitir nova NF-e'))) return
          router.push('/emitir')
        })()
      }}
    >
      <PlusCircle className="size-5" aria-hidden="true" />
      Emitir nota (NFe)
    </Button>
  )
}
