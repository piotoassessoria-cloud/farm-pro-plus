'use client'

import { useMemo, useState } from 'react'
import { PageTitle, Panel } from '@/components/cadastro-ui'
import { enviarPacoteDominioPorEmail } from '@/components/nota-fiscal/enviar-por-email'
import { carregarContador, smtpPronto } from '@/lib/contador'
import { exportarXmlDominio, notasAutorizadasParaDominio } from '@/lib/exportar-xml-dominio'

export function IntegracoesScreen() {
  const [aviso, setAviso] = useState('')
  const [erro, setErro] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [tick, setTick] = useState(0)

  const autorizadas = useMemo(() => notasAutorizadasParaDominio(), [tick])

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

  return (
    <main className="p-4 md:p-6">
      <PageTitle>Integrações</PageTitle>
      <Panel>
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
