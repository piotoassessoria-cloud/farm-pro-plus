'use client'

import { useMemo, useState } from 'react'
import { FileUp, X } from 'lucide-react'
import { importarNotaContraDeXml, importarNotasPorChaves } from '@/lib/notas-contra'
import { gravarItem, lerItem } from '@/lib/sessao'

function parseChaves(texto: string) {
  return texto
    .split(/[;\n,]+/)
    .map((item) => item.replace(/\D/g, ''))
    .filter(Boolean)
}

function avisarListaAtualizada() {
  window.dispatchEvent(new Event('agronota:notas-atualizadas'))
}

export function ImportKeysButton() {
  const [open, setOpen] = useState(false)
  const [aba, setAba] = useState<'digitar' | 'arquivo' | 'xml'>('digitar')
  const [texto, setTexto] = useState('')
  const [arquivo, setArquivo] = useState('')
  const [xmlNome, setXmlNome] = useState('')
  const [xmlConteudo, setXmlConteudo] = useState('')
  const [passo, setPasso] = useState<'form' | 'resultado'>('form')
  const [enviando, setEnviando] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  const [avisoErro, setAvisoErro] = useState(false)

  const chaves = useMemo(() => parseChaves(aba === 'digitar' ? texto : arquivo), [aba, texto, arquivo])
  const validas = chaves.filter((chave) => chave.length === 44)
  const invalidas = chaves.filter((chave) => chave.length !== 44)

  function fechar() {
    setOpen(false)
    setPasso('form')
    setTexto('')
    setArquivo('')
    setXmlNome('')
    setXmlConteudo('')
    setAba('digitar')
    setEnviando(false)
    setAviso(null)
    setAvisoErro(false)
  }

  async function lerArquivoChaves(file: File) {
    const conteudo = await file.text()
    setArquivo(conteudo)
  }

  async function lerArquivoXml(file: File) {
    const conteudo = await file.text()
    setXmlNome(file.name)
    setXmlConteudo(conteudo)
  }

  async function concluirChaves() {
    setEnviando(true)
    setAviso(null)
    const salvas = JSON.parse(lerItem('chaves_importadas') || '[]') as string[]
    const unicas = [...new Set([...salvas, ...validas])]
    gravarItem('chaves_importadas', JSON.stringify(unicas))
    const resultado = await importarNotasPorChaves(validas)
    setEnviando(false)
    setAviso(resultado.mensagem)
    setAvisoErro(resultado.erro)
    if (resultado.importadas > 0) avisarListaAtualizada()
    if (!resultado.erro) {
      setTimeout(() => fechar(), 1200)
    }
  }

  async function concluirXml() {
    if (!xmlConteudo.trim()) return
    setEnviando(true)
    setAviso(null)
    const resultado = await importarNotaContraDeXml(xmlConteudo)
    setEnviando(false)
    setAviso(resultado.mensagem)
    setAvisoErro(!resultado.ok)
    if (resultado.ok) {
      avisarListaAtualizada()
      setTimeout(() => fechar(), 1200)
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-full items-center gap-2 border-l border-[#e3e6e4] px-3 text-sm font-bold text-[#3c4240] transition-colors hover:bg-[#f5f7f6] sm:px-5"
      >
        <FileUp className="size-5" aria-hidden="true" />
        <span className="hidden sm:inline">Importar</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-5 flex items-start justify-between gap-4">
              <h2 className="text-2xl font-bold tracking-tight text-[#1d201f]">Importar notas</h2>
              <button type="button" aria-label="Fechar" onClick={fechar} className="rounded-md p-1 text-[#5b625f] hover:bg-[#f5f7f6]">
                <X className="size-5" />
              </button>
            </div>

            {passo === 'form' ? (
              <>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => setAba('digitar')}
                    className={`rounded-lg border px-4 py-3 text-sm font-semibold ${
                      aba === 'digitar' ? 'border-[#1fa34a] text-[#1fa34a]' : 'border-[#d7dbd8] text-[#6b726e]'
                    }`}
                  >
                    Digitar chave
                  </button>
                  <button
                    type="button"
                    onClick={() => setAba('arquivo')}
                    className={`rounded-lg border px-4 py-3 text-sm font-semibold ${
                      aba === 'arquivo' ? 'border-[#1fa34a] text-[#1fa34a]' : 'border-[#d7dbd8] text-[#6b726e]'
                    }`}
                  >
                    Arquivo de chaves
                  </button>
                  <button
                    type="button"
                    onClick={() => setAba('xml')}
                    className={`rounded-lg border px-4 py-3 text-sm font-semibold ${
                      aba === 'xml' ? 'border-[#1fa34a] text-[#1fa34a]' : 'border-[#d7dbd8] text-[#6b726e]'
                    }`}
                  >
                    Arquivo XML
                  </button>
                </div>

                {aba === 'digitar' ? (
                  <div className="mt-5">
                    <label htmlFor="chaves" className="text-sm font-semibold text-[#2b2f2d]">
                      Digite uma ou mais chaves de acesso <span className="text-[#d93025]">*</span>
                    </label>
                    <textarea
                      id="chaves"
                      value={texto}
                      onChange={(event) => setTexto(event.target.value)}
                      placeholder={'43240264728343000150550010000085681857717122;\n43240264728343000150550010000085641160717225;'}
                      className="mt-2 h-52 w-full resize-none rounded-lg border border-[#1fa34a] px-4 py-3 text-sm text-[#2b2f2d] outline-none focus:ring-2 focus:ring-[#1fa34a]/20"
                    />
                    <p className="mt-3 text-sm text-[#8b928e]">
                      A SEFAZ devolve o XML da NF-e emitida contra o produtor a partir da chave (44 números).
                    </p>
                  </div>
                ) : null}

                {aba === 'arquivo' ? (
                  <label className="mt-5 flex h-52 cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-[#1fa34a] text-center text-sm text-[#5b625f]">
                    <FileUp className="mb-2 size-6 text-[#1fa34a]" />
                    Selecione o arquivo .txt ou .csv com as chaves
                    <input
                      type="file"
                      accept=".txt,.csv,text/plain"
                      className="sr-only"
                      onChange={(event) => {
                        const file = event.target.files?.[0]
                        if (file) void lerArquivoChaves(file)
                      }}
                    />
                    {arquivo ? <span className="mt-2 text-xs text-[#1fa34a]">{parseChaves(arquivo).length} chave(s) lidas</span> : null}
                  </label>
                ) : null}

                {aba === 'xml' ? (
                  <label className="mt-5 flex h-52 cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-[#1fa34a] text-center text-sm text-[#5b625f]">
                    <FileUp className="mb-2 size-6 text-[#1fa34a]" />
                    Selecione o XML da NF-e (nfeProc ou NFe)
                    <input
                      type="file"
                      accept=".xml,text/xml,application/xml"
                      className="sr-only"
                      onChange={(event) => {
                        const file = event.target.files?.[0]
                        if (file) void lerArquivoXml(file)
                      }}
                    />
                    {xmlNome ? <span className="mt-2 text-xs text-[#1fa34a]">{xmlNome}</span> : null}
                  </label>
                ) : null}
              </>
            ) : (
              <div className="mt-2">
                <p className="text-sm text-[#5b625f]">
                  {validas.length} chave(s) válida(s) e {invalidas.length} inválida(s). A chave de acesso tem 44 números.
                </p>
                <ul className="mt-4 max-h-64 space-y-2 overflow-auto text-sm">
                  {chaves.map((chave, index) => (
                    <li key={`${chave}-${index}`} className="rounded-md bg-[#f7f9f8] px-3 py-2 font-mono text-xs">
                      <span className={chave.length === 44 ? 'text-[#1a8f40]' : 'text-[#d93025]'}>
                        {chave.length === 44 ? 'Válida' : 'Inválida'}
                      </span>
                      <span className="ml-2 text-[#2b2f2d]">{chave}</span>
                    </li>
                  ))}
                  {chaves.length === 0 && <li className="text-[#8b928e]">Nenhuma chave informada.</li>}
                </ul>
              </div>
            )}

            {aviso ? (
              <p className={`mt-4 rounded-lg px-3 py-2 text-sm font-medium ${avisoErro ? 'bg-[#fdeceb] text-[#8a1f15]' : 'bg-[#e8f7ee] text-[#1a6b35]'}`}>
                {aviso}
              </p>
            ) : null}

            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={fechar} className="rounded-lg bg-[#eceeed] px-5 py-2.5 text-sm font-bold text-[#3c4240]">
                Cancelar
              </button>
              {aba === 'xml' ? (
                <button
                  type="button"
                  onClick={() => void concluirXml()}
                  disabled={!xmlConteudo.trim() || enviando}
                  className="rounded-lg bg-[#1fa34a] px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50"
                >
                  {enviando ? 'Importando…' : 'Importar XML'}
                </button>
              ) : passo === 'form' ? (
                <button
                  type="button"
                  onClick={() => setPasso('resultado')}
                  disabled={chaves.length === 0}
                  className="rounded-lg bg-[#1fa34a] px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50"
                >
                  Próximo
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void concluirChaves()}
                  disabled={validas.length === 0 || enviando}
                  className="rounded-lg bg-[#1fa34a] px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50"
                >
                  {enviando ? 'Consultando SEFAZ…' : 'Importar na SEFAZ'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
