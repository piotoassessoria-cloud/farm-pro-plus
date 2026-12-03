'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { useSearchParams } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { FarmProLogo } from '@/components/padrao/FarmProLogo'
import { rotuloFuncao, type UsuarioPublico } from '@/lib/auth-client'
import {
  ULTIMO_EMAIL_KEY,
  ULTIMO_EMAIL_KEY_LEGADO,
  gravarStorage,
  lerStorageComMigracao,
} from '@/lib/farmpro-brand'
import { mensagemDePayload, mensagemErroCatch, mensagemErroResposta } from '@/lib/api-cliente'

export default function LoginPage() {
  const search = useSearchParams()
  const [precisaBootstrap, setPrecisaBootstrap] = useState(false)
  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [confirmacao, setConfirmacao] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [pronto, setPronto] = useState(false)

  useEffect(() => {
    let ativo = true
    const ctrl = new AbortController()
    const timeout = window.setTimeout(() => ctrl.abort(), 12_000)
    ;(async () => {
      try {
        const ultimo = lerStorageComMigracao(ULTIMO_EMAIL_KEY, ULTIMO_EMAIL_KEY_LEGADO) || ''
        if (ultimo) setEmail(ultimo)
        const [me, boot] = await Promise.all([
          fetch('/api/auth/me', { cache: 'no-store', signal: ctrl.signal }),
          fetch('/api/auth/login', { cache: 'no-store', signal: ctrl.signal }),
        ])
        if (!ativo) return
        if (me.ok) {
          const dado = (await me.json()) as { usuario?: UsuarioPublico | null }
          if (dado.usuario) {
            window.location.replace(search.get('next') || '/')
            return
          }
        }
        if (boot.ok) {
          const b = (await boot.json()) as { precisaBootstrap?: boolean }
          setPrecisaBootstrap(Boolean(b.precisaBootstrap))
        }
      } catch {
        // segue com formulário (rede/tunnel lento ou Abort)
      } finally {
        window.clearTimeout(timeout)
        if (ativo) setPronto(true)
      }
    })()
    return () => {
      ativo = false
      window.clearTimeout(timeout)
      ctrl.abort()
    }
  }, [search])

  async function enviar(event: FormEvent) {
    event.preventDefault()
    setErro(null)
    if (precisaBootstrap && senha !== confirmacao) {
      setErro('A confirmação da senha não confere.')
      return
    }
    setEnviando(true)
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          senha,
          nome: precisaBootstrap ? nome : undefined,
        }),
      })
      const dado = (await res.json()) as {
        ok?: boolean
        erro?: string
        usuario?: UsuarioPublico
        bootstrap?: boolean
      }
      if (!res.ok || dado.ok === false || !dado.usuario) {
        const msg =
          mensagemDePayload(dado) || (await mensagemErroResposta(res, 'Não foi possível entrar.'))
        setErro(msg)
        if (msg.includes('administrador inicial')) setPrecisaBootstrap(true)
        return
      }
      try {
        gravarStorage(ULTIMO_EMAIL_KEY, email.trim().toLowerCase(), ULTIMO_EMAIL_KEY_LEGADO)
      } catch {
        // ignore
      }
      window.location.assign(search.get('next') || '/')
    } catch (erro) {
      setErro(mensagemErroCatch(erro, 'Não foi possível autenticar.'))
    } finally {
      setEnviando(false)
    }
  }

  if (!pronto) {
    return <main className="flex min-h-dvh items-center justify-center bg-background text-sm text-muted-foreground">Carregando acesso…</main>
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[linear-gradient(160deg,#0F2537_0%,#16334B_45%,#1E3A5F_100%)] px-4 py-10">
      <form onSubmit={enviar} className="w-full max-w-md rounded-2xl bg-white p-8 shadow-lg ring-1 ring-[#1E3A5F]/20">
        <div className="mb-6 flex flex-col gap-3">
          <FarmProLogo showText scale="lg" iconSize={68} theme="light" />
          <div className="min-w-0">
            <p className="text-sm text-slate-600">
              {precisaBootstrap ? 'Crie o administrador inicial' : 'Entre com sua conta'}
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-4">
          {precisaBootstrap ? (
            <label className="flex flex-col gap-1.5 text-sm font-bold text-[#2b2f2d]">
              Nome
              <Input value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="name" required />
            </label>
          ) : null}
          <label className="flex flex-col gap-1.5 text-sm font-bold text-[#2b2f2d]">
            E-mail
            <Input
              type="text"
              inputMode="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="username"
              required
            />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-bold text-[#2b2f2d]">
            Senha
            <Input
              type="password"
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              autoComplete={precisaBootstrap ? 'new-password' : 'current-password'}
              required
              minLength={6}
            />
          </label>
          {precisaBootstrap ? (
            <label className="flex flex-col gap-1.5 text-sm font-bold text-[#2b2f2d]">
              Confirmar senha
              <Input
                type="password"
                value={confirmacao}
                onChange={(e) => setConfirmacao(e.target.value)}
                autoComplete="new-password"
                required
                minLength={6}
              />
            </label>
          ) : null}
        </div>

        {erro ? <p className="mt-4 rounded-lg bg-[#fdeceb] px-3 py-2 text-sm font-medium text-[#8a1f15]">{erro}</p> : null}

        <Button
          type="submit"
          className="mt-6 w-full bg-amber-600 text-white hover:bg-amber-700"
          disabled={enviando}
        >
          {enviando
            ? precisaBootstrap
              ? 'Criando…'
              : 'Entrando…'
            : precisaBootstrap
              ? 'Criar administrador'
              : 'Entrar'}
        </Button>

        <p className="mt-5 text-xs leading-relaxed text-slate-500">
          Login centralizado no servidor (SQLite). O mesmo utilizador funciona em Chrome, Edge ou Firefox nesta máquina.
          Sair não apaga notas nem cadastros.
          {precisaBootstrap ? ` O primeiro acesso cria a conta ${rotuloFuncao('ADMIN')}.` : null}
        </p>
      </form>
    </main>
  )
}
