'use client'

import { useCallback, useEffect, useState } from 'react'
import { Download, HardDrive, Loader2, RefreshCw, Shield } from 'lucide-react'
import {
  GhostButton,
  PageTitle,
  Panel,
  PrimaryButton,
  Toast,
} from '@/components/cadastro-ui'
import { mensagemDePayload, mensagemErroCatch, mensagemErroResposta } from '@/lib/api-cliente'

type BackupInfo = {
  nome: string
  criadoEm: string
  tamanhoBytes: number
  tamanhoLegivel: string
}

function formatarDataHora(iso: string): string {
  try {
    return new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Belem' })
  } catch {
    return iso
  }
}

export function BackupAdminScreen() {
  const [backups, setBackups] = useState<BackupInfo[]>([])
  const [ultimo, setUltimo] = useState<BackupInfo | null>(null)
  const [maxBackups, setMaxBackups] = useState(15)
  const [carregando, setCarregando] = useState(true)
  const [gerando, setGerando] = useState(false)
  const [erro, setErro] = useState('')
  const [toast, setToast] = useState({ text: '', tick: 0 })

  const carregar = useCallback(async () => {
    setCarregando(true)
    setErro('')
    try {
      const res = await fetch('/api/admin/backup', { cache: 'no-store' })
      const json = (await res.json()) as {
        ok?: boolean
        erro?: string
        backups?: BackupInfo[]
        ultimo?: BackupInfo | null
        maxBackups?: number
        diario?: { disparou?: boolean; nome?: string }
      }
      if (!res.ok) {
        setErro(
          mensagemDePayload(json) ||
            (await mensagemErroResposta(res, 'Não foi possível listar os backups.')),
        )
        return
      }
      setBackups(json.backups || [])
      setUltimo(json.ultimo || null)
      if (json.maxBackups) setMaxBackups(json.maxBackups)
      if (json.diario?.disparou && json.diario.nome) {
        setToast({ text: `Backup diário automático: ${json.diario.nome}`, tick: Date.now() })
      }
    } catch (erro) {
      setErro(mensagemErroCatch(erro, 'Não foi possível consultar os backups.'))
    } finally {
      setCarregando(false)
    }
  }, [])

  useEffect(() => {
    void carregar()
  }, [carregar])

  async function gerarAgora() {
    setGerando(true)
    setErro('')
    try {
      const res = await fetch('/api/admin/backup', { method: 'POST' })
      const json = (await res.json()) as {
        ok?: boolean
        erro?: string
        mensagem?: string
        backups?: BackupInfo[]
        backup?: BackupInfo
      }
      if (!res.ok || json.ok === false) {
        setErro(mensagemDePayload(json) || (await mensagemErroResposta(res, 'Falha ao gerar backup.')))
        return
      }
      setBackups(json.backups || [])
      setUltimo(json.backup || json.backups?.[0] || null)
      setToast({ text: json.mensagem || 'Backup gerado.', tick: Date.now() })
    } catch (erro) {
      setErro(mensagemErroCatch(erro, 'Não foi possível gerar o backup.'))
    } finally {
      setGerando(false)
    }
  }

  function baixar(nome: string) {
    window.location.href = `/api/admin/backup/download?nome=${encodeURIComponent(nome)}`
  }

  return (
    <main className="p-4 md:p-6">
      <PageTitle>Backup e Segurança de Dados</PageTitle>
      <p className="mt-1 max-w-2xl text-sm text-[#5b625f]">
        Snapshot íntegro do SQLite (`VACUUM INTO`) + pastas de anexos, com rotação automática dos
        últimos {maxBackups} arquivos em <code className="text-xs">/backups</code>. Certificados A1
        entram no banco. Guarde cópias externas (nuvem/pendrive).
      </p>

      <Panel className="mt-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-[#e8f7ee] p-3 text-[#1a8f40]">
              <HardDrive className="size-6" aria-hidden />
            </div>
            <div>
              <p className="text-sm font-bold text-[#1d201f]">Último backup</p>
              {carregando ? (
                <p className="mt-1 text-sm text-[#6b726e]">Carregando…</p>
              ) : ultimo ? (
                <>
                  <p className="mt-1 text-sm text-[#2b2f2d]">{formatarDataHora(ultimo.criadoEm)}</p>
                  <p className="text-sm text-[#5b625f]">
                    {ultimo.nome} · {ultimo.tamanhoLegivel}
                  </p>
                </>
              ) : (
                <p className="mt-1 text-sm text-[#8a5a00]">Nenhum backup local ainda.</p>
              )}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <GhostButton onClick={() => void carregar()} disabled={carregando || gerando}>
              <RefreshCw className={`mr-1 inline size-4 ${carregando ? 'animate-spin' : ''}`} />
              Atualizar
            </GhostButton>
            <PrimaryButton onClick={() => void gerarAgora()} disabled={gerando || carregando}>
              {gerando ? (
                <Loader2 className="mr-1 inline size-4 animate-spin" />
              ) : (
                <Shield className="mr-1 inline size-4" />
              )}
              Gerar Backup Agora
            </PrimaryButton>
          </div>
        </div>
        {erro ? <p className="mt-4 text-sm font-semibold text-[#8a1f15]">{erro}</p> : null}
      </Panel>

      <Panel className="mt-4">
        <p className="mb-3 text-sm font-bold text-[#1d201f]">Backups disponíveis</p>
        {carregando && backups.length === 0 ? (
          <p className="text-sm text-[#6b726e]">Carregando lista…</p>
        ) : backups.length === 0 ? (
          <p className="text-sm text-[#6b726e]">Nenhum arquivo em /backups.</p>
        ) : (
          <ul className="divide-y divide-[#e3e6e4]">
            {backups.map((item) => (
              <li key={item.nome} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#1d201f]">{item.nome}</p>
                  <p className="text-xs text-[#5b625f]">
                    {formatarDataHora(item.criadoEm)} · {item.tamanhoLegivel}
                  </p>
                </div>
                <GhostButton onClick={() => baixar(item.nome)}>
                  <Download className="mr-1 inline size-4" />
                  Baixar (.zip)
                </GhostButton>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Toast message={toast.text} tick={toast.tick} />
    </main>
  )
}
