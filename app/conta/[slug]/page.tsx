import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import { EncerrarSessao } from '@/components/encerrar-sessao'
import { IndiqueScreen, MinhaContaScreen } from '@/components/conta-screens'
import { ModuleScreen } from '@/components/module-screen'

const pages: Record<string, { title: string; description: string }> = {
  plano: {
    title: 'Plano e faturas',
    description: 'Consulte o plano contratado e o histórico de faturas da conta.',
  },
}

export function generateStaticParams() {
  return [
    { slug: 'minha-conta' },
    { slug: 'indique' },
    { slug: 'sair' },
    { slug: 'plano' },
  ]
}

export default function ContaPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  return (
    <Suspense fallback={<main className="p-4 text-sm text-[#5b625f] md:p-6">Carregando.</main>}>
      <Conta params={params} />
    </Suspense>
  )
}

async function Conta({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params

  if (slug === 'minha-conta') return <MinhaContaScreen />
  if (slug === 'indique') return <IndiqueScreen />

  if (slug === 'sair') return <EncerrarSessao />

  const page = pages[slug]
  if (!page) notFound()
  return <ModuleScreen title={page.title} description={page.description} />
}
