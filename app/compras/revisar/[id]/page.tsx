import { Suspense } from 'react'
import RevisarNfeClient from './revisar-client'

function Fallback() {
  return (
    <div className="flex items-center gap-2 p-6 text-sm text-muted-foreground">
      Carregando revisão da NF-e…
    </div>
  )
}

export default function RevisarNfePage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  return (
    <Suspense fallback={<Fallback />}>
      <RevisarNfeLoader params={params} />
    </Suspense>
  )
}

async function RevisarNfeLoader({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <RevisarNfeClient id={id} />
}
