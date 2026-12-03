'use client'

import { useCallback, useEffect, useState } from 'react'
import { BadgeCheck, Loader2, Upload } from 'lucide-react'
import {
  DataTable,
  GhostButton,
  Modal,
  NextButton,
  PageTitle,
  Panel,
  PrimaryButton,
  SearchField,
  Td,
  Th,
  Toast,
  Toolbar,
} from '@/components/cadastro-ui'
import {
  CAD_PRODUTORES_KEY,
  saveCadastro,
  type CertificadoStatus,
  type ProdutorCadastro,
} from '@/components/nota-fiscal/types'
import { mensagemDePayload, mensagemErroCatch, mensagemErroResposta } from '@/lib/api-cliente'
import { buscarSessao } from '@/lib/auth-client'
import { dadosLocaisProntos, lerProdutoresCache } from '@/lib/dados-locais'

type InfoValidacao = {
  titular: string
  documento: string
  validadeInicio: string
  validadeFim: string
  validadeFimIso?: string
  diasRestantes: number
  status: Exclude<CertificadoStatus, 'sem'>
  confereDocumento?: boolean
}

function badge(produtor: ProdutorCadastro) {
  if (produtor.certificado === 'vencido') {
    return <span className="rounded-full bg-[#fde8e6] px-2.5 py-1 text-xs font-bold text-[#c5221f]">Vencido</span>
  }
  if (produtor.certificado === 'a-vencer') {
    return (
      <span className="rounded-full bg-[#fff1e4] px-2.5 py-1 text-xs font-bold text-[#d97706]">
        Atenção · A vencer - {produtor.diasVencimento ?? 0} dias
      </span>
    )
  }
  if (produtor.certificado === 'cadastrado' && produtor.certificadoPfx) {
    return (
      <span className="rounded-full bg-[#e8f7ee] px-2.5 py-1 text-xs font-bold text-[#1a8f40]">
        Válido{produtor.vencimento ? ` até ${produtor.vencimento}` : ''}
        {produtor.certificadoDocDiverge ? ' · Doc. diverge' : ''}
      </span>
    )
  }
  return <span className="rounded-full bg-[#eef0ef] px-2.5 py-1 text-xs font-bold text-[#6b726e]">Sem certificado</span>
}

function soDigitos(v: string) {
  return String(v || '').replace(/\D/g, '')
}

export function CertificadosScreen() {
  const [produtores, setProdutores] = useState<ProdutorCadastro[]>([])
  const [carregando, setCarregando] = useState(true)
  const [busca, setBusca] = useState('')
  const [alvo, setAlvo] = useState<ProdutorCadastro | null>(null)
  const [modoNovo, setModoNovo] = useState(false)
  const [nomeNovo, setNomeNovo] = useState('')
  const [docNovo, setDocNovo] = useState('')
  const [ufNovo, setUfNovo] = useState('PA')
  const [arquivo, setArquivo] = useState('')
  const [pfx, setPfx] = useState('')
  const [senha, setSenha] = useState('')
  const [info, setInfo] = useState<InfoValidacao | null>(null)
  const [avisoDocumento, setAvisoDocumento] = useState('')
  const [erro, setErro] = useState('')
  const [validando, setValidando] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [toast, setToast] = useState({ text: '', tick: 0 })

  const carregar = useCallback(async () => {
    setCarregando(true)
    try {
      // Aguarda hidratação se possível
      for (let i = 0; i < 20 && !dadosLocaisProntos(); i++) {
        await new Promise((r) => setTimeout(r, 100))
      }
      const cache = lerProdutoresCache()
      if (cache.length) {
        setProdutores(cache)
        return
      }
      const res = await fetch('/api/cadastros/produtores', { cache: 'no-store' })
      if (res.ok) {
        const itens = (await res.json()) as ProdutorCadastro[]
        setProdutores(Array.isArray(itens) ? itens : [])
        if (Array.isArray(itens)) saveCadastro(CAD_PRODUTORES_KEY, itens)
      }
      const sessao = await buscarSessao()
      if (sessao?.nome) setNomeNovo((n) => n || sessao.nome)
    } catch {
      setProdutores([])
    } finally {
      setCarregando(false)
    }
  }, [])

  useEffect(() => {
    void carregar()
  }, [carregar])

  function avisar(text: string) {
    setToast({ text, tick: Date.now() })
  }

  function persistir(next: ProdutorCadastro[]) {
    setProdutores(next)
    saveCadastro(CAD_PRODUTORES_KEY, next)
  }

  function abrir(item: ProdutorCadastro) {
    setModoNovo(false)
    setAlvo(item)
    setArquivo('')
    setPfx('')
    setSenha('')
    setInfo(null)
    setErro('')
  }

  function abrirNovoComCert() {
    setModoNovo(true)
    setAlvo(null)
    setArquivo('')
    setPfx('')
    setSenha('')
    setInfo(null)
    setErro('')
    setDocNovo('')
    setUfNovo('PA')
    void buscarSessao().then((s) => {
      if (s?.nome) setNomeNovo(s.nome)
    })
  }

  function fechar() {
    setAlvo(null)
    setModoNovo(false)
    setArquivo('')
    setPfx('')
    setSenha('')
    setInfo(null)
    setAvisoDocumento('')
    setErro('')
  }

  async function lerArquivo(file: File) {
    setArquivo(file.name)
    setInfo(null)
    setAvisoDocumento('')
    setErro('')
    const leitor = new FileReader()
    leitor.onload = () => {
      const resultado = String(leitor.result || '')
      setPfx(resultado.includes(',') ? resultado.split(',')[1] || '' : resultado)
    }
    leitor.readAsDataURL(file)
  }

  function documentoParaValidar() {
    if (modoNovo) return soDigitos(docNovo)
    return soDigitos(alvo?.documento || '')
  }

  async function validar() {
    if (!pfx) {
      setErro('Selecione o arquivo A1 (.pfx ou .p12).')
      return
    }
    if (!senha.trim()) {
      setErro('Informe a senha do certificado.')
      return
    }
    setValidando(true)
    setErro('')
    setAvisoDocumento('')
    setInfo(null)
    try {
      const res = await fetch('/api/certificados/validar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pfx, senha, documento: documentoParaValidar() || undefined }),
      })
      const json = (await res.json()) as {
        ok?: boolean
        erro?: string
        avisoDocumento?: string | null
        documentoDivergente?: boolean
        info?: InfoValidacao
      }
      if (!res.ok || !json.info) {
        setErro(
          mensagemDePayload(json) ||
            (await mensagemErroResposta(res, 'Não foi possível validar o certificado.')),
        )
        if (json.info) setInfo(json.info)
        if (json.avisoDocumento) setAvisoDocumento(json.avisoDocumento)
        return
      }
      setInfo(json.info)
      if (json.avisoDocumento) setAvisoDocumento(json.avisoDocumento)
      // Prefill documento/nome a partir do A1 quando estiver criando produtor
      if (modoNovo) {
        if (json.info.documento) setDocNovo(json.info.documento)
        if (json.info.titular && !nomeNovo.trim()) setNomeNovo(json.info.titular)
      }
    } catch (erro) {
      setErro(mensagemErroCatch(erro, 'Não foi possível validar o certificado.'))
    } finally {
      setValidando(false)
    }
  }

  async function salvar() {
    if (!pfx || !senha.trim()) {
      setErro('Selecione o arquivo e informe a senha.')
      return
    }
    if (modoNovo) {
      if (nomeNovo.trim().length < 2) {
        setErro('Informe o nome do produtor.')
        return
      }
      if (soDigitos(docNovo).length < 11 && !(info?.documento && soDigitos(info.documento).length >= 11)) {
        setErro('Informe o CPF/CNPJ do produtor (ou valide o A1 para preencher).')
        return
      }
    }
    setSalvando(true)
    setErro('')
    try {
      let meta = info
      let diverge = Boolean(info && info.confereDocumento === false)
      if (!meta) {
        const res = await fetch('/api/certificados/validar', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pfx, senha, documento: documentoParaValidar() || undefined }),
        })
        const json = (await res.json()) as {
          ok?: boolean
          erro?: string
          avisoDocumento?: string | null
          documentoDivergente?: boolean
          info?: InfoValidacao
        }
        if (!res.ok || !json.info) {
          setErro(
            mensagemDePayload(json) ||
              (await mensagemErroResposta(res, 'Não foi possível validar o certificado.')),
          )
          if (json.info) setInfo(json.info)
          if (json.avisoDocumento) setAvisoDocumento(json.avisoDocumento)
          return
        }
        meta = json.info
        setInfo(meta)
        if (json.avisoDocumento) setAvisoDocumento(json.avisoDocumento)
        diverge = Boolean(json.documentoDivergente) || json.info.confereDocumento === false
      } else {
        diverge = meta.confereDocumento === false
      }
      if (meta.status === 'vencido') {
        setErro(`Este certificado venceu em ${meta.validadeFim}.`)
        return
      }

      const docFinal = soDigitos(docNovo) || soDigitos(meta.documento) || soDigitos(alvo?.documento || '')
      const nomeFinal = nomeNovo.trim() || meta.titular || alvo?.nome || 'Produtor'

      if (modoNovo) {
        const novo: ProdutorCadastro = {
          id: crypto.randomUUID(),
          nome: nomeFinal,
          documento: docFinal,
          inscricaoEstadual: '',
          telefone: '',
          endereco: '',
          uf: ufNovo || 'PA',
          ativo: true,
          certificado: meta.status,
          certificadoPfx: pfx,
          certificadoSenha: senha,
          certificadoArquivo: arquivo || 'certificado.pfx',
          certificadoTitular: meta.titular,
          certificadoDocumento: meta.documento,
          certificadoValidadeIso: meta.validadeFimIso,
          certificadoDocDiverge: diverge,
          vencimento: meta.validadeFim,
          diasVencimento: meta.diasRestantes,
        }
        persistir([...produtores, novo])
        fechar()
        avisar(`Produtor ${novo.nome} cadastrado com certificado A1. Válido até ${meta.validadeFim}.`)
        return
      }

      if (!alvo) return
      const atualizado: ProdutorCadastro = {
        ...alvo,
        certificado: meta.status,
        certificadoPfx: pfx,
        certificadoSenha: senha,
        certificadoArquivo: arquivo || alvo.certificadoArquivo || 'certificado.pfx',
        certificadoTitular: meta.titular,
        certificadoDocumento: meta.documento,
        certificadoValidadeIso: meta.validadeFimIso,
        certificadoDocDiverge: diverge,
        vencimento: meta.validadeFim,
        diasVencimento: meta.diasRestantes,
      }
      persistir(produtores.map((item) => (item.id === alvo.id ? atualizado : item)))
      fechar()
      avisar(`Certificado A1 de ${alvo.nome} cadastrado. Válido até ${meta.validadeFim}.`)
    } catch {
      setErro('Falha ao salvar o certificado.')
    } finally {
      setSalvando(false)
    }
  }

  function remover(item: ProdutorCadastro) {
    if (!window.confirm(`Remover o certificado A1 de ${item.nome}?`)) return
    persistir(
      produtores.map((atual) =>
        atual.id === item.id
          ? {
              ...atual,
              certificado: 'sem',
              certificadoPfx: undefined,
              certificadoSenha: undefined,
              certificadoArquivo: undefined,
              certificadoTitular: undefined,
              certificadoDocumento: undefined,
              certificadoValidadeIso: undefined,
              certificadoDocDiverge: false,
              vencimento: undefined,
              diasVencimento: undefined,
            }
          : atual,
      ),
    )
    avisar('Certificado removido.')
  }

  const visiveis = produtores.filter((item) => {
    if (item.ativo === false) return false
    const q = busca.trim().toLowerCase()
    if (!q) return true
    return [item.nome, item.documento, item.certificadoArquivo || ''].some((valor) =>
      valor.toLowerCase().includes(q),
    )
  })

  const modalAberto = Boolean(alvo) || modoNovo

  return (
    <main className="p-4 md:p-6">
      <PageTitle>Certificados digitais</PageTitle>
      <p className="mt-1 max-w-2xl text-sm text-[#5b625f]">
        Cadastre o certificado A1 (.pfx) e a senha do produtor. Sem o A1 válido a emissão e a consulta no
        Sintegra não chegam à SEFAZ.
      </p>
      <Panel>
        <Toolbar>
          <SearchField value={busca} onChange={setBusca} placeholder="Buscar produtor" />
          <PrimaryButton onClick={abrirNovoComCert}>Anexar certificado A1</PrimaryButton>
        </Toolbar>
        <DataTable>
          <thead>
            <tr>
              <Th>Produtor</Th>
              <Th>CPF/CNPJ</Th>
              <Th>Arquivo</Th>
              <Th>Vencimento</Th>
              <Th>Status</Th>
              <Th>Ações</Th>
            </tr>
          </thead>
          <tbody>
            {carregando && (
              <tr>
                <td className="px-3 py-4 text-sm text-[#6b726e]" colSpan={6}>
                  Carregando produtores…
                </td>
              </tr>
            )}
            {!carregando && visiveis.length === 0 && (
              <tr>
                <td className="px-3 py-6 text-sm text-[#6b726e]" colSpan={6}>
                  <p className="font-semibold text-[#2b2f2d]">Nenhum produtor com certificado nesta conta.</p>
                  <p className="mt-1">
                    Clique em <strong>Anexar certificado A1</strong> para cadastrar o produtor e o arquivo
                    .pfx de uma vez (necessário para o Sintegra).
                  </p>
                </td>
              </tr>
            )}
            {visiveis.map((item) => (
              <tr key={item.id} className="hover:bg-[#f8faf9]">
                <Td className="font-semibold">{item.nome}</Td>
                <Td>{item.documento}</Td>
                <Td>{item.certificadoArquivo || '—'}</Td>
                <Td>{item.vencimento || '—'}</Td>
                <Td>{badge(item)}</Td>
                <Td>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => abrir(item)}
                      className="rounded-lg border border-[#1fa34a] px-3 py-1.5 text-xs font-bold text-[#1fa34a] hover:bg-[#e8f7ee]"
                    >
                      {item.certificadoPfx ? 'Trocar A1' : 'Cadastrar A1'}
                    </button>
                    {item.certificadoPfx && (
                      <button
                        type="button"
                        onClick={() => remover(item)}
                        className="rounded-lg px-3 py-1.5 text-xs font-bold text-[#8a1f15] hover:bg-[#fde8e6]"
                      >
                        Remover
                      </button>
                    )}
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      </Panel>

      {modalAberto && (
        <Modal
          title={
            modoNovo
              ? 'Anexar certificado A1'
              : alvo?.certificadoPfx
                ? 'Trocar certificado A1'
                : 'Cadastrar certificado A1'
          }
          onClose={fechar}
          footer={
            <>
              <GhostButton onClick={fechar}>Cancelar</GhostButton>
              <GhostButton onClick={() => void validar()} disabled={validando || salvando}>
                {validando ? 'Validando…' : 'Validar'}
              </GhostButton>
              <NextButton onClick={() => void salvar()} disabled={validando || salvando || !pfx}>
                {salvando ? 'Salvando…' : modoNovo ? 'Salvar produtor + A1' : 'Salvar certificado'}
              </NextButton>
            </>
          }
        >
          {modoNovo ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block sm:col-span-2">
                <span className="text-sm font-semibold text-[#2b2f2d]">Nome do produtor</span>
                <input
                  value={nomeNovo}
                  onChange={(e) => setNomeNovo(e.target.value)}
                  className="mt-1.5 h-11 w-full rounded-lg border border-[#d7dbd8] px-3 text-sm outline-none focus:border-[#1fa34a]"
                  placeholder="Nome completo / razão social"
                />
              </label>
              <label className="block">
                <span className="text-sm font-semibold text-[#2b2f2d]">CPF/CNPJ</span>
                <input
                  value={docNovo}
                  onChange={(e) => setDocNovo(e.target.value)}
                  className="mt-1.5 h-11 w-full rounded-lg border border-[#d7dbd8] px-3 text-sm outline-none focus:border-[#1fa34a]"
                  placeholder="Pode preencher ao validar o A1"
                />
              </label>
              <label className="block">
                <span className="text-sm font-semibold text-[#2b2f2d]">UF</span>
                <input
                  value={ufNovo}
                  onChange={(e) => setUfNovo(e.target.value.toUpperCase().slice(0, 2))}
                  className="mt-1.5 h-11 w-full rounded-lg border border-[#d7dbd8] px-3 text-sm outline-none focus:border-[#1fa34a]"
                  maxLength={2}
                />
              </label>
            </div>
          ) : (
            <div className="rounded-xl bg-[#f4f6f5] p-4">
              <p className="text-sm font-bold text-[#1d201f]">{alvo?.nome}</p>
              <p className="text-sm text-[#5b625f]">CPF/CNPJ {alvo?.documento}</p>
            </div>
          )}

          <label className="mt-4 flex h-36 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-[#1fa34a] text-sm font-semibold text-[#1fa34a]">
            <Upload className="mb-2 size-6" />
            Pressione para buscar o certificado (.pfx / .p12)
            <input
              type="file"
              accept=".pfx,.p12"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = ''
                if (file) void lerArquivo(file)
              }}
            />
            {arquivo && <span className="mt-2 text-xs font-normal text-[#5b625f]">{arquivo}</span>}
          </label>

          <label className="mt-4 block">
            <span className="text-sm font-semibold text-[#2b2f2d]">Senha do certificado</span>
            <input
              type="password"
              value={senha}
              onChange={(event) => setSenha(event.target.value)}
              autoComplete="new-password"
              className="mt-1.5 h-11 w-full rounded-lg border border-[#d7dbd8] px-3 text-sm outline-none focus:border-[#1fa34a]"
            />
          </label>

          {info && (
            <div className="mt-4 rounded-xl border border-[#d7dbd8] bg-white p-4 text-sm">
              <div className="flex items-start gap-2">
                <BadgeCheck className="mt-0.5 size-5 text-[#1fa34a]" />
                <div>
                  <p className="font-bold text-[#1d201f]">{info.titular}</p>
                  {info.documento && <p className="text-[#5b625f]">Documento no A1: {info.documento}</p>}
                  <p className="mt-1 text-[#2b2f2d]">
                    Validade: {info.validadeInicio} até <strong>{info.validadeFim}</strong>
                  </p>
                  <p className="text-[#5b625f]">
                    {info.diasRestantes < 0
                      ? 'Certificado vencido'
                      : info.diasRestantes <= 30
                        ? `Vence em ${info.diasRestantes} dias`
                        : `${info.diasRestantes} dias restantes`}
                  </p>
                </div>
              </div>
            </div>
          )}

          {avisoDocumento && (
            <div className="mt-3 rounded-xl border border-[#f0c36a] bg-[#fff4d6] px-4 py-3 text-sm font-semibold text-[#8a5a00]">
              {avisoDocumento}
              <p className="mt-1 text-xs font-normal">
                Você pode salvar se for procuração ou matriz/filial — a divergência ficará sinalizada no cadastro.
              </p>
            </div>
          )}

          {erro && <p className="mt-3 text-sm font-semibold text-[#8a1f15]">{erro}</p>}
          {(validando || salvando) && (
            <p className="mt-3 inline-flex items-center gap-2 text-sm text-[#5b625f]">
              <Loader2 className="size-4 animate-spin" /> Processando certificado…
            </p>
          )}
        </Modal>
      )}

      <Toast message={toast.text} tick={toast.tick} />
    </main>
  )
}
