'use client'

import { useRef, useState } from 'react'
import { mensagemDePayload, mensagemErroResposta } from '@/lib/api-cliente'

type MetaDocumentos = {
  titulo: string
  dataEmissao?: string
  veiculoId?: string
  categoria?: string
  subcategoria?: string
}

type Props = {
  label: string
  pasta: 'danfe' | 'cnh' | 'crlv' | 'comprovantes' | 'outros'
  value: string
  onChange: (caminho: string) => void
  /** Texto do botão (substitui o "Choose File" nativo). */
  botaoTexto?: string
  /**
   * Se definido, o arquivo vai direto para Documentos (Financeiro/Comprovantes)
   * em vez da pasta data/transportes.
   */
  metaDocumentos?: () => MetaDocumentos
  onUploadOk?: (info: { caminho: string; titulo: string }) => void
}

export function ArquivoLocalField({
  label,
  pasta,
  value,
  onChange,
  botaoTexto = 'Adicionar arquivo',
  metaDocumentos,
  onUploadOk,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')
  const [nomeLocal, setNomeLocal] = useState('')

  async function onFile(file: File | null) {
    if (!file) return
    setErro('')
    setEnviando(true)
    try {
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
        onChange(dado.documento.caminhoArquivo)
        setNomeLocal(file.name)
        onUploadOk?.({
          caminho: dado.documento.caminhoArquivo,
          titulo: dado.documento.titulo || meta.titulo,
        })
      } else {
        const body = new FormData()
        body.set('pasta', pasta)
        body.set('arquivo', file)
        const res = await fetch('/api/transportes/arquivos', { method: 'POST', body })
        const dado = (await res.json()) as { ok?: boolean; caminho?: string; erro?: string }
        if (!res.ok || dado.ok === false || !dado.caminho) {
          throw new Error(mensagemDePayload(dado) || (await mensagemErroResposta(res, 'Falha no upload.')))
        }
        onChange(dado.caminho)
        setNomeLocal(file.name)
      }
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha no upload.')
    } finally {
      setEnviando(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  function limpar() {
    onChange('')
    setNomeLocal('')
    setErro('')
    if (inputRef.current) inputRef.current.value = ''
  }

  const nomeCurto = nomeLocal || (value ? value.split('/').pop() : '')

  return (
    <div className="block">
      <span className="text-sm font-semibold">{label}</span>
      <div className="mt-1.5 flex flex-wrap items-center gap-2">
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.png,.jpg,.jpeg,.webp"
          disabled={enviando}
          className="sr-only"
          onChange={(e) => void onFile(e.target.files?.[0] || null)}
        />
        <button
          type="button"
          disabled={enviando}
          className="inline-flex h-10 items-center rounded-lg bg-primary px-3 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-60"
          onClick={() => inputRef.current?.click()}
        >
          {enviando ? 'Enviando…' : botaoTexto}
        </button>
        {nomeCurto ? (
          <span className="max-w-[220px] truncate text-sm text-muted-foreground" title={nomeCurto}>
            {nomeCurto}
          </span>
        ) : (
          <span className="text-sm text-muted-foreground">Nenhum arquivo</span>
        )}
        {value || nomeLocal ? (
          <button type="button" className="text-sm text-muted-foreground underline" onClick={limpar}>
            Remover
          </button>
        ) : null}
      </div>
      {metaDocumentos ? (
        <p className="mt-1 text-xs text-muted-foreground">
          Salvo em Documentos → Financeiro → Comprovantes (data, placa e descrição).
        </p>
      ) : null}
      {erro ? <p className="mt-1 text-xs text-destructive">{erro}</p> : null}
    </div>
  )
}

type MultiProps = {
  label: string
  pasta: 'danfe' | 'cnh' | 'crlv' | 'comprovantes' | 'outros'
  values: string[]
  onChange: (caminhos: string[]) => void
  botaoTexto?: string
}

/** Vários anexos (ex.: comprovantes) — lista com adicionar/remover. */
export function ArquivoLocalMultiField({
  label,
  pasta,
  values,
  onChange,
  botaoTexto = 'Adicionar arquivo',
}: MultiProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')
  const lista = Array.isArray(values) ? values.filter(Boolean) : []

  async function onFiles(files: FileList | null) {
    if (!files?.length) return
    setErro('')
    setEnviando(true)
    const novos: string[] = []
    try {
      for (const file of Array.from(files)) {
        const body = new FormData()
        body.set('pasta', pasta)
        body.set('arquivo', file)
        const res = await fetch('/api/transportes/arquivos', { method: 'POST', body })
        const dado = (await res.json()) as { ok?: boolean; caminho?: string; erro?: string }
        if (!res.ok || dado.ok === false || !dado.caminho) {
          throw new Error(mensagemDePayload(dado) || (await mensagemErroResposta(res, 'Falha no upload.')))
        }
        novos.push(dado.caminho)
      }
      onChange([...lista, ...novos])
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
    <div className="block">
      <span className="text-sm font-semibold">{label}</span>
      <div className="mt-1.5 space-y-2">
        {lista.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum arquivo</p>
        ) : (
          <ul className="space-y-1">
            {lista.map((caminho, idx) => {
              const nome = caminho.split('/').pop() || caminho
              return (
                <li
                  key={`${caminho}-${idx}`}
                  className="flex flex-wrap items-center gap-2 text-sm"
                >
                  <span className="max-w-[260px] truncate text-muted-foreground" title={nome}>
                    {nome}
                  </span>
                  <button
                    type="button"
                    className="text-muted-foreground underline"
                    onClick={() => remover(idx)}
                  >
                    Remover
                  </button>
                </li>
              )
            })}
          </ul>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={inputRef}
            type="file"
            accept=".pdf,.png,.jpg,.jpeg,.webp"
            multiple
            disabled={enviando}
            className="sr-only"
            onChange={(e) => void onFiles(e.target.files)}
          />
          <button
            type="button"
            disabled={enviando}
            className="inline-flex h-10 items-center rounded-lg bg-primary px-3 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-60"
            onClick={() => inputRef.current?.click()}
          >
            {enviando ? 'Enviando…' : botaoTexto}
          </button>
        </div>
      </div>
      {erro ? <p className="mt-1 text-xs text-destructive">{erro}</p> : null}
    </div>
  )
}
