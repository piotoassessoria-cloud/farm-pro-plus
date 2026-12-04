'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, ShieldAlert, ShieldCheck } from 'lucide-react'
import { fetchJson } from '@/lib/api-cliente'
import { EVENTO_CONTA_ATIVA, EVENTO_NOTAS_ATUALIZADAS } from '@/lib/farmpro-brand'

type StatusResp = {
  ok?: boolean
  pior?: 'ok' | 'a-vencer' | 'vencido' | 'ausente'
  mensagem?: string | null
  erro?: string
  produtores?: Array<{
    id: string
    nome: string
    status: string
    validadeFim: string | null
    diasRestantes: number | null
  }>
}

type StatusState = {
  status: StatusResp | null
  erroVerificacao: string | null
}

function useStatusCertificados() {
  const [state, setState] = useState<StatusState>({ status: null, erroVerificacao: null })

  const carregar = useCallback(async () => {
    const res = await fetchJson<StatusResp>(
      '/api/certificados/status',
      { cache: 'no-store' },
      'Falha ao verificar certificado A1.',
    )

    if (!res.ok) {
      // Sessão expirada/não autenticada: limpa sem alerta intrusivo.
      if (res.status === 401) {
        setState({ status: null, erroVerificacao: null })
        return
      }
      // Outros HTTP / rede: não congela validade antiga; mostra aviso discreto.
      setState({
        status: null,
        erroVerificacao: res.erro || 'Falha ao verificar A1.',
      })
      return
    }

    setState({ status: res.data, erroVerificacao: null })
  }, [])

  useEffect(() => {
    void carregar()
    const intervalo = window.setInterval(() => {
      void carregar()
    }, 60_000)

    function onConta() {
      void carregar()
    }
    window.addEventListener(EVENTO_CONTA_ATIVA, onConta)
    window.addEventListener(EVENTO_NOTAS_ATUALIZADAS, onConta)
    return () => {
      window.clearInterval(intervalo)
      window.removeEventListener(EVENTO_CONTA_ATIVA, onConta)
      window.removeEventListener(EVENTO_NOTAS_ATUALIZADAS, onConta)
    }
  }, [carregar])

  return state
}

export function CertificadoAlerta() {
  const { status, erroVerificacao } = useStatusCertificados()

  if (erroVerificacao) {
    return (
      <Link
        href="/configuracoes/certificados"
        className="mr-auto hidden items-center gap-2 px-5 text-sm font-bold text-[#8b928f] hover:underline lg:flex"
        title={erroVerificacao}
      >
        <ShieldAlert className="size-4 shrink-0 text-[#b45309]" aria-hidden />
        Falha ao verificar A1
      </Link>
    )
  }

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
        title={status.mensagem || 'Há certificados A1 a vencer'}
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
      title={status.mensagem || 'Há certificados A1 vencidos ou ausentes'}
    >
      <AlertTriangle className="size-4 fill-[#d93025] text-white" aria-hidden />
      {status.mensagem || 'Há certificados A1 vencidos ou ausentes'}
    </Link>
  )
}

/** Faixa amarela no topo quando algum A1 da conta ativa vence em ≤ 30 dias. */
export function CertificadoBannerTopo() {
  const { status, erroVerificacao } = useStatusCertificados()
  if (erroVerificacao || status?.pior !== 'a-vencer') return null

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
      const res = await fetchJson<StatusResp>(
        '/api/certificados/status',
        { cache: 'no-store' },
        'Falha ao verificar certificado A1.',
      )
      if (!ativo) return
      if (!res.ok) {
        // 401 e demais falhas: não bloqueia a tela com status antigo/incorreto.
        setStatus(null)
        return
      }
      setStatus(res.data)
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
