import { Suspense } from 'react'
import { EmitirNotaClient } from '@/components/nota-fiscal/emitir-nota-client'

export default function Page() {
  return (
    <main className="mx-auto w-full max-w-none overflow-x-hidden p-0 sm:px-3 sm:py-4 md:px-4 md:py-6">
      <Suspense>
        <EmitirNotaClient />
      </Suspense>
    </main>
  )
}
