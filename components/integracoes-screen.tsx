'use client'

import { useEffect, useMemo, useState } from 'react'
import { PageTitle, Panel } from '@/components/cadastro-ui'
import { enviarPacoteDominioPorEmail } from '@/components/nota-fiscal/enviar-por-email'
import { carregarContador, smtpPronto } from '@/lib/contador'
import { mensagemDePayload, mensagemErroCatch, mensagemErroResposta } from '@/lib/api-cliente'
import { exportarXmlDominio, notasAutorizadasParaDominio } from '@/lib/exportar-xml-dominio'

export function IntegracoesScreen() {
  const [aviso, setAviso] = useState('')
  const [erro, setErro] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [tick, setTick] = useState(0)

  const [chaveGemini, setChaveGemini] = useState('')
  const [mascarada, setMascarada] = useState('')
  const [fonte, setFonte] = useState<'conta' | 'env' | null>(null)
  const [model, setModel] = useState('gemini-3.5-flash-lite')
  const [salvandoIa, setSalvandoIa] = useState(false)
  const [avisoIa, setAvisoIa] = useState('')
  const [erroIa, setErroIa] = useState(false)

  const autorizadas = useMemo(() => notasAutorizadasParaDominio(), [tick])

  useEffect(() => {
    let ativo = true
    ;(async () => {
      try {
        const res = await fetch('/api/ia/config', { cache: 'no-store' })
        const json = (await res.json()) as {
          ok?: boolean
          mascarada?: string
          fonte?: 'conta' | 'env' | null
          model?: string
        }
        if (!ativo || !json.ok) return
        setMascarada(json.mascarada || '')
        setFonte(json.fonte ?? null)
        setModel(json.model || 'gemini-3.5-flash-lite')
        setChaveGemini('')
      } catch {
        /* ignore */
      }
    })()
    return () => {
      ativo = false
    }
  }, [])

  function baixar() {
    const retorno = exportarXmlDominio(autorizadas)
    if (!retorno.ok) {
      setErro(true)
      setAviso(retorno.erro)
      return
    }
    setErro(false)
    setAviso(`ZIP com ${retorno.quantidade} XML(s) pronto para importar no Domínio Contábil.`)
  }

  async function enviar() {
    setEnviando(true)
    setAviso('')
    try {
      const contador = await carregarContador()
      if (!smtpPronto(contador)) throw new Error('Cadastre o servidor SMTP em Dados do contador.')
      const retorno = await enviarPacoteDominioPorEmail(autorizadas)
      setErro(false)
      setAviso(`Pacote com ${retorno.quantidade} XML(s) enviado para ${retorno.destino}.`)
    } catch (error) {
      setErro(true)
      setAviso(error instanceof Error ? error.message : 'Não foi possível enviar o pacote.')
    } finally {
      setEnviando(false)
    }
  }

  async function salvarChave(testar = false) {
    setSalvandoIa(true)
    setAvisoIa('')
    try {
      const corpo: Record<string, unknown> = { testar }
      if (chaveGemini.trim()) corpo.geminiApiKey = chaveGemini.trim()
      const res = await fetch('/api/ia/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(corpo),
      })
      const bruto = await res.text()
      let json: {
        ok?: boolean
        erro?: string
        mensagem?: string
        mascarada?: string
        fonte?: 'conta' | 'env' | null
        model?: string
      } = {}
      try {
        json = bruto ? (JSON.parse(bruto) as typeof json) : {}
      } catch {
        setErroIa(true)
        setAvisoIa(`Resposta inválida do servidor (HTTP ${res.status}). Reinicie o Next se o Prisma acabou de migrar.`)
        return
      }
      if (!res.ok || json.ok === false) {
        setErroIa(true)
        setAvisoIa(
          mensagemDePayload(json) ||
            (await mensagemErroResposta(res, 'Falha ao salvar a chave.')),
        )
        return
      }
      setErroIa(false)
      setAvisoIa(json.mensagem || 'Salvo.')
      setMascarada(json.mascarada || '')
      setFonte(json.fonte ?? null)
      if (json.model) setModel(json.model)
      setChaveGemini('')
    } catch (erro) {
      setErroIa(true)
      setAvisoIa(mensagemErroCatch(erro, 'Não foi possível salvar a chave.'))
    } finally {
      setSalvandoIa(false)
    }
  }

  async function limparChave() {
    setSalvandoIa(true)
    setAvisoIa('')
    try {
      const res = await fetch('/api/ia/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ limpar: true }),
      })
      const json = (await res.json()) as {
        ok?: boolean
        erro?: string
        mensagem?: string
        mascarada?: string
        fonte?: 'conta' | 'env' | null
      }
      if (!res.ok || json.ok === false) {
        setErroIa(true)
        setAvisoIa(mensagemDePayload(json) || (await mensagemErroResposta(res, 'Falha ao limpar.')))
        return
      }
      setErroIa(false)
      setAvisoIa(json.mensagem || 'Chave removida.')
      setMascarada(json.mascarada || '')
      setFonte(json.fonte ?? null)
      setChaveGemini('')
    } catch (erro) {
      setErroIa(true)
      setAvisoIa(mensagemErroCatch(erro, 'Não foi possível limpar a chave.'))
    } finally {
      setSalvandoIa(false)
    }
  }

  return (
    <main className="p-4 md:p-6">
      <PageTitle>Integrações</PageTitle>

      <Panel>
        <div className="border-b border-[#e7ebe9]">
          <span className="inline-block border-b-2 border-[#1fa34a] px-1 pb-3 text-sm font-bold text-[#1fa34a]">
            Consultor Fiscal IA (Gemini)
          </span>
        </div>
        <p className="mt-6 max-w-xl text-sm text-[#5b625f]">
          Chave opcional do Google AI Studio. Se vazia na conta, o sistema usa{' '}
          <code className="rounded bg-[#f4f5f4] px-1">GEMINI_API_KEY</code> do .env. Modelo:{' '}
          <code className="rounded bg-[#f4f5f4] px-1">{model}</code>
          {fonte ? ` · ativa via ${fonte === 'conta' ? 'esta conta' : '.env'}` : ' · não configurada'}.
        </p>
        <label className="mt-4 block max-w-xl">
          <span className="mb-1.5 block text-sm font-semibold text-[#2b2f2d]">
            Chave API Gemini (Google AI Studio)
          </span>
          <input
            type="password"
            autoComplete="off"
            value={chaveGemini}
            onChange={(e) => setChaveGemini(e.target.value)}
            placeholder={mascarada || 'Cole a chave aqui (opcional)'}
            className="h-11 w-full rounded-lg border border-[#d8dbd8] bg-white px-3 text-sm outline-none focus:border-[#1fa34a] focus:ring-2 focus:ring-[#1fa34a]/20"
          />
        </label>
        {mascarada ? (
          <p className="mt-2 text-xs text-[#5b625f]">
            Valor salvo: <span className="font-mono">{mascarada}</span>
          </p>
        ) : null}
        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            disabled={salvandoIa || !chaveGemini.trim()}
            onClick={() => void salvarChave(false)}
            className="rounded-lg bg-[#1fa34a] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#1a8f40] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {salvandoIa ? 'Salvando…' : 'Salvar chave'}
          </button>
          <button
            type="button"
            disabled={salvandoIa}
            onClick={() => void salvarChave(true)}
            className="rounded-lg border border-[#1fa34a] px-5 py-2.5 text-sm font-bold text-[#1fa34a] hover:bg-[#e8f7ee] disabled:cursor-not-allowed disabled:opacity-50"
          >
            Testar conexão
          </button>
          <button
            type="button"
            disabled={salvandoIa || fonte !== 'conta'}
            onClick={() => void limparChave()}
            className="rounded-lg border border-[#d8dbd8] px-4 py-2.5 text-sm font-medium text-[#3d4441] hover:bg-[#f4f5f4] disabled:opacity-50"
          >
            Remover chave da conta
          </button>
        </div>
        {avisoIa ? (
          <p className={`mt-4 text-sm font-semibold ${erroIa ? 'text-[#8a1f15]' : 'text-[#1a8f40]'}`}>
            {avisoIa}
          </p>
        ) : null}
      </Panel>

      <Panel className="mt-6">
        <div className="border-b border-[#e7ebe9]">
          <span className="inline-block border-b-2 border-[#1fa34a] px-1 pb-3 text-sm font-bold text-[#1fa34a]">
            Integração Sistema Domínio
          </span>
        </div>
        <p className="mt-6 max-w-xl text-sm text-[#5b625f]">
          Monte um ZIP com os XML autorizados das NF-e para importar no Domínio Contábil, ou envie o pacote
          direto ao e-mail do contador cadastrado.
        </p>
        <p className="mt-3 text-sm text-[#2b2f2d]">
          {autorizadas.length === 0
            ? 'Nenhuma NF-e autorizada com XML neste navegador.'
            : `${autorizadas.length} NF-e autorizada(s) pronta(s) para o pacote.`}
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <button
            type="button"
            disabled={autorizadas.length === 0}
            onClick={baixar}
            className="rounded-lg bg-[#1fa34a] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#1a8f40] disabled:cursor-not-allowed disabled:opacity-50"
          >
            Baixar ZIP para o Domínio
          </button>
          <button
            type="button"
            disabled={autorizadas.length === 0 || enviando}
            onClick={() => void enviar()}
            className="rounded-lg border border-[#1fa34a] px-5 py-2.5 text-sm font-bold text-[#1fa34a] hover:bg-[#e8f7ee] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {enviando ? 'Enviando…' : 'Enviar pacote ao contador'}
          </button>
          <button
            type="button"
            onClick={() => setTick((atual) => atual + 1)}
            className="rounded-lg border border-[#d8dbd8] px-4 py-2.5 text-sm font-medium text-[#3d4441] hover:bg-[#f4f5f4]"
          >
            Atualizar lista
          </button>
        </div>
        {aviso ? (
          <p className={`mt-4 text-sm font-semibold ${erro ? 'text-[#8a1f15]' : 'text-[#1a8f40]'}`}>{aviso}</p>
        ) : null}
      </Panel>
    </main>
  )
}
