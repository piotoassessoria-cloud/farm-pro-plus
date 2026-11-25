'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, ShieldCheck } from 'lucide-react'

type StatusResp = {
  ok?: boolean
  pior?: 'ok' | 'a-vencer' | 'vencido' | 'ausente'
  mensagem?: string | null
  produtores?: Array<{
    id: string
    nome: string
    status: string
    validadeFim: string | null
    diasRestantes: number | null
  }>
}

function useStatusCertificados() {
  const [status, setStatus] = useState<StatusResp | null>(null)

  const carregar = useCallback(async () => {
    try {
      const res = await fetch('/api/certificados/status', { cache: 'no-store' })
      if (!res.ok) return
      const json = (await res.json()) as StatusResp
      setStatus(json)
    } catch {
      setStatus(null)
    }
  }, [])

  useEffect(() => {
    void carregar()
    function onConta() {
      void carregar()
    }
    window.addEventListener('agronota:conta-ativa', onConta)
    window.addEventListener('agronota:notas-atualizadas', onConta)
    return () => {
      window.removeEventListener('agronota:conta-ativa', onConta)
      window.removeEventListener('agronota:notas-atualizadas', onConta)
    }
  }, [carregar])

  return status
}

export function CertificadoAlerta() {
  const status = useStatusCertificados()

  if (!status?.pior || status.pior === 'ok') {
    const okComData = status?.produtores?.find((p) => p.status === 'ok' && p.validadeFim)
    if (okComData) {
      return (
        <Link
          href="/configuracoes/certificados"
          className="mr-auto hidden items-center gap-2 px-5 text-sm font-bold text-[#1a8f40] hover:underline lg:flex"
          title="Certificados A1 da fazenda ativa"
        >
          <ShieldCheck className="size-4" aria-hidden />
          A1 válido até {okComData.validadeFim}
        </Link>
      )
    }
    return null
  }

  if (status.pior === 'a-vencer') {
    return (
      <Link
        href="/configuracoes/certificados"
        className="mr-auto hidden items-center gap-2 px-5 text-sm font-bold text-[#b45309] hover:underline lg:flex"
      >
        <AlertTriangle className="size-4" aria-hidden />
        {status.mensagem || 'Há certificados A1 a vencer'}
      </Link>
    )
  }

  return (
    <Link
      href="/configuracoes/certificados"
      className="mr-auto hidden items-center gap-2 px-5 text-sm font-bold text-[#d93025] hover:underline lg:flex"
    >
      <AlertTriangle className="size-4 fill-[#d93025] text-white" aria-hidden />
      {status.mensagem || 'Há certificados A1 vencidos ou ausentes'}
    </Link>
  )
}

/** Faixa amarela no topo quando algum A1 da conta ativa vence em ≤ 30 dias. */
export function CertificadoBannerTopo() {
  const status = useStatusCertificados()
  if (status?.pior !== 'a-vencer') return null

  return (
    <div className="border-b border-[#f0c36a] bg-[#fff4d6] px-4 py-2 text-sm font-semibold text-[#8a5a00]">
      <AlertTriangle className="mr-1.5 inline size-4 align-text-bottom" aria-hidden />
      {status.mensagem || 'Há certificados A1 a vencer em breve.'}{' '}
      <Link href="/configuracoes/certificados" className="font-bold underline">
        Renovar A1
      </Link>
    </div>
  )
}

/** Banner bloqueante para emissão / SEFAZ quando A1 está vencido ou ausente. */
export function CertificadoBannerBloqueante({
  contexto = 'operação',
}: {
  contexto?: string
}) {
  const [status, setStatus] = useState<StatusResp | null>(null)

  useEffect(() => {
    let ativo = true
    void (async () => {
      try {
        const res = await fetch('/api/certificados/status', { cache: 'no-store' })
        if (!res.ok || !ativo) return
        const json = (await res.json()) as StatusResp
        if (ativo) setStatus(json)
      } catch {
        if (ativo) setStatus(null)
      }
    })()
    return () => {
      ativo = false
    }
  }, [])

  if (!status?.pior || (status.pior !== 'vencido' && status.pior !== 'ausente')) return null

  const tom =
    status.pior === 'vencido'
      ? 'border-[#e7b2ac] bg-[#fdeceb] text-[#8a1f15]'
      : 'border-[#f0c36a] bg-[#fff4d6] text-[#8a5a00]'

  return (
    <div className={`mb-4 rounded-xl border px-4 py-3 text-sm font-semibold ${tom}`}>
      <p>
        {status.mensagem ||
          `Certificado A1 indisponível para esta ${contexto}. Atualize o arquivo .pfx.`}
      </p>
      <Link href="/configuracoes/certificados" className="mt-1 inline-block font-bold underline">
        Ir para Certificados
      </Link>
    </div>
  )
}
