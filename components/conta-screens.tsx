'use client'

import { useEffect, useState } from 'react'
import { Field, PageTitle, Panel, Toast } from '@/components/cadastro-ui'
import { recarregarDadosLocais } from '@/lib/dados-locais'
import { mensagemDePayload, mensagemErroCatch, mensagemErroResposta } from '@/lib/api-cliente'
import { gravarItem, lerItem, lerSessao, sincronizarEmails } from '@/lib/sessao'

const KEY = 'conta_empresa'

const inicial = {
  cnpj: '',
  razao: '',
  fantasia: '',
  email: '',
  telefone: '',
  cep: '',
  cidade: '',
  bairro: '',
  rua: '',
  numero: '',
  complemento: '',
  logo: '',
}

export function MinhaContaScreen() {
  const [aba, setAba] = useState<'empresa' | 'plano' | 'backup'>('empresa')
  const [form, setForm] = useState(inicial)
  const [toast, setToast] = useState({ text: '', tick: 0 })
  const [backupAviso, setBackupAviso] = useState('')
  const [backupErro, setBackupErro] = useState(false)
  const [backupBusy, setBackupBusy] = useState(false)

  useEffect(() => {
    const salvo = lerItem(KEY)
    const sessao = lerSessao()
    if (!salvo) {
      if (sessao) setForm({ ...inicial, razao: sessao.nome, fantasia: sessao.nome, email: sessao.email })
      return
    }
    try {
      setForm({ ...inicial, ...JSON.parse(salvo) })
    } catch {
      setForm(inicial)
    }
  }, [])

  function set(campo: keyof typeof inicial, valor: string) {
    setForm((atual) => ({ ...atual, [campo]: valor }))
  }

  function lerLogo(file: File) {
    const reader = new FileReader()
    reader.onload = () => set('logo', String(reader.result || ''))
    reader.readAsDataURL(file)
  }

  return (
    <main className="p-4 md:p-6">
      <PageTitle>Minha conta</PageTitle>
      <div className="mt-4 flex gap-6 border-b border-[#e7ebe9]">
        <button type="button" onClick={() => setAba('empresa')} className={`pb-3 text-sm font-bold ${aba === 'empresa' ? 'border-b-2 border-[#1fa34a] text-[#1fa34a]' : 'text-[#6b726e]'}`}>
          Minha empresa
        </button>
        <button type="button" onClick={() => setAba('plano')} className={`pb-3 text-sm font-bold ${aba === 'plano' ? 'border-b-2 border-[#1fa34a] text-[#1fa34a]' : 'text-[#6b726e]'}`}>
          Meu plano
        </button>
        <button type="button" onClick={() => setAba('backup')} className={`pb-3 text-sm font-bold ${aba === 'backup' ? 'border-b-2 border-[#1fa34a] text-[#1fa34a]' : 'text-[#6b726e]'}`}>
          Backup
        </button>
      </div>

      {aba === 'empresa' ? (
        <Panel>
          <div className="flex flex-wrap items-center gap-4">
            {form.logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={form.logo} alt="Logo da empresa" className="h-16 w-28 rounded-lg object-contain ring-1 ring-black/10" />
            ) : (
              <div className="flex size-16 items-center justify-center rounded-full bg-[#1fa34a] text-lg font-bold text-white">AG</div>
            )}
            <label className="cursor-pointer text-sm font-bold text-[#1fa34a]">
              Adicionar logo
              <input
                type="file"
                accept=".jpg,.jpeg,.png,image/png,image/jpeg"
                className="sr-only"
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  if (file) lerLogo(file)
                }}
              />
            </label>
            <p className="text-xs text-[#8b928e]">jpg, png ou jpeg. Tamanho sugerido 300×165.</p>
          </div>

          <h2 className="mt-8 text-sm font-bold text-[#1d201f]">Dados da empresa</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <Field label="CNPJ" required disabled value={form.cnpj} onChange={() => {}} />
            <Field label="Razão social" required value={form.razao} onChange={(razao) => set('razao', razao)} />
            <Field label="Nome fantasia" required value={form.fantasia} onChange={(fantasia) => set('fantasia', fantasia)} />
            <Field label="E-mail" value={form.email} onChange={(email) => set('email', email)} />
            <Field label="Telefone" value={form.telefone} onChange={(telefone) => set('telefone', telefone)} />
          </div>

          <h2 className="mt-8 text-sm font-bold text-[#1d201f]">Endereço</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <Field label="CEP" value={form.cep} onChange={(cep) => set('cep', cep)} />
            <Field label="Cidade/UF" value={form.cidade} onChange={(cidade) => set('cidade', cidade)} />
            <Field label="Bairro" value={form.bairro} onChange={(bairro) => set('bairro', bairro)} />
            <Field label="Rua" value={form.rua} onChange={(rua) => set('rua', rua)} />
            <Field label="Número" value={form.numero} onChange={(numero) => set('numero', numero)} />
            <Field label="Complemento" value={form.complemento} onChange={(complemento) => set('complemento', complemento)} />
          </div>

          <button
            type="button"
            onClick={() => {
              gravarItem(KEY, JSON.stringify(form))
              sincronizarEmails()
              setToast({ text: 'Informações salvas com sucesso!', tick: Date.now() })
            }}
            className="mt-6 rounded-lg bg-[#1fa34a] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#1a8f40]"
          >
            Salvar informações
          </button>
        </Panel>
      ) : aba === 'plano' ? (
        <Panel>
          <p className="text-sm text-[#5b625f]">Plano Farm Pro + ativo para esta conta.</p>
        </Panel>
      ) : (
        <Panel>
          <p className="max-w-xl text-sm text-[#5b625f]">
            Exporte ou restaure o banco SQLite local completo via `/api/backup` (cadastros, notas emitidas,
            NF-e recebidas, plantio, estoque, financeiro, RH, compras e transportes). O arquivo JSON pode
            conter certificados A1 — guarde em local seguro.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              disabled={backupBusy}
              onClick={() => {
                setBackupBusy(true)
                setBackupAviso('')
                void (async () => {
                  try {
                    const res = await fetch('/api/backup', { cache: 'no-store' })
                    if (!res.ok) {
                      throw new Error(await mensagemErroResposta(res, 'Não foi possível exportar o backup.'))
                    }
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
                    setBackupErro(false)
                    setBackupAviso('Backup JSON do SQLite baixado.')
                  } catch (error) {
                    setBackupErro(true)
                    setBackupAviso(error instanceof Error ? error.message : 'Falha no export.')
                  } finally {
                    setBackupBusy(false)
                  }
                })()
              }}
              className="rounded-lg bg-[#1fa34a] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#1a8f40] disabled:opacity-50"
            >
              Exportar backup
            </button>
            <label className={`cursor-pointer rounded-lg border border-[#1fa34a] px-5 py-2.5 text-sm font-bold text-[#1fa34a] hover:bg-[#e8f7ee] ${backupBusy ? 'pointer-events-none opacity-50' : ''}`}>
              Importar backup
              <input
                type="file"
                accept=".json,application/json"
                className="sr-only"
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  event.target.value = ''
                  if (!file) return
                  if (!window.confirm('Restaurar substitui todos os dados do SQLite local (prisma/dev.db). Continuar?')) return
                  setBackupBusy(true)
                  setBackupAviso('')
                  void (async () => {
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
                          mensagemDePayload(dado) ||
                            (await mensagemErroResposta(res, 'Não foi possível restaurar.')),
                        )
                      }
                      await recarregarDadosLocais()
                      window.dispatchEvent(new Event('farmpro:notas-atualizadas'))
                      setBackupErro(false)
                      setBackupAviso('Backup restaurado no banco local.')
                      setToast({ text: 'Backup importado.', tick: Date.now() })
                    } catch (error) {
                      setBackupErro(true)
                      setBackupAviso(error instanceof Error ? error.message : 'Falha na restauração.')
                    } finally {
                      setBackupBusy(false)
                    }
                  })()
                }}
              />
            </label>
          </div>
          {backupAviso ? (
            <p className={`mt-4 text-sm font-semibold ${backupErro ? 'text-[#8a1f15]' : 'text-[#1a8f40]'}`}>{backupAviso}</p>
          ) : null}
        </Panel>
      )}
      <Toast message={toast.text} tick={toast.tick} />
    </main>
  )
}

export function IndiqueScreen() {
  const [codigo, setCodigo] = useState('CONTA')
  useEffect(() => {
    const nome = lerSessao()?.nome.split(' ')[0]?.replace(/[^a-zA-Z0-9]/g, '').toUpperCase()
    if (nome) setCodigo(nome)
  }, [])
  const [copiado, setCopiado] = useState(false)

  return (
    <main className="p-4 md:p-6">
      <PageTitle>Indique e ganhe</PageTitle>
      <Panel>
        <p className="max-w-xl text-sm text-[#2b2f2d]">
          Se você indicar uma pessoa e ela contratar o sistema em 30 dias, você ganha isenção de uma mensalidade.
        </p>
        <button
          type="button"
          onClick={() => {
            const link = `https://farmpro.app/indique/${codigo}`
            void navigator.clipboard.writeText(link).catch(() => undefined)
            setCopiado(true)
          }}
          className="mt-5 rounded-lg bg-[#1fa34a] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#1a8f40]"
        >
          Quero indicar
        </button>
        {copiado && (
          <p className="mt-4 text-sm text-[#1a8f40]">
            Link copiado: https://farmpro.app/indique/{codigo}
          </p>
        )}
      </Panel>
    </main>
  )
}
