'use client'

import { useEffect, useState } from 'react'
import { PageTitle, Panel } from '@/components/cadastro-ui'
import { carregarContador, CONTADOR_VAZIO, gravarContador, type Contador } from '@/lib/contador'
import { enviarEmailTeste } from '@/components/nota-fiscal/enviar-por-email'

const emailValido = (valor: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor.trim())

export function ContadorScreen() {
  const [form, setForm] = useState<Contador>(CONTADOR_VAZIO)
  const [aviso, setAviso] = useState('')
  const [erro, setErro] = useState(false)
  const [enviando, setEnviando] = useState(false)

  useEffect(() => {
    void carregarContador().then(setForm)
  }, [])

  function atualizar(campo: keyof Contador, valor: string) {
    setForm((atual) => ({ ...atual, [campo]: valor }))
    setAviso('')
  }

  function validar(): string | null {
    if (!form.nome.trim()) return 'Informe o nome do contador.'
    if (!emailValido(form.email)) return 'Informe o e-mail do contador.'
    if (!form.host.trim() || !form.usuario.trim() || !form.senha) return 'Informe o servidor, o usuário e a senha do e-mail.'
    const porta = Number(form.porta)
    if (!Number.isInteger(porta) || porta < 1 || porta > 65535) return 'A porta do servidor de e-mail precisa ser um número de 1 a 65535.'
    if (form.remetente.trim() && !emailValido(form.remetente)) return 'O remetente precisa ser um e-mail válido.'
    return null
  }

  async function salvar() {
    const falha = validar()
    if (falha) {
      setErro(true)
      setAviso(falha)
      return false
    }
    try {
      await gravarContador({ ...form, remetente: form.remetente.trim() || form.usuario.trim() })
      setErro(false)
      setAviso('Dados do contador guardados (nome/CNPJ/e-mail no banco; SMTP neste navegador).')
      return true
    } catch (error) {
      setErro(true)
      setAviso(error instanceof Error ? error.message : 'Não foi possível salvar o contador.')
      return false
    }
  }

  async function testar() {
    if (!(await salvar())) return
    setEnviando(true)
    try {
      await enviarEmailTeste(form.email.trim())
      setErro(false)
      setAviso(`E-mail de teste enviado para ${form.email.trim()}.`)
    } catch (falha) {
      setErro(true)
      setAviso(falha instanceof Error ? falha.message : 'O e-mail não foi enviado.')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <main className="p-4 md:p-6">
      <PageTitle>Dados do contador</PageTitle>
      <Panel>
        <p className="max-w-2xl text-sm text-[#5b625f]">Nome, CNPJ e e-mail ficam no banco local. A senha SMTP permanece neste navegador; a mensagem sai deste computador.</p>
        <form className="mt-5 grid max-w-xl gap-4" onSubmit={(event) => { event.preventDefault(); void salvar() }}>
          <Campo label="Nome" value={form.nome} onChange={(valor) => atualizar('nome', valor)} />
          <Campo label="CNPJ" value={form.cnpj} onChange={(valor) => atualizar('cnpj', valor.replace(/\D/g, ''))} />
          <Campo label="E-mail" value={form.email} onChange={(valor) => atualizar('email', valor)} type="email" />
          <div className="grid gap-4 sm:grid-cols-[1fr_7rem]">
            <Campo label="Servidor SMTP" value={form.host} onChange={(valor) => atualizar('host', valor)} placeholder="smtp.seudominio.com" />
            <Campo label="Porta" value={form.porta} onChange={(valor) => atualizar('porta', valor.replace(/\D/g, ''))} />
          </div>
          <Campo label="Usuário" value={form.usuario} onChange={(valor) => atualizar('usuario', valor)} />
          <Campo label="Senha" value={form.senha} onChange={(valor) => atualizar('senha', valor)} type="password" />
          <Campo label="Remetente" value={form.remetente} onChange={(valor) => atualizar('remetente', valor)} type="email" placeholder="Opcional. Usa o usuário quando fica em branco." />
          <div className="flex flex-wrap gap-3">
            <button type="submit" className="rounded-lg bg-[#1fa34a] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#1a8f40]">Salvar</button>
            <button type="button" onClick={() => void testar()} disabled={enviando} className="rounded-lg border border-[#e4e6e4] px-5 py-2.5 text-sm font-bold text-[#3c4240] hover:bg-[#f4f5f4] disabled:opacity-60">
              {enviando ? 'Enviando teste...' : 'Enviar teste'}
            </button>
          </div>
        </form>
        {aviso && <p className={`mt-4 text-sm font-semibold ${erro ? 'text-[#8a1f15]' : 'text-[#1a8f40]'}`}>{aviso}</p>}
      </Panel>
    </main>
  )
}

function Campo({ label, value, onChange, type = 'text', placeholder }: { label: string; value: string; onChange: (valor: string) => void; type?: string; placeholder?: string }) {
  return (
    <label className="block text-sm font-semibold">
      {label}
      <input type={type} value={value} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} className="mt-1.5 h-11 w-full rounded-lg border border-[#e4e6e4] px-3 text-sm font-normal outline-none focus:border-[#1fa34a]" />
    </label>
  )
}
