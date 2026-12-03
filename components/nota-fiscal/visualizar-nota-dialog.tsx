'use client'

import { useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { baixarOuCompartilharUrl, imprimirPdf } from '@/lib/arquivo-cliente'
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
  onBaixarPacote?: () => void | Promise<void>
}) {
  const frameRef = useRef<HTMLIFrameElement>(null)
  const [ocupado, setOcupado] = useState(false)
  const pronto = Boolean(pdfUrl) && !ocupado
  const nomePdf = nomeArquivo.toLowerCase().endsWith('.pdf') ? nomeArquivo : `DANFE-${nomeArquivo}.pdf`

  async function imprimir() {
    if (!pdfUrl || ocupado) return
    setOcupado(true)
    try {
      await imprimirPdf({ url: pdfUrl, nomeArquivo: nomePdf, frame: frameRef.current })
    } finally {
      setOcupado(false)
    }
  }

  async function baixar() {
    if (!pdfUrl || ocupado) return
    setOcupado(true)
    try {
      if (onBaixarPacote) {
        await onBaixarPacote()
        return
      }
      await baixarOuCompartilharUrl(pdfUrl, nomePdf, nomePdf)
    } finally {
      setOcupado(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[96dvh] w-full flex-col gap-3 overflow-hidden p-4 sm:max-w-6xl sm:p-5">
        <div className="flex shrink-0 items-center gap-3 pr-8">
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
            className="min-h-0 w-full flex-1 rounded-md border border-[#d5d8d6] bg-[#525659] h-[min(52dvh,740px)] sm:h-[min(72vh,740px)]"
          />
        ) : (
          <div className="flex h-[min(52dvh,740px)] flex-1 flex-col items-center justify-center gap-2 rounded-md bg-[#e8eae9] text-sm text-[#5b625f] sm:h-[min(72vh,740px)]">
            <Loader2 className="size-5 animate-spin text-[#1fa34a]" aria-hidden="true" />
            Gerando o DANFE…
          </div>
        )}
        {aviso && <p className="w-full shrink-0 rounded-lg bg-[#fdeceb] px-3 py-2 text-sm font-medium text-[#8a1f15]">{aviso}</p>}
        {permitirEmissao ? (
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 pb-[max(0.25rem,env(safe-area-inset-bottom))]">
            <Button type="button" variant="secondary" disabled={!pronto} onClick={() => void imprimir()}>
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
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 pb-[max(0.25rem,env(safe-area-inset-bottom))] sm:gap-3">
            {onEnviarEmail ? (
              <button
                type="button"
                className="px-2 text-sm font-semibold text-[#1d201f] disabled:opacity-40"
                disabled={!pronto}
                onClick={onEnviarEmail}
              >
                Enviar por e-mail
              </button>
            ) : null}
            {onBaixarPacote ? (
              <Button type="button" variant="secondary" disabled={!pronto} onClick={() => void baixar()}>
                {ocupado ? <Loader2 className="size-4 animate-spin" /> : 'Baixar XML - PDF'}
              </Button>
            ) : (
              <Button type="button" variant="secondary" disabled={!pronto} onClick={() => void baixar()}>
                {ocupado ? <Loader2 className="size-4 animate-spin" /> : 'Baixar PDF'}
              </Button>
            )}
            <Button type="button" disabled={!pronto} onClick={() => void imprimir()}>
              {ocupado ? <Loader2 className="size-4 animate-spin" /> : 'Imprimir nota'}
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
