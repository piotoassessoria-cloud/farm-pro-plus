'use client'

import { useEffect, useRef, useState } from 'react'
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist'
// Importa o worker na thread principal (fake worker) — Workers de módulo
// ficam pendurados em alguns Chromium embutidos e deixam a tela preta.
import 'pdfjs-dist/build/pdf.worker.min.mjs'
import { cn } from '@/lib/utils'
import { mensagemErroResposta } from '@/lib/api-cliente'

GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs'

export function PdfPreview({
  url,
  title,
  className = 'h-[min(70vh,680px)]',
}: {
  url: string
  title: string
  className?: string
}) {
  const hostRef = useRef<HTMLDivElement>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [carregando, setCarregando] = useState(true)

  useEffect(() => {
    let cancelado = false
    const host = hostRef.current
    if (!host) return

    host.replaceChildren()
    setErro(null)
    setCarregando(true)

    void (async () => {
      try {
        const resposta = await fetch(url)
        if (!resposta.ok) {
          throw new Error(await mensagemErroResposta(resposta, 'Não consegui ler o arquivo PDF.'))
        }
        const data = new Uint8Array(await resposta.arrayBuffer())
        const pdf = await getDocument({ data }).promise
        if (cancelado) {
          await pdf.destroy()
          return
        }

        const largura = Math.max(320, host.clientWidth || 800)
        for (let pagina = 1; pagina <= pdf.numPages; pagina += 1) {
          const page = await pdf.getPage(pagina)
          if (cancelado) {
            page.cleanup()
            await pdf.destroy()
            return
          }
          const viewportBase = page.getViewport({ scale: 1 })
          const scale = largura / viewportBase.width
          const viewport = page.getViewport({ scale })
          const canvas = document.createElement('canvas')
          canvas.width = Math.floor(viewport.width)
          canvas.height = Math.floor(viewport.height)
          canvas.className = 'mx-auto block w-full max-w-full bg-white shadow-sm'
          canvas.setAttribute('aria-label', `${title} — página ${pagina}`)
          const contexto = canvas.getContext('2d')
          if (!contexto) throw new Error('Canvas indisponível neste navegador.')
          host.appendChild(canvas)
          await page.render({ canvasContext: contexto, viewport }).promise
          page.cleanup()
        }
        await pdf.destroy()
        if (!cancelado) setCarregando(false)
      } catch (falha) {
        if (cancelado) return
        setCarregando(false)
        setErro(falha instanceof Error ? falha.message : 'Não foi possível exibir o PDF.')
      }
    })()

    return () => {
      cancelado = true
      host.replaceChildren()
    }
  }, [url, title])

  return (
    <div className={cn('relative overflow-auto rounded-md bg-[#e8eae9]', className)}>
      {carregando && !erro ? (
        <p className="absolute inset-x-0 top-8 z-10 text-center text-sm font-medium text-[#5b625f]">Carregando PDF…</p>
      ) : null}
      {erro ? (
        <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
          <p className="text-sm font-medium text-[#8a1f15]">{erro}</p>
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className="rounded-lg bg-[#1fa34a] px-4 py-2 text-sm font-bold text-white"
          >
            Abrir PDF em nova aba
          </a>
        </div>
      ) : (
        <div ref={hostRef} className="flex min-h-full flex-col gap-3 p-3" />
      )}
    </div>
  )
}
