'use client'

import { useState } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { ambienteDe, nomeAmbiente } from '@/lib/ambiente'
import { InputDataBR } from '@/components/padrao'
import { BuscaMunicipio } from './busca-municipio'
import { aplicarEventoManifesto, eventoManifestoConcluido, gravarManifestoNasNotas, mensagemEventoManifesto, transmitirEventoManifesto } from './evento-manifesto'
import type { NotaFiscalEmitida } from './types'

export function EncerrarManifestoDialog({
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
      <DialogContent className="sm:max-w-md">
        {nota?.manifesto && (
          <Formulario
            key={`${nota.id}-${nota.manifesto.chave}`}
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
  const [cidade, setCidade] = useState(nota.manifesto?.rascunho?.cidadeDestino || '')
  const [data, setData] = useState(hojeBelem())
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')

  async function encerrar() {
    if (enviando) return
    const barra = cidade.lastIndexOf('|')
    const municipio = barra >= 0 ? cidade.slice(0, barra) : ''
    const uf = barra >= 0 ? cidade.slice(barra + 1) : ''
    if (!municipio || !uf) {
      setErro('Informe o município onde o manifesto foi encerrado.')
      return
    }
    if (!data) {
      setErro('Informe a data do encerramento.')
      return
    }
    if (data > hojeBelem()) {
      setErro('A data do encerramento não pode ser futura.')
      return
    }
    setErro('')
    setEnviando(true)
    const retorno = await transmitirEventoManifesto(nota, 'encerrar', { municipio, uf, data })
    if (nota.manifesto) gravarManifestoNasNotas(nota, aplicarEventoManifesto(nota.manifesto, 'encerrar', retorno))
    setEnviando(false)
    onConcluido(mensagemEventoManifesto('encerrar', retorno, ambienteDe(nota.manifesto?.ambiente || nota.ambiente)), !eventoManifestoConcluido('encerrar', retorno))
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Encerrar MDFe</DialogTitle>
        <DialogDescription>O encerramento é enviado à SEFAZ de {nomeAmbiente(ambienteDe(nota.manifesto?.ambiente || nota.ambiente))} e libera o veículo para outro manifesto.</DialogDescription>
      </DialogHeader>
      <div className="mt-2">
        <BuscaMunicipio label="Município do encerramento" value={cidade} onChange={setCidade} disabled={enviando} />
      </div>
      <label className="mt-4 block text-sm font-semibold">
        Data do encerramento<span className="text-destructive"> *</span>
        <InputDataBR value={data} onChange={setData} disabled={enviando} className="mt-1.5" />
      </label>
      {erro && <p className="mt-3 text-sm text-[#8a1f15]">{erro}</p>}
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" onClick={onCancel} disabled={enviando} className="h-11 rounded-lg px-4 text-sm font-semibold text-[#2b2f2d] hover:bg-[#f5f7f6] disabled:opacity-50">Fechar</button>
        <button type="button" onClick={() => void encerrar()} disabled={enviando} className="h-11 rounded-lg bg-primary px-4 text-sm font-bold text-white hover:bg-primary-hover disabled:opacity-50">{enviando ? 'Encerrando...' : 'Encerrar'}</button>
      </div>
    </>
  )
}

function hojeBelem() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Belem', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
}
