'use client'

import { useRef, useState } from 'react'
import { FileText, X } from 'lucide-react'
import { mensagemDePayload, mensagemErroResposta } from '@/lib/api-cliente'
import { cn } from '@/lib/utils'

type MetaDocumentos = {
  titulo: string
  dataEmissao?: string
  veiculoId?: string
  categoria?: string
  subcategoria?: string
}

type PastaArquivo = 'danfe' | 'cnh' | 'crlv' | 'comprovantes' | 'outros'

export function listaArquivosValor(valor: string | string[] | null | undefined): string[] {
  if (valor == null || valor === '') return []
  if (Array.isArray(valor)) return valor.map((p) => String(p || '').trim()).filter(Boolean)
  const texto = String(valor).trim()
  if (!texto) return []
  try {
    const parsed = JSON.parse(texto) as unknown
    if (Array.isArray(parsed)) {
      return parsed.map((p) => String(p || '').trim()).filter(Boolean)
    }
  } catch {
    /* caminho único legado */
  }
  return [texto]
}

type MultiProps = {
  label: string
  pasta: PastaArquivo
  values: string[]
  onChange: (caminhos: string[]) => void
  botaoTexto?: string
  /** Quando definido, grava em Documentos (Financeiro/Comprovantes). */
  metaDocumentos?: () => MetaDocumentos
  className?: string
  /** Campo em largura total do grid (2 colunas). */
  fullWidth?: boolean
  /** Padrão: vários arquivos. Use false só em docs únicos (CNH, CRLV…). */
  multiple?: boolean
}

/**
 * Anexo padronizado (multi): mesmo layout em qualquer categoria —
 * lista de arquivos + botão laranja h-10 + hint opcional.
 */
export function ArquivoLocalMultiField({
  label,
  pasta,
  values,
  onChange,
  botaoTexto = 'Anexar arquivo',
  metaDocumentos,
  className,
  fullWidth = false,
  multiple = true,
}: MultiProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')
  const lista = Array.isArray(values) ? values.filter(Boolean) : []

  async function uploadUm(file: File): Promise<string> {
    if (metaDocumentos) {
      const meta = metaDocumentos()
      const body = new FormData()
      body.set('arquivo', file)
      body.set('titulo', meta.titulo || file.name)
      body.set('categoria', meta.categoria || 'COMPROVANTES')
      body.set('subcategoria', meta.subcategoria || 'Comprovantes')
      if (meta.dataEmissao) body.set('dataEmissao', meta.dataEmissao)
      if (meta.veiculoId) body.set('veiculoId', meta.veiculoId)
      const res = await fetch('/api/documentos/upload', { method: 'POST', body })
      const dado = (await res.json()) as {
        ok?: boolean
        erro?: string
        documento?: { caminhoArquivo?: string; titulo?: string }
      }
      if (!res.ok || dado.ok === false || !dado.documento?.caminhoArquivo) {
        throw new Error(
          mensagemDePayload(dado) || (await mensagemErroResposta(res, 'Falha ao gravar em Documentos.')),
        )
      }
      return dado.documento.caminhoArquivo
    }

    const body = new FormData()
    body.set('pasta', pasta)
    body.set('arquivo', file)
    const res = await fetch('/api/transportes/arquivos', { method: 'POST', body })
    const dado = (await res.json()) as { ok?: boolean; caminho?: string; erro?: string }
    if (!res.ok || dado.ok === false || !dado.caminho) {
      throw new Error(mensagemDePayload(dado) || (await mensagemErroResposta(res, 'Falha no upload.')))
    }
    return dado.caminho
  }

  async function onFiles(files: FileList | null) {
    if (!files?.length) return
    setErro('')
    setEnviando(true)
    const selecionados = multiple ? Array.from(files) : [files[0]]
    const novos: string[] = []
    try {
      for (const file of selecionados) {
        novos.push(await uploadUm(file))
      }
      onChange(multiple ? [...lista, ...novos] : novos)
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha no upload.')
    } finally {
      setEnviando(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  function remover(idx: number) {
    onChange(lista.filter((_, i) => i !== idx))
  }

  return (
    <div className={cn('block', fullWidth && 'md:col-span-2', className)}>
      <span className="text-sm font-semibold">{label}</span>
      <div className="mt-1.5 space-y-2">
        {lista.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum arquivo</p>
        ) : (
          <ul className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50/80 p-2">
            {lista.map((caminho, idx) => {
              const nome = caminho.split('/').pop() || caminho
              return (
                <li key={`${caminho}-${idx}`} className="flex items-center gap-2 text-sm">
                  <FileText className="size-4 shrink-0 text-slate-500" aria-hidden />
                  <a
                    href={caminho}
                    target="_blank"
                    rel="noreferrer"
                    className="min-w-0 flex-1 truncate font-medium text-primary hover:underline"
                    title={nome}
                  >
                    {nome}
                  </a>
                  <button
                    type="button"
                    className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-200 hover:text-slate-800"
                    aria-label={`Remover ${nome}`}
                    onClick={() => remover(idx)}
                  >
                    <X className="size-4" />
                  </button>
                </li>
              )
            })}
          </ul>
        )}
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.png,.jpg,.jpeg,.webp"
          multiple={multiple}
          disabled={enviando}
          className="sr-only"
          onChange={(e) => void onFiles(e.target.files)}
        />
        <button
          type="button"
          disabled={enviando}
          className="inline-flex h-10 w-full items-center justify-center rounded-lg bg-primary px-3 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-60 sm:w-auto sm:min-w-[11rem]"
          onClick={() => inputRef.current?.click()}
        >
          {enviando ? 'Enviando…' : botaoTexto}
        </button>
      </div>
      {metaDocumentos ? (
        <p className="mt-1 text-xs text-muted-foreground">
          Salvo em Documentos → Financeiro → Comprovantes
          {multiple ? '. Pode anexar vários arquivos.' : '.'}
        </p>
      ) : multiple ? (
        <p className="mt-1 text-xs text-muted-foreground">Pode anexar vários arquivos (PDF ou imagem).</p>
      ) : (
        <p className="mt-1 text-xs text-muted-foreground">PDF ou imagem.</p>
      )}
      {erro ? <p className="mt-1 text-xs text-destructive">{erro}</p> : null}
    </div>
  )
}

type SingleProps = {
  label: string
  pasta: PastaArquivo
  value: string
  onChange: (caminho: string) => void
  botaoTexto?: string
  metaDocumentos?: () => MetaDocumentos
  onUploadOk?: (info: { caminho: string; titulo: string }) => void
  className?: string
}

/**
 * Compat: campo único antigo — por baixo usa o multi padronizado
 * (mantém API string para telas ainda não migradas).
 */
export function ArquivoLocalField({
  label,
  pasta,
  value,
  onChange,
  botaoTexto = 'Anexar arquivo',
  metaDocumentos,
  className,
}: SingleProps) {
  const values = listaArquivosValor(value)
  return (
    <ArquivoLocalMultiField
      label={label}
      pasta={pasta}
      values={values}
      botaoTexto={botaoTexto}
      metaDocumentos={metaDocumentos}
      className={className}
      multiple={false}
      onChange={(caminhos) => onChange(caminhos[0] || '')}
    />
  )
}
