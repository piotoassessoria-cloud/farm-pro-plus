'use client'

import { useRef, useState } from 'react'
import { DatabaseBackup } from 'lucide-react'
import { recarregarDadosLocais } from '@/lib/dados-locais'
import { mensagemDePayload, mensagemErroCatch, mensagemErroResposta } from '@/lib/api-cliente'

export function BackupDadosButton() {
  const inputRef = useRef<HTMLInputElement>(null)
  const [aberto, setAberto] = useState(false)
  const [busy, setBusy] = useState(false)
  const [aviso, setAviso] = useState('')

  async function exportar() {
    setBusy(true)
    setAviso('')
    try {
      const res = await fetch('/api/backup', { cache: 'no-store' })
      if (!res.ok) throw new Error(await mensagemErroResposta(res, 'Não foi possível exportar o backup.'))
      const backup = await res.json()
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      const data = new Date()
      const carimbo = `${data.getFullYear()}${String(data.getMonth() + 1).padStart(2, '0')}${String(data.getDate()).padStart(2, '0')}`
      a.href = url
      a.download = `farmpro-sqlite-${carimbo}.json`
      a.click()
      URL.revokeObjectURL(url)
      setAviso('Backup JSON baixado.')
    } catch (error) {
      setAviso(mensagemErroCatch(error, 'Falha no export.'))
    } finally {
      setBusy(false)
    }
  }

  async function restaurar(file: File) {
    if (!window.confirm('Restaurar substitui produtores, propriedades, clientes, produtos e notas no SQLite local. Continuar?')) {
      return
    }
    setBusy(true)
    setAviso('')
    try {
      const texto = await file.text()
      const backup = JSON.parse(texto) as unknown
      const res = await fetch('/api/backup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(backup),
      })
      const dado = (await res.json().catch(() => null)) as { ok?: boolean; erro?: string } | null
      if (!res.ok || dado?.ok === false) {
        throw new Error(
          mensagemDePayload(dado) || (await mensagemErroResposta(res, 'Não foi possível restaurar.')),
        )
      }
      await recarregarDadosLocais()
      setAviso('Backup restaurado no banco local.')
      window.dispatchEvent(new Event('farmpro:notas-atualizadas'))
    } catch (error) {
      setAviso(mensagemErroCatch(error, 'Falha na restauração.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="relative flex h-full items-center">
      <button
        type="button"
        aria-expanded={aberto}
        onClick={() => setAberto((atual) => !atual)}
        className="flex h-full items-center gap-2 border-l border-[#e3e6e4] px-3 text-sm font-bold text-[#3c4240] transition-colors hover:bg-[#f5f7f6] sm:px-5"
      >
        <DatabaseBackup className="size-5" aria-hidden="true" />
        <span className="hidden sm:inline">Backup de Dados</span>
      </button>
      {aberto ? (
        <>
          <button type="button" aria-label="Fechar backup" className="fixed inset-0 z-40 cursor-default" onClick={() => setAberto(false)} />
          <div className="absolute right-0 top-full z-50 mt-1 w-72 rounded-lg border border-[#e3e6e4] bg-white p-3 shadow-xl">
            <p className="text-xs text-[#5b625f]">Banco local SQLite neste notebook (`prisma/dev.db`).</p>
            <div className="mt-3 flex flex-col gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void exportar()}
                className="rounded-md bg-[#1fa34a] px-3 py-2 text-sm font-bold text-white hover:bg-[#1a8f40] disabled:opacity-50"
              >
                Exportar Backup
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => inputRef.current?.click()}
                className="rounded-md border border-[#1fa34a] px-3 py-2 text-sm font-bold text-[#1fa34a] hover:bg-[#e8f7ee] disabled:opacity-50"
              >
                Restaurar Backup
              </button>
              <input
                ref={inputRef}
                type="file"
                accept=".json,application/json"
                className="sr-only"
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  event.target.value = ''
                  if (file) void restaurar(file)
                }}
              />
            </div>
            {aviso ? <p className="mt-2 text-xs font-medium text-[#2b2f2d]">{aviso}</p> : null}
          </div>
        </>
      ) : null}
    </div>
  )
}
