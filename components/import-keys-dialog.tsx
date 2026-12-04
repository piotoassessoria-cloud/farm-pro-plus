'use client'

import { useEffect, useMemo, useState } from 'react'
import { FileUp, X } from 'lucide-react'
import { mensagemDePayload, mensagemErroCatch, mensagemErroResposta } from '@/lib/api-cliente'
import { lerXmlsDeArquivos } from '@/lib/cte/ler-arquivos-cliente'
import { ehXmlCte } from '@/lib/cte/xml-leitura'
import { MSG_CTE_XML_BLOQUEADO } from '@/lib/cte/constantes'
import { importarNotaContraDeXml, importarNotasPorChaves } from '@/lib/notas-contra'
import { InputDataBR } from '@/components/padrao'
import { gravarItem, lerItem } from '@/lib/sessao'

const UFS = [
  'AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO',
]

function parseChaves(texto: string) {
  return texto
    .split(/[;\n,]+/)
    .map((item) => item.replace(/\D/g, ''))
    .filter(Boolean)
}

function avisarListaAtualizada() {
  window.dispatchEvent(new Event('farmpro:notas-atualizadas'))
}

type CentroOpt = { id: string; nome: string }
type FormRapido = {
  chaveAcesso: string
  emitenteNome: string
  emitenteCnpjCpf: string
  dataEmissao: string
  valorPrestacao: string
  ufInicio: string
  ufFim: string
  centroCustoFazendaId: string
  numero: string
  serie: string
}

const formVazio = (chave = ''): FormRapido => ({
  chaveAcesso: chave,
  emitenteNome: '',
  emitenteCnpjCpf: chave.length === 44 ? chave.slice(6, 20) : '',
  dataEmissao: new Date().toISOString().slice(0, 10),
  valorPrestacao: '',
  ufInicio: '',
  ufFim: '',
  centroCustoFazendaId: '',
  numero: chave.length === 44 ? String(Number(chave.slice(25, 34))) : '',
  serie: chave.length === 44 ? String(Number(chave.slice(22, 25))) : '',
})

export function ImportKeysButton() {
  const [open, setOpen] = useState(false)
  const [aba, setAba] = useState<'digitar' | 'arquivo' | 'xml'>('digitar')
  const [texto, setTexto] = useState('')
  const [arquivo, setArquivo] = useState('')
  const [xmlNome, setXmlNome] = useState('')
  const [xmlConteudo, setXmlConteudo] = useState('')
  const [xmlLote, setXmlLote] = useState<string[]>([])
  const [passo, setPasso] = useState<'form' | 'resultado' | 'fallback-cte'>('form')
  const [enviando, setEnviando] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  const [avisoErro, setAvisoErro] = useState(false)
  const [msgBloqueio, setMsgBloqueio] = useState(MSG_CTE_XML_BLOQUEADO)
  const [chavesBloqueadas, setChavesBloqueadas] = useState<string[]>([])
  const [formRapido, setFormRapido] = useState<FormRapido>(formVazio())
  const [centros, setCentros] = useState<CentroOpt[]>([])
  const [lendoPdf, setLendoPdf] = useState(false)

  const chaves = useMemo(() => parseChaves(aba === 'digitar' ? texto : arquivo), [aba, texto, arquivo])
  const validas = chaves.filter((chave) => chave.length === 44)
  const invalidas = chaves.filter((chave) => chave.length !== 44)

  useEffect(() => {
    if (passo !== 'fallback-cte') return
    void fetch('/api/cadastros/centros-custo?tipo=FAZENDA&ativos=1', { cache: 'no-store' })
      .then((r) => r.json())
      .then((j: { itens?: CentroOpt[] }) => setCentros(j.itens || []))
      .catch(() => setCentros([]))
  }, [passo])

  function fechar() {
    setOpen(false)
    setPasso('form')
    setTexto('')
    setArquivo('')
    setXmlNome('')
    setXmlConteudo('')
    setXmlLote([])
    setAba('digitar')
    setEnviando(false)
    setAviso(null)
    setAvisoErro(false)
    setChavesBloqueadas([])
    setFormRapido(formVazio())
    setMsgBloqueio(MSG_CTE_XML_BLOQUEADO)
  }

  async function lerArquivoChaves(file: File) {
    const conteudo = await file.text()
    setArquivo(conteudo)
  }

  async function lerArquivoXml(file: File) {
    const conteudo = await file.text()
    setXmlNome(file.name)
    setXmlConteudo(conteudo)
    setXmlLote([conteudo])
  }

  async function lerArquivosXml(files: FileList | null) {
    if (!files?.length) return
    const { xmls, nomes, avisos } = await lerXmlsDeArquivos(files)
    setXmlLote(xmls)
    setXmlConteudo(xmls[0] || '')
    setXmlNome(
      nomes.length > 1 ? `${nomes.length} arquivo(s)` : nomes[0] || files[0]?.name || '',
    )
    if (avisos.length) {
      setAviso(avisos.join(' '))
      setAvisoErro(true)
    }
  }

  async function concluirChaves() {
    if (enviando) return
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

    const bloqueadas = (resultado.bloqueadasCte || []).map((b) => b.chave)
    if (bloqueadas.length > 0) {
      setChavesBloqueadas(bloqueadas)
      setMsgBloqueio(resultado.mensagemBloqueio || MSG_CTE_XML_BLOQUEADO)
      setFormRapido(formVazio(bloqueadas[0]))
      setPasso('fallback-cte')
      return
    }

    if (!resultado.erro) {
      setTimeout(() => fechar(), 1200)
    }
  }

  async function concluirXml() {
    if (enviando) return
    const lote = xmlLote.length > 0 ? xmlLote : xmlConteudo.trim() ? [xmlConteudo] : []
    if (lote.length === 0) return
    setEnviando(true)
    setAviso(null)
    setAvisoErro(false)

    const ctes = lote.filter((xml) => ehXmlCte(xml))
    const nfes = lote.filter((xml) => !ehXmlCte(xml))
    const partes: string[] = []
    let houveErro = false
    let okAlgum = false

    if (ctes.length > 0) {
      try {
        const res = await fetch('/api/cte/importar', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ xmls: ctes }),
        })
        const json = (await res.json()) as { ok?: boolean; mensagem?: string; erro?: string }
        if (!res.ok || !json.ok) {
          houveErro = true
          const msg =
            mensagemDePayload(json) ||
            (json.mensagem && String(json.mensagem).trim()) ||
            (await mensagemErroResposta(res, 'Falha ao importar CT-e.'))
          partes.push(msg)
        } else {
          okAlgum = true
          partes.push(json.mensagem || `${ctes.length} CT-e processado(s).`)
        }
      } catch (erro) {
        houveErro = true
        partes.push(mensagemErroCatch(erro, 'Não foi possível importar os CT-e.'))
      }
    }

    for (const xml of nfes) {
      const resultado = await importarNotaContraDeXml(xml)
      if (resultado.ok) okAlgum = true
      else houveErro = true
      partes.push(resultado.mensagem)
    }

    setEnviando(false)
    setAviso(partes.join(' '))
    setAvisoErro(houveErro && !okAlgum)
    if (okAlgum) {
      avisarListaAtualizada()
      setTimeout(() => fechar(), 1400)
    }
  }

  async function lerPdfDacte(file: File) {
    setLendoPdf(true)
    setAviso(null)
    try {
      const body = new FormData()
      body.append('arquivo', file)
      body.append('chave', formRapido.chaveAcesso)
      const res = await fetch('/api/cte/ler-dacte', { method: 'POST', body })
      const json = (await res.json()) as {
        ok?: boolean
        erro?: string
        dados?: {
          chaveAcesso?: string
          numero?: number
          serie?: number
          emitenteNome?: string
          emitenteCnpjCpf?: string
          dataEmissao?: string
          ufInicio?: string
          ufFim?: string
          valorPrestacao?: number
        }
      }
      if (!res.ok || !json.ok || !json.dados) {
        const msg =
          mensagemDePayload(json) ||
          (await mensagemErroResposta(res, 'Não foi possível ler o DACTE.'))
        setAviso(msg)
        setAvisoErro(true)
        return
      }
      const d = json.dados
      setFormRapido((f) => ({
        ...f,
        chaveAcesso: d.chaveAcesso || f.chaveAcesso,
        emitenteNome: d.emitenteNome || f.emitenteNome,
        emitenteCnpjCpf: d.emitenteCnpjCpf || f.emitenteCnpjCpf,
        dataEmissao: d.dataEmissao || f.dataEmissao,
        valorPrestacao:
          d.valorPrestacao != null ? String(d.valorPrestacao).replace('.', ',') : f.valorPrestacao,
        ufInicio: d.ufInicio || f.ufInicio,
        ufFim: d.ufFim || f.ufFim,
        numero: d.numero != null ? String(d.numero) : f.numero,
        serie: d.serie != null ? String(d.serie) : f.serie,
      }))
      setAviso('Dados do DACTE preenchidos — confira e salve.')
      setAvisoErro(false)
    } catch (erro) {
      setAviso(mensagemErroCatch(erro, 'Falha ao ler o PDF do DACTE.'))
      setAvisoErro(true)
    } finally {
      setLendoPdf(false)
    }
  }

  async function salvarRegistroRapido() {
    if (enviando) return
    const valor = Number(String(formRapido.valorPrestacao).replace(/\./g, '').replace(',', '.'))
    if (!formRapido.emitenteNome.trim() || !(valor > 0) || !formRapido.dataEmissao) {
      setAviso('Preencha transportadora, data e valor do frete.')
      setAvisoErro(true)
      return
    }
    setEnviando(true)
    setAviso(null)
    try {
      const res = await fetch('/api/cte/registro-manual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chaveAcesso: formRapido.chaveAcesso,
          emitenteNome: formRapido.emitenteNome,
          emitenteCnpjCpf: formRapido.emitenteCnpjCpf,
          dataEmissao: formRapido.dataEmissao,
          valorPrestacao: valor,
          ufInicio: formRapido.ufInicio,
          ufFim: formRapido.ufFim,
          numero: Number(formRapido.numero) || undefined,
          serie: Number(formRapido.serie) || undefined,
          centroCustoFazendaId: formRapido.centroCustoFazendaId || null,
        }),
      })
      const json = (await res.json()) as { ok?: boolean; erro?: string; mensagem?: string }
      if (!res.ok || !json.ok) {
        const msg =
          mensagemDePayload(json) ||
          (await mensagemErroResposta(res, 'Falha ao registrar.'))
        setAviso(msg)
        setAvisoErro(true)
        return
      }
      avisarListaAtualizada()
      const restantes = chavesBloqueadas.filter((c) => c !== formRapido.chaveAcesso)
      if (restantes.length > 0) {
        setChavesBloqueadas(restantes)
        setFormRapido(formVazio(restantes[0]))
        setAviso(`${json.mensagem} Próxima chave pendente.`)
        setAvisoErro(false)
      } else {
        setAviso(json.mensagem || 'CT-e registrado.')
        setAvisoErro(false)
        setTimeout(() => fechar(), 1200)
      }
    } catch (erro) {
      setAviso(mensagemErroCatch(erro, 'Não foi possível salvar o registro.'))
      setAvisoErro(true)
    } finally {
      setEnviando(false)
    }
  }

  return (
    <>
      <button
        type="button"
        disabled={enviando}
        onClick={() => {
          if (enviando) return
          setOpen(true)
        }}
        className="flex h-full items-center gap-2 border-l border-[#e3e6e4] px-3 text-sm font-bold text-[#3c4240] transition-colors hover:bg-[#f5f7f6] disabled:opacity-50 sm:px-5"
      >
        <FileUp className="size-5" aria-hidden="true" />
        <span className="hidden sm:inline">{enviando ? 'Importando…' : 'Importar'}</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-5 flex items-start justify-between gap-4">
              <h2 className="text-2xl font-bold tracking-tight text-[#1d201f]">
                {passo === 'fallback-cte' ? 'CT-e de terceiros' : 'Importar notas'}
              </h2>
              <button
                type="button"
                aria-label="Fechar"
                disabled={enviando}
                onClick={() => {
                  if (enviando) return
                  fechar()
                }}
                className="rounded-md p-1 text-[#5b625f] hover:bg-[#f5f7f6] disabled:opacity-50"
              >
                <X className="size-5" />
              </button>
            </div>

            {passo === 'fallback-cte' ? (
              <div className="space-y-4">
                <p className="rounded-lg bg-[#fff4e5] px-3 py-3 text-sm font-medium text-[#8a4b08]">
                  {msgBloqueio}
                </p>
                <p className="font-mono text-xs text-[#5b625f]">
                  Chave: {formRapido.chaveAcesso}
                  {chavesBloqueadas.length > 1 ? ` · ${chavesBloqueadas.length} pendente(s)` : ''}
                </p>

                <div className="rounded-xl border border-[#d6e4f5] bg-[#f5f9fd] p-4">
                  <p className="text-sm font-semibold text-[#1d4f91]">Ler PDF do DACTE</p>
                  <p className="mt-1 text-xs text-[#5b625f]">
                    Extrai número/série, transportadora, data, percurso e valor para conferência.
                  </p>
                  <label className="mt-3 flex h-24 cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-[#9ec3e8] text-sm text-[#5b625f]">
                    <FileUp className="mb-1 size-5 text-[#1d4f91]" />
                    {lendoPdf ? 'Lendo PDF…' : 'Selecionar PDF do DACTE'}
                    <input
                      type="file"
                      accept="application/pdf,.pdf"
                      className="sr-only"
                      disabled={lendoPdf}
                      onChange={(e) => {
                        const file = e.target.files?.[0]
                        if (file) void lerPdfDacte(file)
                      }}
                    />
                  </label>
                </div>

                <div className="rounded-xl border border-[#e4e6e4] p-4">
                  <p className="text-sm font-semibold text-[#2b2f2d]">Registro rápido pela chave</p>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <label className="text-sm sm:col-span-2">
                      <span className="mb-1 block text-xs font-semibold text-[#5b625f]">Transportadora emitente</span>
                      <input
                        className="h-10 w-full rounded-lg border border-[#d5dbd7] px-3"
                        value={formRapido.emitenteNome}
                        onChange={(e) => setFormRapido((f) => ({ ...f, emitenteNome: e.target.value }))}
                      />
                    </label>
                    <label className="text-sm">
                      <span className="mb-1 block text-xs font-semibold text-[#5b625f]">Data emissão</span>
                      <InputDataBR
                        value={formRapido.dataEmissao}
                        onChange={(dataEmissao) => setFormRapido((f) => ({ ...f, dataEmissao }))}
                        className="h-10"
                      />
                    </label>
                    <label className="text-sm">
                      <span className="mb-1 block text-xs font-semibold text-[#5b625f]">Valor do frete R$</span>
                      <input
                        className="h-10 w-full rounded-lg border border-[#d5dbd7] px-3"
                        inputMode="decimal"
                        placeholder="0,00"
                        value={formRapido.valorPrestacao}
                        onChange={(e) => setFormRapido((f) => ({ ...f, valorPrestacao: e.target.value }))}
                      />
                    </label>
                    <label className="text-sm">
                      <span className="mb-1 block text-xs font-semibold text-[#5b625f]">UF início</span>
                      <select
                        className="h-10 w-full rounded-lg border border-[#d5dbd7] px-3"
                        value={formRapido.ufInicio}
                        onChange={(e) => setFormRapido((f) => ({ ...f, ufInicio: e.target.value }))}
                      >
                        <option value="">—</option>
                        {UFS.map((uf) => (
                          <option key={uf} value={uf}>{uf}</option>
                        ))}
                      </select>
                    </label>
                    <label className="text-sm">
                      <span className="mb-1 block text-xs font-semibold text-[#5b625f]">UF fim</span>
                      <select
                        className="h-10 w-full rounded-lg border border-[#d5dbd7] px-3"
                        value={formRapido.ufFim}
                        onChange={(e) => setFormRapido((f) => ({ ...f, ufFim: e.target.value }))}
                      >
                        <option value="">—</option>
                        {UFS.map((uf) => (
                          <option key={uf} value={uf}>{uf}</option>
                        ))}
                      </select>
                    </label>
                    <label className="text-sm sm:col-span-2">
                      <span className="mb-1 block text-xs font-semibold text-[#5b625f]">Centro de Custo da Fazenda</span>
                      <select
                        className="h-10 w-full rounded-lg border border-[#d5dbd7] px-3"
                        value={formRapido.centroCustoFazendaId}
                        onChange={(e) => setFormRapido((f) => ({ ...f, centroCustoFazendaId: e.target.value }))}
                      >
                        <option value="">Classificar depois</option>
                        {centros.map((c) => (
                          <option key={c.id} value={c.id}>{c.nome}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                </div>
              </div>
            ) : passo === 'form' ? (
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
                      placeholder={'43240264728343000150550010000085681857717122;\n43240264728343000150570010000085641160717225;'}
                      className="mt-2 h-52 w-full resize-none rounded-lg border border-[#1fa34a] px-4 py-3 text-sm text-[#2b2f2d] outline-none focus:ring-2 focus:ring-[#1fa34a]/20"
                    />
                    <p className="mt-3 text-sm text-[#8b928e]">
                      Aceita NF-e (55) e CT-e (57). CT-e de outra transportadora também — se a SEFAZ bloquear o XML, você registra pelo DACTE ou formulário rápido.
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
                    Importar XML (NF-e / CT-e) — um ou vários .xml / .zip
                    <input
                      type="file"
                      accept=".xml,.zip,text/xml,application/xml,application/zip"
                      multiple
                      className="sr-only"
                      onChange={(event) => {
                        const files = event.target.files
                        if (files?.length === 1 && files[0]?.name.toLowerCase().endsWith('.xml')) {
                          void lerArquivoXml(files[0])
                        } else if (files?.length) {
                          void lerArquivosXml(files)
                        }
                      }}
                    />
                    {xmlNome ? (
                      <span className="mt-2 text-xs text-[#1fa34a]">
                        {xmlNome}
                        {xmlLote.length > 1 ? ` · ${xmlLote.length} XML(s)` : ''}
                      </span>
                    ) : null}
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
                        {chave.length === 44
                          ? chave.slice(20, 22) === '57'
                            ? 'CT-e'
                            : 'NF-e'
                          : 'Inválida'}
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
              <button
                type="button"
                disabled={enviando}
                onClick={() => {
                  if (enviando) return
                  fechar()
                }}
                className="rounded-lg bg-[#eceeed] px-5 py-2.5 text-sm font-bold text-[#3c4240] disabled:opacity-50"
              >
                Cancelar
              </button>
              {passo === 'fallback-cte' ? (
                <button
                  type="button"
                  onClick={() => void salvarRegistroRapido()}
                  disabled={enviando}
                  className="rounded-lg bg-[#1fa34a] px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50"
                >
                  {enviando ? 'Salvando…' : 'Salvar frete tomado'}
                </button>
              ) : aba === 'xml' ? (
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
