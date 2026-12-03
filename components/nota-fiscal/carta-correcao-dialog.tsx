'use client'

import { useState } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { mensagemDePayload, mensagemErroCatch, mensagemErroResposta } from '@/lib/api-cliente'
import { ambienteDe, nomeAmbiente } from '@/lib/ambiente'
import { MODELOS_CARTA_CORRECAO } from '@/lib/sefaz-defaults'
import type { RetornoSefaz } from '@/lib/nfe/tipos'
import { gravarNota } from './transmitir'
import {
  CAD_PRODUTORES_KEY,
  loadCadastro,
  produtoresIniciais,
  type NotaFiscalEmitida,
  type ProdutorCadastro,
} from './types'

export function CartaCorrecaoDialog({
  nota,
  onOpenChange,
  onConcluido,
}: {
  nota: NotaFiscalEmitida | null
  onOpenChange: (aberto: boolean) => void
  onConcluido: (texto: string, erro: boolean) => void
}) {
  return (
    <Dialog open={nota !== null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        {nota && (
          <Formulario
            key={`${nota.id}-${nota.cartasCorrecao?.length || 0}`}
            nota={nota}
            onCancel={() => onOpenChange(false)}
            onConcluido={(texto, erro) => {
              onConcluido(texto, erro)
              if (!erro) onOpenChange(false)
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function Formulario({
  nota,
  onCancel,
  onConcluido,
}: {
  nota: NotaFiscalEmitida
  onCancel: () => void
  onConcluido: (texto: string, erro: boolean) => void
}) {
  const cartas = nota.cartasCorrecao || []
  const ultima = cartas.at(-1)
  const sequencia = (ultima?.sequencia || 0) + 1
  const [texto, setTexto] = useState(ultima?.texto || '')
  const [modelo, setModelo] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')
  const correcao = limparCorrecao(texto)
  const limite = sequencia > 20

  async function transmitir() {
    if (correcao.length < 15) {
      setErro('A correção precisa ter pelo menos 15 caracteres.')
      return
    }
    if (limite) {
      setErro('A nota aceita no máximo 20 cartas de correção.')
      return
    }
    setErro('')
    setEnviando(true)
    const retorno = await transmitirCarta(nota, correcao, sequencia)
    setEnviando(false)
    if (retorno.cStat !== '135' || !retorno.protocolo) {
      setErro(mensagemCarta(nota.numeroNota, retorno, nota.ambiente))
      return
    }
    gravarNota({
      ...nota,
      cartasCorrecao: [...cartas, { sequencia, texto: correcao, protocolo: retorno.protocolo, dhEvento: retorno.dhRecbto, cStat: retorno.cStat, xml: retorno.xml }],
    })
    onConcluido(mensagemCarta(nota.numeroNota, retorno, nota.ambiente), false)
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Carta de correção</DialogTitle>
        <DialogDescription>Nota {nota.serie} / {nota.numeroNota}. A carta segue para a SEFAZ de {nomeAmbiente(ambienteDe(nota.ambiente))} e não muda o valor da nota.</DialogDescription>
      </DialogHeader>
      <p className="text-sm text-[#5b625f]">
        Use para corrigir um erro de preenchimento, como uma descrição ou um dado acessório. Ela não altera valor, quantidade, imposto, data, emitente ou destinatário.
        {ultima ? ` A carta ${ultima.sequencia} será substituída. O texto novo precisa trazer a correção completa.` : ''}
      </p>
      <label className="mt-3 block text-sm font-semibold">
        Modelo de correção
        <select
          value={modelo}
          disabled={enviando || limite}
          onChange={(event) => {
            const id = event.target.value
            setModelo(id)
            const escolhido = MODELOS_CARTA_CORRECAO.find((item) => item.id === id)
            if (escolhido) setTexto(escolhido.texto)
          }}
          className="mt-1.5 h-11 w-full rounded-lg border border-[#e4e6e4] bg-white px-3 text-sm font-normal outline-none focus:border-[#1fa34a]"
        >
          <option value="">Selecione um modelo</option>
          {MODELOS_CARTA_CORRECAO.map((item) => (
            <option key={item.id} value={item.id}>{item.rotulo}</option>
          ))}
        </select>
      </label>
      <label className="mt-3 block text-sm font-semibold">
        Correção<span className="text-destructive"> *</span>
        <textarea
          value={texto}
          onChange={(event) => setTexto(event.target.value)}
          disabled={enviando || limite}
          rows={5}
          maxLength={1200}
          className="mt-1.5 w-full resize-y rounded-lg border border-[#e4e6e4] bg-white px-3 py-2 text-sm font-normal outline-none focus:border-[#1fa34a]"
        />
      </label>
      <p className="mt-1 text-xs text-[#5b625f]">Sequência {Math.min(sequencia, 20)} de 20. {correcao.length}/1000 caracteres.</p>
      {erro && <p className="mt-3 text-sm text-[#8a1f15]">{erro}</p>}
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" onClick={onCancel} disabled={enviando} className="h-11 rounded-lg px-4 text-sm font-semibold text-[#2b2f2d] hover:bg-[#f5f7f6] disabled:opacity-50">Fechar</button>
        <button type="button" onClick={() => void transmitir()} disabled={enviando || limite || correcao.length < 15} className="h-11 rounded-lg bg-primary px-4 text-sm font-bold text-white hover:bg-primary-hover disabled:opacity-50">{enviando ? 'Enviando...' : 'Enviar Carta de Correção'}</button>
      </div>
    </>
  )
}

async function transmitirCarta(nota: NotaFiscalEmitida, correcao: string, sequencia: number): Promise<RetornoSefaz> {
  if (nota.status !== 'AUTORIZADA' || !nota.protocolo) {
    return { autorizado: false, cStat: '', xMotivo: 'Só uma nota autorizada pela SEFAZ pode receber carta de correção.' }
  }
  const produtores = loadCadastro<ProdutorCadastro>(CAD_PRODUTORES_KEY, produtoresIniciais)
  const produtor = produtores.find((item) => item.id === nota.produtorId)
  if (!produtor?.certificadoPfx || !produtor.certificadoSenha) {
    return { autorizado: false, cStat: '', xMotivo: 'Cadastre o certificado A1 e a senha do produtor em Produtores antes de corrigir a nota.' }
  }
  try {
    const resposta = await fetch('/api/nfe/carta-correcao', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        certificadoPfx: produtor.certificadoPfx,
        certificadoSenha: produtor.certificadoSenha,
        chave: nota.chaveAcesso,
        documento: produtor.documento,
        correcao,
        sequencia,
        ambiente: ambienteDe(nota.ambiente),
      }),
    })
    let retorno: RetornoSefaz
    try {
      retorno = (await resposta.json()) as RetornoSefaz
    } catch {
      return {
        autorizado: false,
        cStat: '',
        xMotivo: await mensagemErroResposta(resposta, 'A carta de correção não devolveu uma resposta da SEFAZ.'),
      }
    }
    if (!resposta.ok) {
      const motivo =
        mensagemDePayload(retorno) ||
        (await mensagemErroResposta(resposta, 'Não foi possível enviar a carta de correção.'))
      return { autorizado: false, cStat: String(retorno?.cStat || ''), xMotivo: motivo }
    }
    if (!retorno || typeof retorno.xMotivo !== 'string') {
      const motivo = mensagemDePayload(retorno)
      return {
        autorizado: false,
        cStat: String((retorno as RetornoSefaz | undefined)?.cStat || ''),
        xMotivo: motivo || 'A carta de correção não devolveu uma resposta da SEFAZ.',
      }
    }
    return retorno
  } catch (erro) {
    return {
      autorizado: false,
      cStat: '',
      xMotivo: mensagemErroCatch(erro, 'Não foi possível falar com o serviço de carta de correção.'),
    }
  }
}

function mensagemCarta(numero: number, retorno: RetornoSefaz, ambiente?: string) {
  if (retorno.cStat === '135' && retorno.protocolo) return `Carta de correção da nota ${numero} registrada em ${nomeAmbiente(ambienteDe(ambiente))}. Protocolo ${retorno.protocolo}.`
  const codigo = retorno.cStat ? `${retorno.cStat} ` : ''
  return `SEFAZ não registrou a carta de correção da nota ${numero}: ${codigo}${retorno.xMotivo}`
}

function limparCorrecao(valor: string) {
  return valor.normalize('NFC').replace(/[^\u0020-\u00FF]/g, ' ').replace(/[\u0000-\u001F\u007F-\u009F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 1000).trim()
}
