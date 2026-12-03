/** Download / compartilhar / imprimir arquivos no navegador e no app mobile. */

export function ehClienteMobile() {
  if (typeof window === 'undefined') return false
  return (
    window.matchMedia('(max-width: 639px)').matches ||
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '')
  )
}

function comoArquivo(dado: Blob | File, nome: string, tipo?: string): File {
  if (dado instanceof File) return dado
  return new File([dado], nome, { type: tipo || dado.type || 'application/octet-stream' })
}

async function arquivoDeUrl(url: string, nome: string, tipo = 'application/pdf'): Promise<File> {
  const resposta = await fetch(url)
  if (!resposta.ok) throw new Error('Não consegui ler o arquivo para baixar.')
  const blob = await resposta.blob()
  return new File([blob], nome, { type: blob.type || tipo })
}

/** Preferência mobile: Web Share (Salvar em Arquivos / Imprimir / WhatsApp). Senão, <a download>. */
export async function baixarOuCompartilhar(
  arquivos: Array<Blob | File>,
  nomes: string[],
  titulo?: string,
): Promise<'compartilhado' | 'baixado' | 'cancelado'> {
  const lista = arquivos.map((item, index) =>
    comoArquivo(item, nomes[index] || `arquivo-${index + 1}`, item.type),
  )
  if (lista.length === 0) return 'cancelado'

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    const tituloShare = titulo || lista[0]!.name
    const tentarShare = async (files: File[]) => {
      const payload = { files, title: tituloShare }
      if (navigator.canShare && !navigator.canShare(payload)) return false
      try {
        await navigator.share(payload)
        return true
      } catch (erro) {
        if (erro instanceof DOMException && erro.name === 'AbortError') throw erro
        return false
      }
    }
    try {
      if (await tentarShare(lista)) return 'compartilhado'
      // iOS costuma aceitar PDF e rejeitar XML no mesmo share — manda o PDF e baixa o resto.
      if (ehClienteMobile()) {
        const pdfs = lista.filter((f) => f.type.includes('pdf') || f.name.toLowerCase().endsWith('.pdf'))
        const outros = lista.filter((f) => !pdfs.includes(f))
        if (pdfs.length > 0 && (await tentarShare(pdfs))) {
          for (const outro of outros) await baixarComAnchor(outro, outro.name)
          return 'compartilhado'
        }
      }
    } catch (erro) {
      if (erro instanceof DOMException && erro.name === 'AbortError') return 'cancelado'
    }
  }

  for (const arquivo of lista) {
    await baixarComAnchor(arquivo, arquivo.name)
  }
  return 'baixado'
}

export async function baixarOuCompartilharUrl(
  url: string,
  nome: string,
  titulo?: string,
): Promise<'compartilhado' | 'baixado' | 'cancelado'> {
  const arquivo = await arquivoDeUrl(url, nome)
  return baixarOuCompartilhar([arquivo], [nome], titulo)
}

function baixarComAnchor(arquivo: Blob | File, nome: string): Promise<void> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(arquivo)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = nome
    anchor.rel = 'noopener'
    anchor.style.display = 'none'
    document.body.appendChild(anchor)
    anchor.click()
    // Em iOS/Android o download é assíncrono — não revogar na hora.
    window.setTimeout(() => {
      URL.revokeObjectURL(url)
      anchor.remove()
      resolve()
    }, 2_500)
  })
}

/**
 * Impressão: no desktop tenta o iframe; no app abre o PDF (Share / nova aba),
 * porque contentWindow.print() em blob: costuma falhar no WebView/Safari.
 */
export async function imprimirPdf(opcoes: {
  url: string
  nomeArquivo: string
  frame?: HTMLIFrameElement | null
}): Promise<'imprimiu' | 'abriu' | 'compartilhou' | 'cancelado'> {
  const { url, nomeArquivo, frame } = opcoes

  if (!ehClienteMobile()) {
    try {
      const janela = frame?.contentWindow
      if (janela) {
        janela.focus()
        janela.print()
        return 'imprimiu'
      }
    } catch {
      /* fallback abaixo */
    }
  }

  // Mobile / fallback: share do PDF (opção Imprimir do sistema) ou abrir em nova aba.
  if (ehClienteMobile() && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const arquivo = await arquivoDeUrl(url, nomeArquivo.endsWith('.pdf') ? nomeArquivo : `${nomeArquivo}.pdf`)
      const payload = { files: [arquivo], title: arquivo.name }
      if (!navigator.canShare || navigator.canShare(payload)) {
        await navigator.share(payload)
        return 'compartilhou'
      }
    } catch (erro) {
      if (erro instanceof DOMException && erro.name === 'AbortError') return 'cancelado'
    }
  }

  const aberta = window.open(url, '_blank', 'noopener,noreferrer')
  if (aberta) {
    window.setTimeout(() => {
      try {
        aberta.focus()
        aberta.print()
      } catch {
        /* usuário imprime pela UI do visualizador */
      }
    }, 800)
    return 'abriu'
  }

  // Popup bloqueado: navega via <a target=_blank>
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.target = '_blank'
  anchor.rel = 'noopener noreferrer'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  return 'abriu'
}
