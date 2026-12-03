'use client'

import { useEffect, useState } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { mensagemDePayload, mensagemErroCatch, mensagemErroResposta } from '@/lib/api-cliente'
import { ambienteDe, carregarAmbiente, lerAmbiente, nomeAmbiente, type Ambiente } from '@/lib/ambiente'
import { rotuloManifestacao } from '@/lib/nfe/manifestacao-rotulos'
import type { RetornoSefaz, TipoManifestacaoDestinatario } from '@/lib/nfe/tipos'
import { gravarManifestacaoContra } from '@/lib/notas-contra'
import {
  CAD_PRODUTORES_KEY,
  loadCadastro,
  produtoresIniciais,
  type ProdutorCadastro,
} from './types'

const OPCOES: { id: TipoManifestacaoDestinatario; ajuda: string }[] = [
  { id: 'ciencia', ajuda: 'Registra que o destinatário tomou ciência da NF-e. Não confirma a operação.' },
  { id: 'confirmacao', ajuda: 'Confirma que a operação descrita na nota ocorreu.' },
  { id: 'desconhecimento', ajuda: 'Informa que o destinatário desconhece a operação.' },
  { id: 'nao_realizada', ajuda: 'A operação não foi realizada. Exige justificativa.' },
]

export function ManifestacaoDialog({
  open,
  chave,
  numero,
  produtorId,
  onOpenChange,
  onConcluido,
}: {
  open: boolean
  chave: string
  numero: string
  produtorId: string
  onOpenChange: (aberto: boolean) => void
  onConcluido: (texto: string, erro: boolean) => void
}) {
  const [tipo, setTipo] = useState<TipoManifestacaoDestinatario>('ciencia')
  const [justificativa, setJustificativa] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')
  const [ambiente, setAmbiente] = useState<Ambiente>(() => lerAmbiente())

  useEffect(() => {
    if (!open) return
    void carregarAmbiente().then(setAmbiente)
  }, [open])

  async function transmitir() {
    const textoJust = justificativa.replace(/\s+/g, ' ').trim()
    if (tipo === 'nao_realizada' && textoJust.length < 15) {
      setErro('A justificativa precisa ter pelo menos 15 caracteres.')
      return
    }
    setErro('')
    setEnviando(true)
    const retorno = await enviarManifestacao({ chave, produtorId, tipo, justificativa: textoJust })
    setEnviando(false)
    if (!(retorno.cStat === '135' || retorno.cStat === '136' || retorno.autorizado)) {
      setErro(mensagemManifestacao(numero, tipo, retorno))
      return
    }
    gravarManifestacaoContra(chave, {
      tipo,
      protocolo: retorno.protocolo,
      dhEvento: retorno.dhRecbto,
      cStat: retorno.cStat,
      xml: retorno.xml,
      justificativa: tipo === 'nao_realizada' ? textoJust : undefined,
    })
    let texto = mensagemManifestacao(numero, tipo, retorno)
    if (retorno.xmlBaixado) texto += ' XML completo baixado e liberado para Compras/Estoque.'
    onConcluido(texto, false)
    onOpenChange(false)
    setJustificativa('')
    setTipo('ciencia')
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Manifestação do destinatário</DialogTitle>
          <DialogDescription>
            Nota {numero}. O evento segue para o Ambiente Nacional ({nomeAmbiente(ambiente)}).
          </DialogDescription>
        </DialogHeader>
        <div className="mt-2 flex flex-col gap-2">
          {OPCOES.map((opcao) => (
            <label
              key={opcao.id}
              className={`flex cursor-pointer flex-col rounded-lg border px-3 py-2 text-sm ${
                tipo === opcao.id ? 'border-[#1fa34a] bg-[#e8f7ee]' : 'border-[#e4e6e4]'
              }`}
            >
              <span className="flex items-center gap-2 font-semibold text-[#2b2f2d]">
                <input
                  type="radio"
                  name="manifestacao"
                  checked={tipo === opcao.id}
                  onChange={() => setTipo(opcao.id)}
                />
                {rotuloManifestacao(opcao.id)}
              </span>
              <span className="mt-1 pl-6 text-xs font-normal text-[#5b625f]">{opcao.ajuda}</span>
            </label>
          ))}
        </div>
        {tipo === 'nao_realizada' ? (
          <label className="mt-3 block text-sm font-semibold text-[#2b2f2d]">
            Justificativa <span className="text-[#d93025]">*</span>
            <textarea
              value={justificativa}
              onChange={(event) => setJustificativa(event.target.value)}
              rows={3}
              maxLength={255}
              className="mt-1.5 w-full rounded-lg border border-[#e4e6e4] px-3 py-2 text-sm font-normal outline-none focus:border-[#1fa34a]"
            />
          </label>
        ) : null}
        {erro ? <p className="mt-3 rounded-lg bg-[#fdeceb] px-3 py-2 text-sm font-medium text-[#8a1f15]">{erro}</p> : null}
        <div className="mt-4 flex justify-end gap-3">
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)} disabled={enviando}>
            Voltar
          </Button>
          <Button type="button" onClick={() => void transmitir()} disabled={enviando}>
            {enviando ? 'Transmitindo…' : 'Manifestar na SEFAZ'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

async function enviarManifestacao({
  chave,
  produtorId,
  tipo,
  justificativa,
}: {
  chave: string
  produtorId: string
  tipo: TipoManifestacaoDestinatario
  justificativa: string
}): Promise<RetornoSefaz> {
  const produtores = loadCadastro<ProdutorCadastro>(CAD_PRODUTORES_KEY, produtoresIniciais)
  const produtor = produtores.find((item) => item.id === produtorId)
  if (!produtor?.certificadoPfx || !produtor.certificadoSenha) {
    return { autorizado: false, cStat: '', xMotivo: 'Cadastre o certificado A1 e a senha do produtor em Produtores.' }
  }
  try {
    const resposta = await fetch('/api/sefaz/manifestar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        certificadoPfx: produtor.certificadoPfx,
        certificadoSenha: produtor.certificadoSenha,
        documento: produtor.documento,
        chave,
        tipo,
        justificativa: tipo === 'nao_realizada' ? justificativa : undefined,
        ambiente: ambienteDe(await carregarAmbiente()),
        produtorId,
        baixarXml: tipo === 'ciencia' || tipo === 'confirmacao',
      }),
    })
    let retorno: RetornoSefaz & { xmlBaixado?: boolean }
    try {
      retorno = (await resposta.json()) as RetornoSefaz & { xmlBaixado?: boolean }
    } catch {
      return {
        autorizado: false,
        cStat: '',
        xMotivo: await mensagemErroResposta(resposta, 'A manifestação não devolveu uma resposta da SEFAZ.'),
      }
    }
    if (!resposta.ok) {
      const motivo =
        mensagemDePayload(retorno) ||
        (await mensagemErroResposta(resposta, 'Não foi possível manifestar na SEFAZ.'))
      return { autorizado: false, cStat: String(retorno?.cStat || ''), xMotivo: motivo }
    }
    if (!retorno || typeof retorno.xMotivo !== 'string') {
      const motivo = mensagemDePayload(retorno)
      return {
        autorizado: false,
        cStat: String((retorno as RetornoSefaz | undefined)?.cStat || ''),
        xMotivo: motivo || 'A manifestação não devolveu uma resposta da SEFAZ.',
      }
    }
    return retorno
  } catch (erro) {
    return {
      autorizado: false,
      cStat: '',
      xMotivo: mensagemErroCatch(erro, 'Não foi possível falar com o serviço de manifestação.'),
    }
  }
}

function mensagemManifestacao(numero: string, tipo: TipoManifestacaoDestinatario, retorno: RetornoSefaz): string {
  if (retorno.cStat === '135' || retorno.cStat === '136' || retorno.autorizado) {
    const protocolo = retorno.protocolo ? ` Protocolo ${retorno.protocolo}.` : ''
    return `${rotuloManifestacao(tipo)} da nota ${numero} registrada.${protocolo}`
  }
  const codigo = retorno.cStat ? `${retorno.cStat} ` : ''
  return `SEFAZ não registrou a manifestação: ${codigo}${retorno.xMotivo}`
}
