import { Suspense } from 'react'
import { connection } from 'next/server'
import RevisarNfeClient from './revisar-client'

export default async function RevisarNfePage() {
  await connection()
  return (
    <Suspense
      fallback={
        <div className="flex items-center gap-2 p-6 text-sm text-muted-foreground">
          Carregando revisão da NF-e…
        </div>
      }
    >
      <RevisarNfeClient />
    </Suspense>
  )
}
