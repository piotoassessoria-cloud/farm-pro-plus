'use client'

import { useEffect, useState } from 'react'
import { PageTitle, Panel } from '@/components/cadastro-ui'
import { CAD_PRODUTORES_KEY, loadCadastro, produtoresIniciais, type ProdutorCadastro } from '@/components/nota-fiscal/types'
import { mensagemDePayload, mensagemErroCatch, mensagemErroResposta } from '@/lib/api-cliente'
import { ambienteDe, carregarAmbiente, nomeAmbiente } from '@/lib/ambiente'
import { carregarConfiguracoes } from '@/lib/configuracoes-client'
import type { RetornoSefaz } from '@/lib/nfe/tipos'
import {
  carregarNumeracaoDo,
  faixaSerie,
  gravarInutilizacao,
  gravarNumeracao,
  lerInutilizacoes,
  maiorNumeroUsado,
  proximoLivre,
  numeracaoDo,
  type FaixaInutilizada,
  type NumeracaoFiscal,
} from '@/lib/numeracao'

export function NumeracaoScreen() {
  const [produtores, setProdutores] = useState<ProdutorCadastro[]>([])
  const [linhas, setLinhas] = useState<Record<string, NumeracaoFiscal>>({})
  const [aviso, setAviso] = useState('')
  const [avisoErro, setAvisoErro] = useState(false)
  const [inutAberto, setInutAberto] = useState<string | null>(null)
  const [nIni, setNIni] = useState('')
  const [nFin, setNFin] = useState('')
  const [justificativa, setJustificativa] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [inuts, setInuts] = useState<FaixaInutilizada[]>([])

  useEffect(() => {
    void (async () => {
      await carregarConfiguracoes()
      const lista = loadCadastro(CAD_PRODUTORES_KEY, produtoresIniciais)
      setProdutores(lista)
      const proximas: Record<string, NumeracaoFiscal> = {}
      for (const produtor of lista) proximas[produtor.id] = await carregarNumeracaoDo(produtor.documento)
      setLinhas(proximas)
      setInuts(lerInutilizacoes())
    })()
  }, [])

  function atualizar(
    id: string,
    campo: 'serie' | 'serieMdfe' | 'ultimoNfe' | 'ultimoMdfe',
    valor: string,
  ) {
    const numero = Number(valor.replace(/\D/g, ''))
    setLinhas((atual) => {
      const base = { ...atual[id], [campo]: Number.isFinite(numero) ? numero : 0 }
      const maxNfe = maiorNumeroUsado(base.documento, base.serie, 'nfe')
      const maxMdfe = maiorNumeroUsado(base.documento, base.serieMdfe, 'mdfe')
      return {
        ...atual,
        [id]: {
          ...base,
          proximoNfe: Math.max(base.ultimoNfe, maxNfe) + 1,
          proximoMdfe: Math.max(base.ultimoMdfe, maxMdfe) + 1,
        },
      }
    })
    setAviso('')
  }

  async function salvar(produtor: ProdutorCadastro) {
    const linha = linhas[produtor.id]
    if (!linha) return
    const faixa = faixaSerie(produtor.documento)
    if (linha.serie < faixa.min || linha.serie > faixa.max) {
      setAvisoErro(true)
      setAviso(`A série NF-e de ${produtor.nome} precisa ficar entre ${faixa.min} e ${faixa.max}.`)
      return
    }
    if (linha.serieMdfe < faixa.min || linha.serieMdfe > faixa.max) {
      setAvisoErro(true)
      setAviso(`A série MDF-e de ${produtor.nome} precisa ficar entre ${faixa.min} e ${faixa.max}.`)
      return
    }
    if (linha.ultimoNfe < 0 || linha.ultimoMdfe < 0) {
      setAvisoErro(true)
      setAviso('O último número não pode ser negativo (use 0 se ainda não emitiu).')
      return
    }
    try {
      await gravarNumeracao(linha)
      // Releitura no servidor (conta ativa) — evita cache local desatualizado após Salvar.
      const atualizada = await carregarNumeracaoDo(produtor.documento)
      setLinhas((atual) => ({ ...atual, [produtor.id]: atualizada }))
      const nfe = proximoLivre(produtor.documento, atualizada.serie, 'nfe', atualizada.proximoNfe)
      const mdfe = proximoLivre(produtor.documento, atualizada.serieMdfe, 'mdfe', atualizada.proximoMdfe)
      setAvisoErro(false)
      setAviso(
        `Numeração salva. Último NF-e: ${atualizada.ultimoNfe.toLocaleString('pt-BR')} · ` +
          `último MDF-e: ${atualizada.ultimoMdfe.toLocaleString('pt-BR')}. ` +
          `Próxima NF-e: série ${atualizada.serie} nº ${nfe.toLocaleString('pt-BR')}. ` +
          `Próximo MDF-e: série ${atualizada.serieMdfe} nº ${mdfe.toLocaleString('pt-BR')}.`,
      )
    } catch (error) {
      setAvisoErro(true)
      setAviso(error instanceof Error ? error.message : 'Não foi possível salvar a numeração.')
    }
  }

  async function inutilizar(produtor: ProdutorCadastro) {
    const linha = linhas[produtor.id]
    if (!linha) return
    const inicio = Number(nIni.replace(/\D/g, ''))
    const fim = Number(nFin.replace(/\D/g, '') || nIni.replace(/\D/g, ''))
    const texto = justificativa.replace(/\s+/g, ' ').trim()
    if (!Number.isInteger(inicio) || !Number.isInteger(fim) || inicio < 1 || fim < inicio) {
      setAvisoErro(true)
      setAviso('Informe a faixa de números corretamente.')
      return
    }
    if (texto.length < 15) {
      setAvisoErro(true)
      setAviso('A justificativa precisa ter pelo menos 15 caracteres.')
      return
    }
    if (!produtor.certificadoPfx || !produtor.certificadoSenha) {
      setAvisoErro(true)
      setAviso('Cadastre o certificado A1 do produtor antes de inutilizar.')
      return
    }
    setEnviando(true)
    setAviso('')
    try {
      const ambiente = ambienteDe(await carregarAmbiente())
      const resposta = await fetch('/api/nfe/inutilizar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          certificadoPfx: produtor.certificadoPfx,
          certificadoSenha: produtor.certificadoSenha,
          documento: produtor.documento,
          uf: produtor.uf || 'PA',
          serie: linha.serie,
          numeroInicial: inicio,
          numeroFinal: fim,
          justificativa: texto,
          ambiente,
        }),
      })
      let retorno: RetornoSefaz
      try {
        retorno = (await resposta.json()) as RetornoSefaz
      } catch {
        setAvisoErro(true)
        setAviso(await mensagemErroResposta(resposta, 'A inutilização não devolveu uma resposta da SEFAZ.'))
        return
      }
      if (!resposta.ok) {
        setAvisoErro(true)
        const motivo =
          mensagemDePayload(retorno) ||
          (await mensagemErroResposta(resposta, 'Não foi possível inutilizar a faixa.'))
        setAviso(motivo)
        return
      }
      if (!retorno.autorizado && retorno.cStat !== '563') {
        setAvisoErro(true)
        const motivo =
          (retorno.xMotivo && String(retorno.xMotivo).trim()) ||
          mensagemDePayload(retorno) ||
          'A SEFAZ não autorizou a inutilização.'
        setAviso(`${retorno.cStat ? `${retorno.cStat} ` : ''}${motivo}`)
        return
      }
      await gravarInutilizacao({
        documento: produtor.documento.replace(/\D/g, ''),
        serie: linha.serie,
        inicio,
        fim,
        protocolo: retorno.protocolo,
        em: Date.now(),
      })
      setLinhas((atual) => ({ ...atual, [produtor.id]: numeracaoDo(produtor.documento) }))
      setInuts(lerInutilizacoes())
      setInutAberto(null)
      setNIni('')
      setNFin('')
      setJustificativa('')
      setAvisoErro(false)
      const protocolo = retorno.protocolo ? ` Protocolo ${retorno.protocolo}.` : ''
      setAviso(`Faixa ${inicio}–${fim} inutilizada na SEFAZ de ${nomeAmbiente(ambiente)}.${protocolo}`)
    } catch (erro) {
      setAvisoErro(true)
      setAviso(mensagemErroCatch(erro, 'Não foi possível falar com o serviço de inutilização.'))
    } finally {
      setEnviando(false)
    }
  }

  return (
    <main className="p-4 md:p-6">
      <PageTitle>Numeração das notas</PageTitle>
      <Panel>
        <p className="max-w-2xl text-sm text-[#5b625f]">
          Série e último número ficam na configuração desta conta (isolada das outras). O próximo número é{' '}
          <code className="text-xs">max(último configurado, maior NF-e emitida nesta conta) + 1</code>. CPF usa
          série 920–969; CNPJ 1–889. Após rejeição por duplicidade (204/539), avance o último número e retransmita.
        </p>
        {produtores.length === 0 ? (
          <p className="mt-5 text-sm text-[#5b625f]">Cadastre um produtor para definir a numeração.</p>
        ) : (
          <div className="mt-5 flex flex-col gap-4">
            {produtores.map((produtor) => {
              const linha = linhas[produtor.id]
              const faixa = faixaSerie(produtor.documento)
              if (!linha) return null
              const faixasProdutor = inuts.filter(
                (item) =>
                  item.documento === produtor.documento.replace(/\D/g, '') && item.serie === linha.serie,
              )
              return (
                <form
                  key={produtor.id}
                  className="rounded-xl border border-[#e4e6e4] p-4"
                  onSubmit={(event) => {
                    event.preventDefault()
                    void salvar(produtor)
                  }}
                >
                  <p className="font-semibold">{produtor.nome}</p>
                  <p className="mt-1 text-sm text-[#5b625f]">
                    {produtor.documento} · série {faixa.min} a {faixa.max}
                  </p>
                  <p className="mt-3 text-sm text-[#5b625f]">
                    Maior NF-e no banco (série {linha.serie}):{' '}
                    {maiorNumeroUsado(produtor.documento, linha.serie, 'nfe').toLocaleString('pt-BR')}. Maior
                    MDF-e (série {linha.serieMdfe}):{' '}
                    {maiorNumeroUsado(produtor.documento, linha.serieMdfe, 'mdfe').toLocaleString('pt-BR')}.
                  </p>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <Campo
                      label="Série NF-e"
                      value={linha.serie}
                      onChange={(valor) => atualizar(produtor.id, 'serie', valor)}
                    />
                    <Campo
                      label="Último nº NF-e"
                      value={linha.ultimoNfe}
                      onChange={(valor) => atualizar(produtor.id, 'ultimoNfe', valor)}
                    />
                    <Campo
                      label="Série MDF-e"
                      value={linha.serieMdfe}
                      onChange={(valor) => atualizar(produtor.id, 'serieMdfe', valor)}
                    />
                    <Campo
                      label="Último nº MDF-e"
                      value={linha.ultimoMdfe}
                      onChange={(valor) => atualizar(produtor.id, 'ultimoMdfe', valor)}
                    />
                  </div>
                  <p className="mt-2 text-xs font-semibold text-[#1d6b32]">
                    Próxima NF-e: {linha.proximoNfe.toLocaleString('pt-BR')} · Próximo MDF-e:{' '}
                    {linha.proximoMdfe.toLocaleString('pt-BR')}
                  </p>
                  <div className="mt-4 flex flex-wrap gap-3">
                    <button
                      type="submit"
                      className="rounded-lg bg-[#1fa34a] px-4 py-2 text-sm font-bold text-white hover:bg-[#1a8f40]"
                    >
                      Salvar
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setInutAberto(inutAberto === produtor.id ? null : produtor.id)
                        setAviso('')
                      }}
                      className="rounded-lg bg-[#eceeed] px-4 py-2 text-sm font-bold text-[#3c4240]"
                    >
                      Inutilizar numeração
                    </button>
                  </div>
                  {inutAberto === produtor.id ? (
                    <div className="mt-4 rounded-lg border border-[#e4e6e4] bg-[#f7f9f8] p-4">
                      <p className="text-sm font-semibold text-[#2b2f2d]">
                        Inutilizar faixa na série {linha.serie}
                      </p>
                      <p className="mt-1 text-xs text-[#5b625f]">
                        Use para números pulados que nunca serão emitidos. A SEFAZ exige justificativa.
                      </p>
                      <div className="mt-3 grid gap-3 sm:grid-cols-2">
                        <label className="block text-sm font-semibold">
                          Número inicial
                          <input
                            value={nIni}
                            onChange={(e) => setNIni(e.target.value)}
                            inputMode="numeric"
                            className="mt-1.5 h-11 w-full rounded-lg border border-[#e4e6e4] px-3 text-sm font-normal outline-none focus:border-[#1fa34a]"
                          />
                        </label>
                        <label className="block text-sm font-semibold">
                          Número final
                          <input
                            value={nFin}
                            onChange={(e) => setNFin(e.target.value)}
                            inputMode="numeric"
                            placeholder="Igual ao inicial se for um só"
                            className="mt-1.5 h-11 w-full rounded-lg border border-[#e4e6e4] px-3 text-sm font-normal outline-none focus:border-[#1fa34a]"
                          />
                        </label>
                      </div>
                      <label className="mt-3 block text-sm font-semibold">
                        Justificativa
                        <textarea
                          value={justificativa}
                          onChange={(e) => setJustificativa(e.target.value)}
                          rows={3}
                          maxLength={255}
                          className="mt-1.5 w-full rounded-lg border border-[#e4e6e4] px-3 py-2 text-sm font-normal outline-none focus:border-[#1fa34a]"
                        />
                      </label>
                      <button
                        type="button"
                        disabled={enviando}
                        onClick={() => void inutilizar(produtor)}
                        className="mt-3 rounded-lg bg-[#1fa34a] px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
                      >
                        {enviando ? 'Transmitindo…' : 'Inutilizar na SEFAZ'}
                      </button>
                    </div>
                  ) : null}
                  {faixasProdutor.length > 0 ? (
                    <ul className="mt-3 space-y-1 text-xs text-[#5b625f]">
                      {faixasProdutor.map((item) => (
                        <li key={`${item.inicio}-${item.fim}-${item.em}`}>
                          Inutilizada: {item.inicio}–{item.fim}
                          {item.protocolo ? ` · protocolo ${item.protocolo}` : ''}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </form>
              )
            })}
          </div>
        )}
        {aviso && (
          <p className={`mt-4 text-sm font-semibold ${avisoErro ? 'text-[#8a1f15]' : 'text-[#1d6b32]'}`}>
            {aviso}
          </p>
        )}
      </Panel>
    </main>
  )
}

function Campo({
  label,
  value,
  onChange,
}: {
  label: string
  value: number
  onChange: (valor: string) => void
}) {
  return (
    <label className="block text-sm font-semibold">
      {label}
      <input
        value={value || value === 0 ? String(value) : ''}
        onChange={(event) => onChange(event.target.value)}
        inputMode="numeric"
        className="mt-1.5 h-11 w-full rounded-lg border border-[#e4e6e4] px-3 text-sm font-normal outline-none focus:border-[#1fa34a]"
      />
    </label>
  )
}
