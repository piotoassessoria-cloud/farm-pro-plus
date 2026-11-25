import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import { BackupAdminScreen } from '@/components/backup-admin-screen'
import { CertificadosScreen } from '@/components/certificados-screen'
import { ContadorScreen } from '@/components/contador-screen'
import { FunruralScreen } from '@/components/funrural-screen'
import { IntegracoesScreen } from '@/components/integracoes-screen'
import { ModuleScreen } from '@/components/module-screen'
import { NotaFiscalScreen } from '@/components/nota-fiscal-screen'
import { NumeracaoScreen } from '@/components/numeracao-screen'

const pages: Record<string, { title: string; description: string }> = {
  acesso: {
    title: 'Acesso dos produtores',
    description: 'Defina quem pode emitir notas em nome de cada produtor do grupo.',
  },
}

export function generateStaticParams() {
  return [
    { slug: 'acesso' },
    { slug: 'backup' },
    { slug: 'certificados' },
    { slug: 'integracoes' },
    { slug: 'numeracao' },
    { slug: 'funrural' },
    { slug: 'contador' },
    { slug: 'nota-fiscal' },
  ]
}

export default function ConfiguracaoPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  return (
    <Suspense fallback={<main className="p-4 text-sm text-[#5b625f] md:p-6">Carregando.</main>}>
      <Configuracao params={params} />
    </Suspense>
  )
}

async function Configuracao({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  if (slug === 'backup') return <BackupAdminScreen />
  if (slug === 'certificados') return <CertificadosScreen />
  if (slug === 'integracoes') return <IntegracoesScreen />
  if (slug === 'numeracao') return <NumeracaoScreen />
  if (slug === 'funrural') return <FunruralScreen />
  if (slug === 'contador') return <ContadorScreen />
  if (slug === 'nota-fiscal') return <NotaFiscalScreen />
  const page = pages[slug]
  if (!page) notFound()
  return <ModuleScreen title={page.title} description={page.description} />
}
