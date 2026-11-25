'use client'

import { useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { formatBRL } from '@/lib/invoices'
import { lerItem } from '@/lib/sessao'

const emailValido = (valor: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor.trim())

export function EnviarEmailDialog({
  open,
  notaId,
  numero,
  valor,
  onOpenChange,
  onEnviar,
}: {
  open: boolean
  notaId: string
  numero: string
  valor: number
  onOpenChange: (open: boolean) => void
  onEnviar: (emails: string[]) => Promise<string | null>
}) {
  const [emails, setEmails] = useState<string[]>([''])
  const [erro, setErro] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  useEffect(() => {
    if (!open) return
    const atuais = JSON.parse(lerItem('emails_notas') || '{}') as Record<string, string[]>
    const salvos = atuais[notaId]
    void (async () => {
      const { carregarContador } = await import('@/lib/contador')
      const contador = (await carregarContador()).email
      setEmails(salvos && salvos.length > 0 ? salvos : [contador || ''])
    })()
    setErro(null)
    setEnviando(false)
  }, [open, notaId])

  async function enviar() {
    const preenchidos = emails.map((item) => item.trim()).filter(Boolean)
    if (preenchidos.length === 0 || preenchidos.some((item) => !emailValido(item))) {
      setErro('Informe um e-mail válido.')
      return
    }
    setEnviando(true)
    const falha = await onEnviar(preenchidos)
    setEnviando(false)
    if (falha) setErro(falha)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="p-6 sm:max-w-xl">
        <DialogTitle className="pr-8">Enviar por e-mail</DialogTitle>
        <p className="mt-3 text-sm font-semibold text-foreground">
          Número: {numero} <span className="ml-3">Valor: {formatBRL(valor)}</span>
        </p>
        <p className="mt-2 text-sm text-[#5b625f]">O XML e o PDF seguem em anexo.</p>

        <div className="mt-4 rounded-xl border border-[#e4e6e4] p-4">
          <div className="flex flex-col gap-3">
            {emails.map((email, index) => (
              <div key={index} className="flex items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#eceeed] text-sm font-semibold text-[#3c4240]">
                  {index + 1}
                </span>
                <Input
                  type="email"
                  value={email}
                  placeholder="Informe o e-mail"
                  aria-label={`E-mail ${index + 1}`}
                  className="border-primary"
                  onChange={(event) => {
                    const valorCampo = event.target.value
                    setEmails((atual) => atual.map((item, posicao) => (posicao === index ? valorCampo : item)))
                    setErro(null)
                  }}
                />
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setEmails((atual) => [...atual, ''])}
            className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#eceeed] text-sm font-semibold text-[#5b625f] hover:bg-[#e3e6e4]"
          >
            <Plus className="size-4" />
            Adicionar outro e-mail
          </button>
          {erro && <p className="mt-2 text-sm font-medium text-destructive">{erro}</p>}
        </div>

        <div className="mt-5 flex justify-end gap-3">
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)} disabled={enviando}>
            Cancelar
          </Button>
          <Button type="button" onClick={() => void enviar()} disabled={enviando}>
            {enviando ? 'Enviando...' : 'Enviar'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
