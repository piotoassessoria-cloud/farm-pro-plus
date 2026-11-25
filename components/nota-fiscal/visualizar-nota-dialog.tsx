'use client'

import { useRef } from 'react'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'

export function VisualizarNotaDialog({
  open,
  pdfUrl,
  nomeArquivo,
  emitindo,
  aviso,
  titulo = 'Visualizar nota',
  selo,
  permitirEmissao = true,
  onOpenChange,
  onEmitir,
  onEnviarEmail,
  onBaixarPacote,
}: {
  open: boolean
  pdfUrl: string | null
  nomeArquivo: string
  emitindo: boolean
  aviso?: string | null
  titulo?: string
  selo?: string | null
  permitirEmissao?: boolean
  onOpenChange: (open: boolean) => void
  onEmitir: () => void
  onEnviarEmail?: () => void
  onBaixarPacote?: () => void
}) {
  const frameRef = useRef<HTMLIFrameElement>(null)
  const pronto = Boolean(pdfUrl)

  function imprimir() {
    const janela = frameRef.current?.contentWindow
    if (!janela) return
    janela.focus()
    janela.print()
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[94vh] w-full flex-col gap-3 p-5 sm:max-w-6xl">
        <div className="flex items-center gap-3 pr-8">
          <DialogTitle>{titulo}</DialogTitle>
          {selo ? (
            <span className="rounded-full bg-[#e5f6ea] px-2.5 py-0.5 text-xs font-semibold text-[#1c8c45]">{selo}</span>
          ) : null}
        </div>
        {pdfUrl ? (
          <iframe
            ref={frameRef}
            title={`DANFE ${nomeArquivo}`}
            src={pdfUrl}
            className="h-[min(72vh,740px)] w-full rounded-md border border-[#d5d8d6] bg-[#525659]"
          />
        ) : (
          <div className="flex h-[min(72vh,740px)] flex-col items-center justify-center gap-2 rounded-md bg-[#e8eae9] text-sm text-[#5b625f]">
            <Loader2 className="size-5 animate-spin text-[#1fa34a]" aria-hidden="true" />
            Gerando o DANFE…
          </div>
        )}
        {aviso && <p className="w-full rounded-lg bg-[#fdeceb] px-3 py-2 text-sm font-medium text-[#8a1f15]">{aviso}</p>}
        {permitirEmissao ? (
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button type="button" variant="secondary" disabled={!pronto} onClick={imprimir}>
              Imprimir nota
            </Button>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Editar nota
            </Button>
            <Button type="button" onClick={onEmitir} disabled={emitindo || !pronto}>
              {emitindo ? <Loader2 className="size-4 animate-spin" /> : 'Emitir nota'}
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-end gap-3">
            {onEnviarEmail ? (
              <button type="button" className="px-2 text-sm font-semibold text-[#1d201f] disabled:opacity-40" disabled={!pronto} onClick={onEnviarEmail}>
                Enviar por e-mail
              </button>
            ) : null}
            {onBaixarPacote ? (
              <Button type="button" variant="secondary" disabled={!pronto} onClick={onBaixarPacote}>
                Baixar XML - PDF
              </Button>
            ) : null}
            <Button type="button" disabled={!pronto} onClick={imprimir}>
              Imprimir nota
            </Button>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Fechar
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
