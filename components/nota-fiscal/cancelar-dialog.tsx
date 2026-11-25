'use client'

import { useState } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'

export function CancelarDialog({
  open,
  titulo,
  descricao,
  onOpenChange,
  onConfirmar,
}: {
  open: boolean
  titulo: string
  descricao: string
  onOpenChange: (aberto: boolean) => void
  onConfirmar: (justificativa: string) => Promise<void> | void
}) {
  const [texto, setTexto] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')
  const justificativa = texto.replace(/\s+/g, ' ').trim()

  async function enviar() {
    if (justificativa.length < 15) {
      setErro('A justificativa precisa ter pelo menos 15 caracteres.')
      return
    }
    setErro('')
    setEnviando(true)
    try {
      await onConfirmar(justificativa)
      setTexto('')
      onOpenChange(false)
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : 'Não foi possível cancelar.')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(aberto) => {
        if (!aberto) {
          setTexto('')
          setErro('')
        }
        onOpenChange(aberto)
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          <DialogDescription>{descricao}</DialogDescription>
        </DialogHeader>
        <label className="mt-2 block text-sm font-semibold text-[#2b2f2d]">
          Justificativa <span className="text-[#d93025]">*</span>
          <textarea
            value={texto}
            onChange={(event) => setTexto(event.target.value)}
            rows={4}
            maxLength={255}
            placeholder="Descreva o motivo do cancelamento (mínimo 15 caracteres)"
            className="mt-1.5 w-full rounded-lg border border-[#e4e6e4] px-3 py-2 text-sm font-normal outline-none focus:border-[#1fa34a] focus:ring-2 focus:ring-[#1fa34a]/20"
          />
        </label>
        <p className="mt-1 text-xs text-[#8b928e]">{justificativa.length}/255</p>
        {erro ? <p className="mt-2 rounded-lg bg-[#fdeceb] px-3 py-2 text-sm font-medium text-[#8a1f15]">{erro}</p> : null}
        <div className="mt-4 flex justify-end gap-3">
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)} disabled={enviando}>
            Voltar
          </Button>
          <Button type="button" onClick={() => void enviar()} disabled={enviando}>
            {enviando ? 'Transmitindo…' : 'Cancelar na SEFAZ'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
