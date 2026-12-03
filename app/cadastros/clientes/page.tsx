'use client'

import { useEffect, useMemo, useState } from 'react'
import { Loader2 } from 'lucide-react'
import {
  DataTable,
  Field,
  GhostButton,
  ListCard,
  ListCardActionButton,
  ListCardActions,
  ListCardHeader,
  ListCardMeta,
  Modal,
  NextButton,
  PageShell,
  PageTitle,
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
import { listarMunicipios } from '@/lib/nfe/municipios'
import {
  CAD_CLIENTES_KEY,
  clientesIniciais,
  resolveCadastro,
  saveCadastro,
  type ClienteCadastro,
} from '@/components/nota-fiscal/types'

const vazioDados = {
  nome: '',
  documento: '',
  inscricaoEstadual: '',
  indicadorIe: 'Contribuinte ICMS',
  uf: 'PA',
  telefone: '',
  email: '',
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

function formatarCepInput(valor: string): string {
  const d = valor.replace(/\D/g, '').slice(0, 8)
  if (d.length <= 5) return d
  return `${d.slice(0, 5)}-${d.slice(5)}`
}

function ufDoMunicipioUf(valor: string): string {
  const partes = valor.split(/[/|-]/).map((item) => item.trim()).filter(Boolean)
  const uf = partes[partes.length - 1] || ''
  return uf.length === 2 ? uf.toUpperCase() : 'PA'
}

function municipioDoMunicipioUf(valor: string): string {
  const partes = valor.split(/[/|-]/).map((item) => item.trim()).filter(Boolean)
  if (partes.length >= 2) return partes.slice(0, -1).join(' - ')
  return valor
}

export default function ClientesPage() {
  const [itens, setItens] = useState<ClienteCadastro[]>([])
  const [busca, setBusca] = useState('')
  const [menu, setMenu] = useState<string | null>(null)
  const [passo, setPasso] = useState<'dados' | 'endereco' | null>(null)
  const [editando, setEditando] = useState<ClienteCadastro | null>(null)
  const [form, setForm] = useState(vazioDados)
  const [endereco, setEndereco] = useState(vazioEndereco)
  const [erros, setErros] = useState(false)
  const [toast, setToast] = useState({ text: '', tick: 0 })
  const [buscandoSintegra, setBuscandoSintegra] = useState(false)
  const [buscandoCep, setBuscandoCep] = useState(false)

  const municipiosUf = useMemo(
    () => listarMunicipios().filter((item) => item.uf === form.uf.toUpperCase()).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
    [form.uf],
  )

  useEffect(() => {
    setItens(resolveCadastro(CAD_CLIENTES_KEY, clientesIniciais, () => false))
  }, [])

  function persistir(next: ClienteCadastro[]) {
    setItens(next)
    saveCadastro(CAD_CLIENTES_KEY, next)
  }

  function avisar(text: string) {
    setToast({ text, tick: Date.now() })
  }

  function abrir(item?: ClienteCadastro) {
    setEditando(item ?? null)
    if (item) {
      const uf = item.uf || ufDoMunicipioUf(item.municipioUf) || 'PA'
      const municipio = item.municipio || municipioDoMunicipioUf(item.municipioUf)
      setForm({
        nome: item.nome,
        documento: item.documento,
        inscricaoEstadual: item.inscricaoEstadual,
        indicadorIe: item.indicadorIe || 'Contribuinte ICMS',
        uf,
        telefone: item.telefone || '',
        email: item.email || '',
        envioAutomatico: Boolean(item.envioAutomatico),
      })
      setEndereco({
        cep: item.cep || '',
        municipio,
        rua: item.endereco || '',
        numero: item.numero || '',
        bairro: item.bairro || '',
        complemento: item.complemento || '',
      })
    } else {
      setForm(vazioDados)
      setEndereco(vazioEndereco)
    }
    setErros(false)
    setPasso('dados')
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
          ie: ie && ie.toUpperCase() !== 'ISENTO' ? ie : undefined,
          uf: form.uf,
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
        inscricaoEstadual: dados.inscricaoEstadual || atual.inscricaoEstadual || (atual.indicadorIe.includes('isento') || atual.indicadorIe.includes('Não') ? 'ISENTO' : atual.inscricaoEstadual),
        uf: dados.uf || atual.uf,
        telefone: dados.telefone || atual.telefone,
        indicadorIe: dados.inscricaoEstadual
          ? 'Contribuinte ICMS'
          : atual.indicadorIe,
      }))
      setEndereco((atual) => ({
        cep: dados.cep || atual.cep,
        municipio: dados.municipio || atual.municipio,
        rua: dados.rua || atual.rua,
        numero: dados.numero || atual.numero || 'SN',
        bairro: dados.bairro || atual.bairro,
        complemento: dados.complemento || atual.complemento,
      }))
      avisar(json.aviso || 'Dados preenchidos pelo Sintegra/SEFAZ.')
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

  async function avancar() {
    if (!form.documento.trim() || !form.nome.trim() || !form.indicadorIe.trim() || !form.inscricaoEstadual.trim()) {
      setErros(true)
      return
    }
    const temEndereco = Boolean(endereco.cep || endereco.rua || endereco.municipio)
    if (!temEndereco) await consultarSintegra({ silencioso: true })
    setErros(false)
    setPasso('endereco')
  }

  function salvar() {
    if (!endereco.cep.trim() || !endereco.municipio.trim() || !endereco.rua.trim() || !endereco.numero.trim() || !endereco.bairro.trim()) {
      setErros(true)
      return
    }
    const municipioUf = `${endereco.municipio.trim()} - ${form.uf.trim().toUpperCase()}`
    const base: ClienteCadastro = {
      id: editando?.id ?? crypto.randomUUID(),
      nome: form.nome.trim(),
      documento: form.documento.trim(),
      inscricaoEstadual: form.inscricaoEstadual.trim(),
      indicadorIe: form.indicadorIe,
      municipioUf,
      endereco: endereco.rua.trim(),
      cep: endereco.cep.trim(),
      bairro: endereco.bairro.trim(),
      municipio: endereco.municipio.trim(),
      numero: endereco.numero.trim(),
      complemento: endereco.complemento.trim(),
      uf: form.uf.trim().toUpperCase(),
      telefone: form.telefone.trim(),
      email: form.email.trim(),
      envioAutomatico: form.envioAutomatico,
      ativo: true,
    }
    persistir(editando ? itens.map((item) => (item.id === editando.id ? base : item)) : [base, ...itens])
    setPasso(null)
    avisar(editando ? 'Cliente atualizado com sucesso!' : 'Cliente cadastrado com sucesso!')
  }

  const visiveis = itens.filter((item) => {
    if (item.ativo === false) return false
    const q = busca.trim().toLowerCase()
    if (!q) return true
    return [item.nome, item.documento, item.municipioUf, item.municipio || '', item.email].some((valor) =>
      valor.toLowerCase().includes(q),
    )
  })

  const cidadeValor = endereco.municipio

  return (
    <PageShell>
      <PageTitle>Clientes e fornecedores</PageTitle>
      <Panel>
        <Toolbar>
          <SearchField value={busca} onChange={setBusca} placeholder="Pesquisar pessoas" />
          <PrimaryButton onClick={() => abrir()}>Novo cliente ou fornecedor</PrimaryButton>
        </Toolbar>
        <ul className="grid min-w-0 gap-3 sm:hidden">
          {visiveis.map((item) => (
            <ListCard key={item.id}>
              <ListCardHeader title={item.nome} subtitle={item.documento} />
              <dl className="mt-3 space-y-1.5">
                <ListCardMeta label="IE" value={item.inscricaoEstadual || '—'} />
                <ListCardMeta
                  label="Município"
                  value={item.municipioUf || (item.municipio && item.uf ? `${item.municipio} - ${item.uf}` : '—')}
                />
              </dl>
              <ListCardActions className="grid-cols-2">
                <ListCardActionButton onClick={() => abrir(item)}>Editar</ListCardActionButton>
                <ListCardActionButton
                  danger
                  onClick={() => {
                    persistir(itens.map((atual) => (atual.id === item.id ? { ...atual, ativo: false } : atual)))
                    avisar('Pessoa inativada com sucesso!')
                  }}
                >
                  Inativar
                </ListCardActionButton>
              </ListCardActions>
            </ListCard>
          ))}
        </ul>
        <div className="hidden sm:block">
          <DataTable>
            <thead>
              <tr>
                <Th>Nome</Th>
                <Th>CPF/CNPJ</Th>
                <Th>IE</Th>
                <Th>Município/UF</Th>
                <Th>Ações</Th>
              </tr>
            </thead>
            <tbody>
              {visiveis.map((item) => (
                <tr key={item.id} className="hover:bg-[#f8faf9]">
                  <Td className="font-semibold">{item.nome}</Td>
                  <Td>{item.documento}</Td>
                  <Td>{item.inscricaoEstadual}</Td>
                  <Td>{item.municipioUf || (item.municipio && item.uf ? `${item.municipio} - ${item.uf}` : '—')}</Td>
                  <Td>
                    <RowMenu
                      open={menu === item.id}
                      onToggle={() => setMenu(menu === item.id ? null : item.id)}
                      onClose={() => setMenu(null)}
                      items={[
                        { label: 'Editar', onClick: () => abrir(item) },
                        {
                          label: 'Inativar',
                          danger: true,
                          onClick: () => {
                            persistir(itens.map((atual) => (atual.id === item.id ? { ...atual, ativo: false } : atual)))
                            avisar('Pessoa inativada com sucesso!')
                          },
                        },
                      ]}
                    />
                  </Td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        </div>
      </Panel>

      {passo === 'dados' && (
        <Modal
          title={editando ? 'Editar cliente / fornecedor' : 'Novo cliente / fornecedor'}
          onClose={() => setPasso(null)}
          footer={
            <>
              <GhostButton onClick={() => setPasso(null)}>Cancelar</GhostButton>
              <NextButton onClick={() => void avancar()} disabled={buscandoSintegra}>
                {buscandoSintegra ? 'Consultando…' : 'Próximo'}
              </NextButton>
            </>
          }
        >
          <p className="mb-4 text-sm font-semibold text-[#1a8f40]">Informações básicas</p>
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
            <Field
              label="Nome / Razão social"
              required
              error={erros && !form.nome.trim()}
              value={form.nome}
              onChange={(nome) => setForm((atual) => ({ ...atual, nome }))}
            />
            <label className="block">
              <span className="text-sm font-semibold text-[#2b2f2d]">
                Indicador de inscrição estadual <span className="text-[#d93025]">*</span>
              </span>
              <select
                value={form.indicadorIe}
                onChange={(event) => {
                  const indicadorIe = event.target.value
                  setForm((atual) => ({
                    ...atual,
                    indicadorIe,
                    inscricaoEstadual:
                      indicadorIe.includes('isento') || indicadorIe.startsWith('Não')
                        ? atual.inscricaoEstadual || 'ISENTO'
                        : atual.inscricaoEstadual === 'ISENTO'
                          ? ''
                          : atual.inscricaoEstadual,
                  }))
                }}
                className="mt-1.5 h-11 w-full rounded-lg border border-[#d7dbd8] px-3 text-sm outline-none focus:border-[#1fa34a]"
              >
                <option>Contribuinte ICMS</option>
                <option>Contribuinte isento</option>
                <option>Não contribuinte</option>
              </select>
            </label>
            <Field
              label="Inscrição estadual"
              required
              error={erros && !form.inscricaoEstadual.trim()}
              value={form.inscricaoEstadual}
              onChange={(inscricaoEstadual) => setForm((atual) => ({ ...atual, inscricaoEstadual }))}
            />
            <label className="block">
              <span className="text-sm font-semibold text-[#2b2f2d]">UF</span>
              <input
                value={form.uf}
                onChange={(event) => setForm((atual) => ({ ...atual, uf: event.target.value.toUpperCase().slice(0, 2) }))}
                className="mt-1.5 h-11 w-full rounded-lg border border-[#d7dbd8] px-3 text-sm outline-none focus:border-[#1fa34a]"
              />
            </label>
            <Field label="Telefone" value={form.telefone} onChange={(telefone) => setForm((atual) => ({ ...atual, telefone }))} />
            <Field label="E-mail" value={form.email} onChange={(email) => setForm((atual) => ({ ...atual, email }))} />
            <Toggle
              checked={form.envioAutomatico}
              onChange={(envioAutomatico) => setForm((atual) => ({ ...atual, envioAutomatico }))}
              label="Contato e envio automático das notas"
            />
          </div>
        </Modal>
      )}

      {passo === 'endereco' && (
        <Modal
          title={editando ? 'Editar cliente / fornecedor' : 'Novo cliente / fornecedor'}
          onClose={() => setPasso(null)}
          footer={
            <>
              <GhostButton onClick={() => setPasso('dados')}>Voltar</GhostButton>
              <NextButton onClick={salvar}>Salvar</NextButton>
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
                  <option value={cidadeValor}>
                    {cidadeValor} - {form.uf}
                  </option>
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

      <Toast message={toast.text} tick={toast.tick} />
    </PageShell>
  )
}
