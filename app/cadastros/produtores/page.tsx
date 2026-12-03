'use client'

import { useEffect, useMemo, useState } from 'react'
import { BadgeCheck, Loader2 } from 'lucide-react'
import {
  DataTable,
  Field,
  FilterSelect,
  GhostButton,
  Modal,
  NextButton,
  PageShell, PageTitle,
  Panel,
  PrimaryButton,
  RowMenu,
  SearchField,
  Td,
  Th,
  Toast,
  Toggle,
  Toolbar,
} from '@/components/cadastro-ui'

import { mensagemDePayload, mensagemErroCatch, mensagemErroResposta } from '@/lib/api-cliente'
import { digitosIe } from '@/lib/ie-emitente'
import { listarMunicipios } from '@/lib/nfe/municipios'
import {
  CAD_PRODUTORES_KEY,
  produtoresIniciais,
  resolveCadastro,
  saveCadastro,
  type ProdutorCadastro,
} from '@/components/nota-fiscal/types'

const vazioDados = {
  nome: '',
  documento: '',
  inscricaoEstadual: '',
  outras: [] as string[],
  uf: 'PA',
  telefone: '',
  envioAutomatico: false,
}

const vazioEndereco = {
  cep: '',
  municipio: '',
  rua: '',
  numero: '',
  bairro: '',
  complemento: '',
}

function badge(produtor: ProdutorCadastro) {
  if (produtor.certificado === 'vencido') {
    return <span className="rounded-full bg-[#fde8e6] px-2.5 py-1 text-xs font-bold text-[#c5221f]">Vencido{produtor.vencimento ? ` · ${produtor.vencimento}` : ''}</span>
  }
  if (produtor.certificado === 'a-vencer') {
    return <span className="rounded-full bg-[#fff1e4] px-2.5 py-1 text-xs font-bold text-[#d97706]">Atenção · A vencer - {produtor.diasVencimento ?? 0} dias</span>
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

function formatarCepInput(valor: string): string {
  const d = valor.replace(/\D/g, '').slice(0, 8)
  if (d.length <= 5) return d
  return `${d.slice(0, 5)}-${d.slice(5)}`
}

export default function ProdutoresPage() {
  const [produtores, setProdutores] = useState<ProdutorCadastro[]>([])
  const [busca, setBusca] = useState('')
  const [filtro, setFiltro] = useState('ativos')
  const [menu, setMenu] = useState<string | null>(null)
  const [passo, setPasso] = useState<'dados' | 'endereco' | 'certificado' | 'ver' | null>(null)
  const [editando, setEditando] = useState<ProdutorCadastro | null>(null)
  const [form, setForm] = useState(vazioDados)
  const [endereco, setEndereco] = useState(vazioEndereco)
  const [erros, setErros] = useState(false)
  const [erroIe, setErroIe] = useState('')
  const [arquivo, setArquivo] = useState('')
  const [pfx, setPfx] = useState('')
  const [senha, setSenha] = useState('')
  const [toast, setToast] = useState({ text: '', tick: 0 })
  const [buscandoSintegra, setBuscandoSintegra] = useState(false)
  const [buscandoCep, setBuscandoCep] = useState(false)
  const [validandoCert, setValidandoCert] = useState(false)
  const [erroCert, setErroCert] = useState('')
  const [infoCert, setInfoCert] = useState<{
    titular: string
    documento?: string
    validadeFim: string
    validadeFimIso?: string
    diasRestantes: number
    status: 'cadastrado' | 'a-vencer' | 'vencido'
    confereDocumento?: boolean
  } | null>(null)
  const [avisoDocCert, setAvisoDocCert] = useState('')

  const municipiosUf = useMemo(
    () => listarMunicipios().filter((item) => item.uf === form.uf.toUpperCase()).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
    [form.uf],
  )

  useEffect(() => {
    setProdutores(
      resolveCadastro(CAD_PRODUTORES_KEY, produtoresIniciais, (items) => items.some((item) => !item.uf && !item.certificado)),
    )
  }, [])

  function persistir(next: ProdutorCadastro[]) {
    setProdutores(next)
    saveCadastro(CAD_PRODUTORES_KEY, next)
  }

  function avisar(text: string) {
    setToast({ text, tick: Date.now() })
  }

  const visiveis = produtores.filter((item) => {
    const ativo = item.ativo !== false
    if (filtro === 'ativos' && !ativo) return false
    if (filtro === 'inativos' && ativo) return false
    const q = busca.trim().toLowerCase()
    if (!q) return true
    return [item.nome, item.documento, item.inscricaoEstadual, ...(item.inscricoesEstaduais || [])].some((valor) => valor.toLowerCase().includes(q))
  })

  function abrirNovo() {
    setEditando(null)
    setForm(vazioDados)
    setEndereco(vazioEndereco)
    setErroIe('')
    setErros(false)
    setArquivo('')
    setPfx('')
    setSenha('')
    setPasso('dados')
  }

  function abrirEdicao(item: ProdutorCadastro) {
    setEditando(item)
    setForm({
      nome: item.nome,
      documento: item.documento,
      inscricaoEstadual: item.inscricaoEstadual,
      outras: [...(item.inscricoesEstaduais || [])],
      uf: item.uf || 'PA',
      telefone: item.telefone || '',
      envioAutomatico: Boolean(item.envioAutomatico),
    })
    setEndereco({
      cep: item.cep || '',
      municipio: item.municipio || '',
      rua: item.endereco || '',
      numero: item.numero || '',
      bairro: item.bairro || '',
      complemento: item.complemento || '',
    })
    setErros(false)
    setErroIe('')
    setArquivo('')
    setPfx('')
    setSenha('')
    setPasso('dados')
  }

  function outrasLimpas(): string[] | null {
    const vistas = new Set<string>()
    const principal = digitosIe(form.inscricaoEstadual)
    if (principal.length >= 2) vistas.add(principal)
    const saida: string[] = []
    for (const item of form.outras) {
      const texto = item.trim()
      if (!texto) continue
      const digitos = digitosIe(texto)
      if (digitos.length < 2 || vistas.has(digitos)) return null
      vistas.add(digitos)
      saida.push(texto)
    }
    return saida
  }

  async function consultarSintegra(opcoes?: { silencioso?: boolean }) {
    const documento = form.documento.trim()
    const ie = form.inscricaoEstadual.trim()
    if (!documento && !ie) {
      if (!opcoes?.silencioso) avisar('Informe CPF/CNPJ ou IE para consultar o Sintegra.')
      return false
    }
    setBuscandoSintegra(true)
    try {
      const res = await fetch('/api/sintegra/consultar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documento,
          ie,
          uf: form.uf,
          produtorIdCert: editando?.id,
          certificadoPfx: pfx || editando?.certificadoPfx,
          certificadoSenha: senha || editando?.certificadoSenha,
        }),
      })
      const json = (await res.json()) as {
        ok?: boolean
        erro?: string
        aviso?: string
        dados?: {
          nome?: string
          documento?: string
          inscricaoEstadual?: string
          inscricoesEstaduais?: string[]
          uf?: string
          telefone?: string
          cep?: string
          municipio?: string
          rua?: string
          numero?: string
          bairro?: string
          complemento?: string
        }
      }
      if (!res.ok || !json.dados) {
        if (!opcoes?.silencioso) {
          avisar(
            mensagemDePayload(json) ||
              (await mensagemErroResposta(res, 'Consulta ao Sintegra sem retorno.')),
          )
        }
        return false
      }
      const dados = json.dados
      setForm((atual) => ({
        ...atual,
        nome: dados.nome || atual.nome,
        documento: dados.documento || atual.documento,
        inscricaoEstadual: dados.inscricaoEstadual || atual.inscricaoEstadual,
        outras: dados.inscricoesEstaduais?.length ? dados.inscricoesEstaduais : atual.outras,
        uf: dados.uf || atual.uf,
        telefone: dados.telefone || atual.telefone,
      }))
      setEndereco((atual) => ({
        cep: dados.cep || atual.cep,
        municipio: dados.municipio || atual.municipio,
        rua: dados.rua || atual.rua,
        numero: dados.numero || atual.numero || 'SN',
        bairro: dados.bairro || atual.bairro,
        complemento: dados.complemento || atual.complemento,
      }))
      avisar(json.aviso || 'Endereço preenchido pelo Sintegra/SEFAZ.')
      return true
    } catch (erro) {
      if (!opcoes?.silencioso) avisar(mensagemErroCatch(erro, 'Não foi possível consultar o Sintegra.'))
      return false
    } finally {
      setBuscandoSintegra(false)
    }
  }

  async function consultarCep(valor: string) {
    const digitos = valor.replace(/\D/g, '')
    if (digitos.length !== 8) return
    setBuscandoCep(true)
    try {
      const res = await fetch('/api/sintegra/consultar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cep: digitos }),
      })
      const json = (await res.json()) as {
        ok?: boolean
        erro?: string
        dados?: { cep?: string; municipio?: string; rua?: string; bairro?: string; complemento?: string; uf?: string }
      }
      if (!res.ok || !json.dados) {
        avisar(
          mensagemDePayload(json) || (await mensagemErroResposta(res, 'CEP não encontrado.')),
        )
        return
      }
      setEndereco((atual) => ({
        ...atual,
        cep: json.dados?.cep || atual.cep,
        municipio: json.dados?.municipio || atual.municipio,
        rua: json.dados?.rua || atual.rua,
        bairro: json.dados?.bairro || atual.bairro,
        complemento: json.dados?.complemento || atual.complemento,
      }))
      if (json.dados.uf) setForm((atual) => ({ ...atual, uf: json.dados!.uf! }))
    } catch {
      avisar('Falha ao consultar o CEP.')
    } finally {
      setBuscandoCep(false)
    }
  }

  async function avancarDados() {
    const outras = outrasLimpas()
    if (!form.documento.trim() || !form.nome.trim() || !form.inscricaoEstadual.trim() || !outras) {
      setErros(true)
      setErroIe(outras ? '' : 'Cada IE extra precisa ser um número diferente da IE principal.')
      return
    }
    setErroIe('')
    setForm((atual) => ({ ...atual, outras }))
    const temEndereco = Boolean(endereco.cep || endereco.rua || endereco.municipio)
    if (!temEndereco) await consultarSintegra({ silencioso: true })
    setPasso('endereco')
  }

  async function salvar(certificado: ProdutorCadastro['certificado']) {
    if (!endereco.cep.trim() || !endereco.municipio.trim() || !endereco.rua.trim() || !endereco.numero.trim() || !endereco.bairro.trim()) {
      setErros(true)
      setPasso('endereco')
      return
    }

    let status = certificado
    let pfxFinal = pfx || editando?.certificadoPfx
    let senhaFinal = senha || editando?.certificadoSenha
    let arquivoFinal = arquivo || editando?.certificadoArquivo
    let vencimento = editando?.vencimento
    let diasVencimento = editando?.diasVencimento
    let metaTitular = editando?.certificadoTitular
    let metaDocumento = editando?.certificadoDocumento
    let metaValidadeIso = editando?.certificadoValidadeIso
    let metaDiverge = editando?.certificadoDocDiverge

    if (passo === 'certificado' && arquivo) {
      if (!senha.trim()) {
        setErros(true)
        setErroCert('Informe a senha do certificado.')
        return
      }
      setValidandoCert(true)
      setErroCert('')
      setAvisoDocCert('')
      try {
        const res = await fetch('/api/certificados/validar', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pfx, senha, documento: form.documento }),
        })
        const json = (await res.json()) as {
          ok?: boolean
          erro?: string
          avisoDocumento?: string | null
          documentoDivergente?: boolean
          info?: {
            titular: string
            documento?: string
            validadeFim: string
            validadeFimIso?: string
            diasRestantes: number
            status: 'cadastrado' | 'a-vencer' | 'vencido'
            confereDocumento?: boolean
          }
        }
        if (!res.ok || !json.info) {
          setErroCert(
            mensagemDePayload(json) ||
              (await mensagemErroResposta(res, 'Não foi possível validar o certificado A1.')),
          )
          if (json.info) setInfoCert(json.info)
          if (json.avisoDocumento) setAvisoDocCert(json.avisoDocumento)
          return
        }
        setInfoCert(json.info)
        if (json.avisoDocumento) setAvisoDocCert(json.avisoDocumento)
        status = json.info.status
        pfxFinal = pfx
        senhaFinal = senha
        arquivoFinal = arquivo
        vencimento = json.info.validadeFim
        diasVencimento = json.info.diasRestantes
        metaTitular = json.info.titular
        metaDocumento = json.info.documento
        metaValidadeIso = json.info.validadeFimIso
        metaDiverge = Boolean(json.documentoDivergente) || json.info.confereDocumento === false
      } catch (erro) {
        setErroCert(mensagemErroCatch(erro, 'Não foi possível validar o certificado A1.'))
        return
      } finally {
        setValidandoCert(false)
      }
    }

    if (status === 'vencido') {
      setErroCert(`Este certificado venceu em ${vencimento || '—'}.`)
      return
    }

    const base: ProdutorCadastro = {
      id: editando?.id ?? crypto.randomUUID(),
      nome: form.nome.trim(),
      documento: form.documento.trim(),
      inscricaoEstadual: form.inscricaoEstadual.trim(),
      inscricoesEstaduais: form.outras,
      telefone: form.telefone.trim(),
      endereco: endereco.rua.trim(),
      cep: endereco.cep.trim(),
      bairro: endereco.bairro.trim(),
      municipio: endereco.municipio.trim(),
      numero: endereco.numero.trim(),
      complemento: endereco.complemento.trim(),
      uf: form.uf,
      envioAutomatico: form.envioAutomatico,
      ativo: true,
      certificado: status,
      certificadoPfx: pfxFinal,
      certificadoSenha: senhaFinal,
      certificadoArquivo: arquivoFinal,
      certificadoTitular: metaTitular,
      certificadoDocumento: metaDocumento,
      certificadoValidadeIso: metaValidadeIso,
      certificadoDocDiverge: metaDiverge,
      diasVencimento,
      vencimento,
    }
    const next = editando ? produtores.map((item) => (item.id === editando.id ? base : item)) : [base, ...produtores]
    persistir(next)
    setPasso(null)
    avisar(editando ? 'Produtor atualizado com sucesso!' : 'Produtor cadastrado com sucesso!')
  }

  function salvarEndereco() {
    if (!endereco.cep.trim() || !endereco.municipio.trim() || !endereco.rua.trim() || !endereco.numero.trim() || !endereco.bairro.trim()) {
      setErros(true)
      return
    }
    setErros(false)
    setPasso('certificado')
  }

  function inativar(item: ProdutorCadastro) {
    persistir(produtores.map((atual) => (atual.id === item.id ? { ...atual, ativo: false } : atual)))
    avisar('Produtor inativado com sucesso!')
  }

  const alvo = produtores.find((item) => item.id === editando?.id) ?? editando
  const cidadeValor = endereco.municipio
    ? municipiosUf.some((item) => item.nome === endereco.municipio)
      ? endereco.municipio
      : endereco.municipio
    : ''

  return (
    <PageShell>
      <PageTitle>Produtores do grupo e certificados</PageTitle>
      <Panel>
        <Toolbar>
          <SearchField value={busca} onChange={setBusca} placeholder="Buscar por nome, CPF/CNPJ ou inscrição estadual" />
          <FilterSelect
            value={filtro}
            onChange={setFiltro}
            options={[
              { value: 'ativos', label: 'Ativos' },
              { value: 'inativos', label: 'Inativos' },
              { value: 'todos', label: 'Todos' },
            ]}
          />
          <PrimaryButton onClick={abrirNovo}>Novo produtor do grupo</PrimaryButton>
        </Toolbar>
        <DataTable>
          <thead>
            <tr>
              <Th>Produtor</Th>
              <Th>CPF/CNPJ</Th>
              <Th>UF</Th>
              <Th>IE</Th>
              <Th>Certificado digital</Th>
              <Th>Ações</Th>
            </tr>
          </thead>
          <tbody>
            {visiveis.map((item) => (
              <tr key={item.id} className="hover:bg-[#f8faf9]">
                <Td className="font-semibold">{item.nome}</Td>
                <Td>{item.documento}</Td>
                <Td>{item.uf || '—'}</Td>
                <Td>{[item.inscricaoEstadual, ...(item.inscricoesEstaduais || [])].filter(Boolean).join(', ')}</Td>
                <Td>{badge(item)}</Td>
                <Td>
                  <RowMenu
                    open={menu === item.id}
                    onToggle={() => setMenu(menu === item.id ? null : item.id)}
                    onClose={() => setMenu(null)}
                    items={[
                      {
                        label: item.certificadoPfx ? 'Ver certificado' : 'Cadastrar certificado A1',
                        onClick: () => {
                          if (item.certificadoPfx) {
                            setEditando(item)
                            setPasso('ver')
                            return
                          }
                          setEditando(item)
                          setForm({
                            nome: item.nome,
                            documento: item.documento,
                            inscricaoEstadual: item.inscricaoEstadual,
                            outras: [...(item.inscricoesEstaduais || [])],
                            uf: item.uf || 'PA',
                            telefone: item.telefone || '',
                            envioAutomatico: Boolean(item.envioAutomatico),
                          })
                          setEndereco({
                            cep: item.cep || '',
                            municipio: item.municipio || '',
                            rua: item.endereco || '',
                            numero: item.numero || '',
                            bairro: item.bairro || '',
                            complemento: item.complemento || '',
                          })
                          setArquivo('')
                          setPfx('')
                          setSenha('')
                          setInfoCert(null)
                          setErroCert('')
                          setErros(false)
                          setPasso('certificado')
                        },
                      },
                      { label: 'Editar produtor', onClick: () => abrirEdicao(item) },
                      { label: 'Inativar produtor', onClick: () => inativar(item), danger: true },
                    ]}
                  />
                </Td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      </Panel>

      {passo === 'dados' && (
        <Modal
          title={editando ? 'Editar produtor' : 'Novo produtor'}
          onClose={() => setPasso(null)}
          footer={
            <>
              <GhostButton onClick={() => setPasso(null)}>Cancelar</GhostButton>
              <NextButton onClick={() => void avancarDados()} disabled={buscandoSintegra}>
                {buscandoSintegra ? 'Consultando…' : 'Próximo'}
              </NextButton>
            </>
          }
        >
          <div className="grid gap-4">
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-0 flex-1">
                <Field
                  label="CPF/CNPJ"
                  required
                  error={erros && !form.documento.trim()}
                  value={form.documento}
                  onChange={(documento) => setForm((atual) => ({ ...atual, documento }))}
                />
              </div>
              <button
                type="button"
                disabled={buscandoSintegra}
                onClick={() => void consultarSintegra()}
                className="mb-1 inline-flex h-11 items-center gap-2 rounded-lg border border-[#1fa34a] px-4 text-sm font-bold text-[#1fa34a] hover:bg-[#e8f7ee] disabled:opacity-60"
              >
                {buscandoSintegra ? <Loader2 className="size-4 animate-spin" /> : null}
                Buscar no Sintegra
              </button>
            </div>
            <Field label="Nome" required error={erros && !form.nome.trim()} value={form.nome} onChange={(nome) => setForm((atual) => ({ ...atual, nome }))} />
            <Field
              label="IE principal do produtor"
              required
              error={erros && !form.inscricaoEstadual.trim()}
              value={form.inscricaoEstadual}
              onChange={(inscricaoEstadual) => setForm((atual) => ({ ...atual, inscricaoEstadual }))}
            />
            <div className="grid gap-3">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-semibold text-[#2b2f2d]">Outras inscrições estaduais</span>
                <button
                  type="button"
                  className="text-sm font-semibold text-[#1fa34a]"
                  onClick={() => setForm((atual) => ({ ...atual, outras: [...atual.outras, ''] }))}
                >
                  Adicionar IE
                </button>
              </div>
              {form.outras.map((ie, indice) => (
                <div key={indice} className="flex items-end gap-2">
                  <div className="min-w-0 flex-1">
                    <Field
                      label={`IE ${indice + 2}`}
                      error={erros && Boolean(erroIe) && !digitosIe(ie)}
                      value={ie}
                      onChange={(valor) => setForm((atual) => ({
                        ...atual,
                        outras: atual.outras.map((item, posicao) => (posicao === indice ? valor : item)),
                      }))}
                    />
                  </div>
                  <button
                    type="button"
                    className="mb-1 h-11 px-2 text-sm font-semibold text-[#8a1f15]"
                    onClick={() => setForm((atual) => ({ ...atual, outras: atual.outras.filter((_, posicao) => posicao !== indice) }))}
                  >
                    Remover
                  </button>
                </div>
              ))}
              {erroIe && <p className="text-sm text-[#8a1f15]">{erroIe}</p>}
            </div>
            <label className="block">
              <span className="text-sm font-semibold text-[#2b2f2d]">UF</span>
              <input
                value={form.uf}
                onChange={(event) => setForm((atual) => ({ ...atual, uf: event.target.value.toUpperCase().slice(0, 2) }))}
                className="mt-1.5 h-11 w-full rounded-lg border border-[#d7dbd8] px-3 text-sm outline-none focus:border-[#1fa34a]"
              />
            </label>
            <Field label="Telefone" value={form.telefone} onChange={(telefone) => setForm((atual) => ({ ...atual, telefone }))} />
            <Toggle checked={form.envioAutomatico} onChange={(envioAutomatico) => setForm((atual) => ({ ...atual, envioAutomatico }))} label="Contato e envio automático das notas" />
          </div>
        </Modal>
      )}

      {passo === 'endereco' && (
        <Modal
          title={editando ? 'Editar produtor' : 'Novo produtor'}
          onClose={() => setPasso(null)}
          footer={
            <>
              <GhostButton onClick={() => setPasso('dados')}>Voltar</GhostButton>
              <NextButton onClick={salvarEndereco}>Salvar</NextButton>
            </>
          }
        >
          <p className="mb-4 text-sm font-semibold text-[#1a8f40]">Endereço</p>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="relative">
              <Field
                label="CEP"
                required
                error={erros && !endereco.cep.trim()}
                value={endereco.cep}
                onChange={(cep) => setEndereco((atual) => ({ ...atual, cep: formatarCepInput(cep) }))}
              />
              <button
                type="button"
                disabled={buscandoCep}
                onClick={() => void consultarCep(endereco.cep)}
                className="absolute right-2 top-8 text-xs font-bold text-[#1fa34a]"
              >
                {buscandoCep ? '…' : 'Buscar'}
              </button>
            </div>
            <label className="block">
              <span className="text-sm font-semibold text-[#2b2f2d]">
                Cidade/UF <span className="text-[#d93025]">*</span>
              </span>
              <select
                value={cidadeValor}
                onChange={(event) => setEndereco((atual) => ({ ...atual, municipio: event.target.value }))}
                className={`mt-1.5 h-11 w-full rounded-lg border px-3 text-sm outline-none focus:border-[#1fa34a] ${
                  erros && !endereco.municipio.trim() ? 'border-[#d93025]' : 'border-[#d7dbd8]'
                }`}
              >
                <option value="">Selecione a cidade</option>
                {cidadeValor && !municipiosUf.some((item) => item.nome === cidadeValor) && (
                  <option value={cidadeValor}>{cidadeValor} - {form.uf}</option>
                )}
                {municipiosUf.map((item) => (
                  <option key={item.codigo} value={item.nome}>
                    {item.nome} - {item.uf}
                  </option>
                ))}
              </select>
            </label>
            <Field
              label="Rua"
              required
              error={erros && !endereco.rua.trim()}
              value={endereco.rua}
              onChange={(rua) => setEndereco((atual) => ({ ...atual, rua }))}
            />
            <Field
              label="Numero"
              required
              error={erros && !endereco.numero.trim()}
              value={endereco.numero}
              onChange={(numero) => setEndereco((atual) => ({ ...atual, numero }))}
            />
            <Field
              label="Bairro"
              required
              error={erros && !endereco.bairro.trim()}
              value={endereco.bairro}
              onChange={(bairro) => setEndereco((atual) => ({ ...atual, bairro }))}
            />
            <Field
              label="Complemento"
              placeholder="Informe o complemento"
              value={endereco.complemento}
              onChange={(complemento) => setEndereco((atual) => ({ ...atual, complemento }))}
            />
          </div>
          <button
            type="button"
            disabled={buscandoSintegra}
            onClick={() => void consultarSintegra()}
            className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-[#1fa34a] disabled:opacity-60"
          >
            {buscandoSintegra ? <Loader2 className="size-4 animate-spin" /> : null}
            Atualizar pelo Sintegra
          </button>
        </Modal>
      )}

      {passo === 'certificado' && (
        <Modal
          title="Certificado A1"
          onClose={() => setPasso(null)}
          footer={
            <>
              <GhostButton
                onClick={() => void salvar(editando?.certificadoPfx ? editando.certificado ?? 'sem' : 'sem')}
                disabled={validandoCert}
              >
                {editando?.certificadoPfx ? 'Manter o atual' : 'Cadastrar depois'}
              </GhostButton>
              <NextButton
                onClick={() => void salvar(arquivo ? 'cadastrado' : (editando?.certificado ?? 'sem'))}
                disabled={validandoCert || (!arquivo && !editando?.certificadoPfx)}
              >
                {validandoCert ? 'Validando…' : 'Salvar'}
              </NextButton>
            </>
          }
        >
          <p className="text-sm text-[#5b625f]">Insira o certificado A1 de {form.nome || 'o produtor'}</p>
          <p className="mt-1 text-sm font-semibold text-[#2b2f2d]">Documento {form.documento}</p>
          <label className="mt-4 flex h-36 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-[#1fa34a] text-sm font-semibold text-[#1fa34a]">
            Pressione para buscar o certificado (.pfx / .p12)
            <input
              type="file"
              accept=".pfx,.p12"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = ''
                if (!file) return
                setArquivo(file.name)
                setInfoCert(null)
                setAvisoDocCert('')
                setErroCert('')
                const leitor = new FileReader()
                leitor.onload = () => {
                  const resultado = String(leitor.result || '')
                  setPfx(resultado.includes(',') ? resultado.split(',')[1] || '' : resultado)
                }
                leitor.readAsDataURL(file)
              }}
            />
            {arquivo && <span className="mt-2 text-xs font-normal text-[#5b625f]">{arquivo}</span>}
            {!arquivo && editando?.certificadoArquivo && (
              <span className="mt-2 text-xs font-normal text-[#5b625f]">Atual: {editando.certificadoArquivo}</span>
            )}
          </label>
          <label className="mt-4 block">
            <span className="text-sm font-semibold text-[#2b2f2d]">Senha do certificado</span>
            <input
              type="password"
              value={senha}
              autoComplete="new-password"
              onChange={(event) => {
                setSenha(event.target.value)
                setErroCert('')
              }}
              className="mt-1.5 h-11 w-full rounded-lg border border-[#d7dbd8] px-3 text-sm outline-none focus:border-[#1fa34a]"
            />
            {(erroCert || (erros && arquivo && !senha.trim())) && (
              <span className="mt-1 block text-xs font-semibold text-[#c2410c]">
                {erroCert || 'Informe a senha do certificado.'}
              </span>
            )}
          </label>
          {infoCert && (
            <div className="mt-4 rounded-xl bg-[#e8f7ee] px-4 py-3 text-sm text-[#1a8f40]">
              <p className="font-bold">{infoCert.titular}</p>
              <p>Válido até {infoCert.validadeFim} · {infoCert.diasRestantes} dias restantes</p>
              {infoCert.documento ? <p className="mt-1 text-xs">CPF/CNPJ no A1: {infoCert.documento}</p> : null}
            </div>
          )}
          {avisoDocCert && (
            <div className="mt-3 rounded-xl border border-[#f0c36a] bg-[#fff4d6] px-4 py-3 text-sm font-semibold text-[#8a5a00]">
              {avisoDocCert}
              <p className="mt-1 text-xs font-normal">
                Você pode salvar mesmo assim se for procuração ou matriz/filial — o sistema sinalizará a divergência.
              </p>
            </div>
          )}
        </Modal>
      )}

      {passo === 'ver' && alvo && (
        <Modal
          title="Certificado digital"
          onClose={() => setPasso(null)}
          footer={
            <button
              type="button"
              onClick={() => {
                setForm({
                  nome: alvo.nome,
                  documento: alvo.documento,
                  inscricaoEstadual: alvo.inscricaoEstadual,
                  outras: [...(alvo.inscricoesEstaduais || [])],
                  uf: alvo.uf || 'PA',
                  telefone: alvo.telefone || '',
                  envioAutomatico: Boolean(alvo.envioAutomatico),
                })
                setEndereco({
                  cep: alvo.cep || '',
                  municipio: alvo.municipio || '',
                  rua: alvo.endereco || '',
                  numero: alvo.numero || '',
                  bairro: alvo.bairro || '',
                  complemento: alvo.complemento || '',
                })
                setArquivo('')
                setPfx('')
                setSenha('')
                setPasso('certificado')
              }}
              className="rounded-lg border border-[#1fa34a] px-5 py-2.5 text-sm font-bold text-[#1fa34a]"
            >
              Trocar certificado
            </button>
          }
        >
          <div className="rounded-xl bg-[#f4f6f5] p-5">
            <BadgeCheck className="size-8 text-[#1fa34a]" />
            <p className="mt-3 text-lg font-bold text-[#1d201f]">{alvo.nome}</p>
            <p className="text-sm text-[#5b625f]">{alvo.documento}</p>
            <p className="mt-3 text-sm font-semibold text-[#2b2f2d]">Vencimento {alvo.vencimento || '—'}</p>
            {alvo.certificado === 'vencido' && (
              <p className="mt-2 rounded-md bg-[#fde8e6] px-3 py-2 text-sm font-semibold text-[#c5221f]">
                Certificado vencido em {alvo.vencimento || '—'}
              </p>
            )}
            {alvo.certificado === 'a-vencer' && (
              <p className="mt-2 rounded-md bg-[#fff6d8] px-3 py-2 text-sm font-semibold text-[#a16207]">
                Vencimento em {alvo.diasVencimento ?? 0} dias
              </p>
            )}
            {(alvo.certificado === 'sem' || !alvo.certificado) && (
              <p className="mt-2 text-sm text-[#6b726e]">Sem certificado cadastrado.</p>
            )}
            {alvo.certificadoPfx && (
              <p className="mt-2 text-sm text-[#1a8f40]">Arquivo {alvo.certificadoArquivo || 'A1'} pronto para transmitir.</p>
            )}
            {alvo.certificado && alvo.certificado !== 'sem' && !alvo.certificadoPfx && (
              <p className="mt-2 text-sm text-[#a16207]">O arquivo A1 ainda não foi carregado. Sem ele a nota não chega na SEFAZ.</p>
            )}
          </div>
        </Modal>
      )}

      <Toast message={toast.text} tick={toast.tick} />
    </PageShell>
  )
}
