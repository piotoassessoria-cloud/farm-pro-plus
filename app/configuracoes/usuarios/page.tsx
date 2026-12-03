'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { KeyRound, Loader2, Plus } from 'lucide-react'
import {
  DataTableState,
  Field,
  GhostButton,
  Modal,
  PageHeader,
  PageShell,
  PrimaryButton,
  StatusBadge,
  Toast,
  Toggle,
} from '@/components/cadastro-ui'
import {
  DataTable,
  DtBody,
  DtHead,
  DtRow,
  DtTd,
  DtTh,
} from '@/components/ui/data-table'
import { FormField, inputControlClass } from '@/components/ui/form-field'
import {
  FUNCOES_USUARIO,
  buscarSessao,
  rotuloFuncao,
  type FuncaoUsuario,
  type UsuarioGestaoDto,
  type UsuarioPublico,
} from '@/lib/auth-client'
import { formatDataBr } from '@/lib/plantio'
import { mensagemDePayload, mensagemErroCatch, mensagemErroResposta } from '@/lib/api-cliente'

function formVazio() {
  return {
    nome: '',
    email: '',
    senha: '',
    funcao: 'OPERADOR' as FuncaoUsuario,
    ativo: true,
    ambienteIsolado: false,
  }
}

export default function UsuariosPermissoesPage() {
  const router = useRouter()
  const [eu, setEu] = useState<UsuarioPublico | null>(null)
  const [usuarios, setUsuarios] = useState<UsuarioGestaoDto[]>([])
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [toast, setToast] = useState({ text: '', tick: 0 })
  const [aberto, setAberto] = useState(false)
  const [modo, setModo] = useState<'novo' | 'editar' | 'senha'>('novo')
  const [editando, setEditando] = useState<UsuarioGestaoDto | null>(null)
  const [form, setForm] = useState(formVazio)
  const [erros, setErros] = useState(false)

  const avisar = useCallback((text: string) => setToast({ text, tick: Date.now() }), [])

  const carregar = useCallback(async () => {
    setCarregando(true)
    try {
      const sessao = await buscarSessao()
      setEu(sessao)
      if (!sessao || sessao.funcao !== 'ADMIN') {
        router.replace('/')
        return
      }
      const res = await fetch('/api/configuracoes/usuarios', { cache: 'no-store' })
      const dado = (await res.json()) as { ok?: boolean; usuarios?: UsuarioGestaoDto[]; erro?: string }
      if (!res.ok || dado.ok === false) {
        throw new Error(mensagemDePayload(dado) || (await mensagemErroResposta(res, 'Sem permissão.')))
      }
      setUsuarios(dado.usuarios || [])
    } catch (error) {
      avisar(mensagemErroCatch(error, 'Falha ao carregar usuários.'))
    } finally {
      setCarregando(false)
    }
  }, [avisar, router])

  useEffect(() => {
    void carregar()
  }, [carregar])

  function abrirNovo() {
    setModo('novo')
    setEditando(null)
    setForm({ ...formVazio(), funcao: 'PRODUTOR', ambienteIsolado: true })
    setErros(false)
    setAberto(true)
  }

  function abrirEditar(item: UsuarioGestaoDto) {
    setModo('editar')
    setEditando(item)
    setForm({
      nome: item.nome,
      email: item.email,
      senha: '',
      funcao: (item.funcao as FuncaoUsuario) || 'OPERADOR',
      ativo: item.ativo,
      ambienteIsolado: false,
    })
    setErros(false)
    setAberto(true)
  }

  function abrirSenha(item: UsuarioGestaoDto) {
    setModo('senha')
    setEditando(item)
    setForm({ ...formVazio(), senha: '' })
    setErros(false)
    setAberto(true)
  }

  async function salvar() {
    if (modo === 'senha') {
      if (form.senha.length < 6) {
        setErros(true)
        return
      }
      setSalvando(true)
      try {
        const res = await fetch(`/api/configuracoes/usuarios/${editando!.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ senha: form.senha }),
        })
        const dado = (await res.json()) as { ok?: boolean; erro?: string }
        if (!res.ok || dado.ok === false) {
          throw new Error(
            mensagemDePayload(dado) || (await mensagemErroResposta(res, 'Falha ao redefinir senha.')),
          )
        }
        setAberto(false)
        avisar('Senha redefinida.')
        await carregar()
      } catch (error) {
        avisar(mensagemErroCatch(error, 'Falha ao salvar.'))
      } finally {
        setSalvando(false)
      }
      return
    }

    if (!form.nome.trim() || !form.email.trim() || (modo === 'novo' && form.senha.length < 6)) {
      setErros(true)
      return
    }

    setSalvando(true)
    try {
      if (modo === 'novo') {
        const res = await fetch('/api/configuracoes/usuarios', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(form),
        })
        const dado = (await res.json()) as { ok?: boolean; erro?: string; mensagem?: string }
        if (!res.ok || dado.ok === false) {
          throw new Error(mensagemDePayload(dado) || (await mensagemErroResposta(res, 'Falha ao cadastrar.')))
        }
        avisar(dado.mensagem || 'Usuário criado.')
      } else {
        const res = await fetch(`/api/configuracoes/usuarios/${editando!.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            nome: form.nome,
            email: form.email,
            funcao: form.funcao,
            ativo: form.ativo,
          }),
        })
        const dado = (await res.json()) as { ok?: boolean; erro?: string }
        if (!res.ok || dado.ok === false) {
          throw new Error(mensagemDePayload(dado) || (await mensagemErroResposta(res, 'Falha ao atualizar.')))
        }
        avisar('Usuário atualizado.')
      }
      setAberto(false)
      await carregar()
    } catch (error) {
      avisar(mensagemErroCatch(error, 'Falha ao salvar.'))
    } finally {
      setSalvando(false)
    }
  }

  async function alternarStatus(item: UsuarioGestaoDto) {
    try {
      const res = await fetch(`/api/configuracoes/usuarios/${item.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ativo: !item.ativo }),
      })
      const dado = (await res.json()) as { ok?: boolean; erro?: string }
      if (!res.ok || dado.ok === false) {
        throw new Error(mensagemDePayload(dado) || (await mensagemErroResposta(res, 'Falha ao alterar status.')))
      }
      avisar(item.ativo ? 'Usuário desativado.' : 'Usuário ativado.')
      await carregar()
    } catch (error) {
      avisar(mensagemErroCatch(error, 'Falha ao alterar status.'))
    }
  }

  async function excluir(item: UsuarioGestaoDto) {
    if (item.id === eu?.id) {
      avisar('Você não pode excluir a própria conta.')
      return
    }
    if (!confirm(`Excluir o usuário ${item.nome}?`)) return
    try {
      const res = await fetch(`/api/configuracoes/usuarios/${item.id}`, { method: 'DELETE' })
      const dado = (await res.json()) as { ok?: boolean; erro?: string }
      if (!res.ok || dado.ok === false) {
        throw new Error(mensagemDePayload(dado) || (await mensagemErroResposta(res, 'Falha ao excluir.')))
      }
      avisar('Usuário excluído.')
      await carregar()
    } catch (error) {
      avisar(mensagemErroCatch(error, 'Falha ao excluir.'))
    }
  }

  async function isolar(item: UsuarioGestaoDto) {
    if (item.id === eu?.id) {
      avisar('Não é possível isolar a própria conta de administrador.')
      return
    }
    if (item.ambienteIsolado || (item.contaId && item.contaId !== 'default')) {
      avisar('Este utilizador já está em ambiente isolado.')
      return
    }
    if (
      !confirm(
        `Isolar ${item.nome} numa conta própria?\n\nOs dados da fazenda que estão na conta principal serão movidos para ele (como o Andre). Você (admin) deixa de ver esses dados na sua sessão.`,
      )
    ) {
      return
    }
    try {
      const res = await fetch(`/api/configuracoes/usuarios/${item.id}/isolar`, { method: 'POST' })
      const dado = (await res.json()) as { ok?: boolean; erro?: string; mensagem?: string }
      if (!res.ok || dado.ok === false) {
        throw new Error(mensagemDePayload(dado) || (await mensagemErroResposta(res, 'Falha ao isolar.')))
      }
      avisar(dado.mensagem || 'Conta isolada.')
      await carregar()
    } catch (error) {
      avisar(mensagemErroCatch(error, 'Falha ao isolar.'))
    }
  }

  const tituloModal =
    modo === 'novo' ? 'Novo usuário' : modo === 'senha' ? 'Redefinir senha' : 'Editar usuário'

  return (
    <PageShell>
      <PageHeader
        title="Usuários e Permissões"
        description="Gestão de acessos do Farm Pro +. Apenas administradores podem alterar perfis."
        actions={
          <PrimaryButton onClick={abrirNovo}>
            <Plus className="size-4" />
            Novo usuário
          </PrimaryButton>
        }
      />

      <DataTableState
        loading={carregando}
        empty={!carregando && usuarios.length === 0}
        emptyTitle="Nenhum registro encontrado"
        emptyDescription="Cadastre o primeiro usuário para controlar acessos e permissões."
        emptyAction={
          <PrimaryButton onClick={abrirNovo}>
            <Plus className="size-4" /> Novo usuário
          </PrimaryButton>
        }
        skeletonCols={6}
      >
        <DataTable>
          <DtHead>
            <DtTh>Nome</DtTh>
            <DtTh>E-mail</DtTh>
            <DtTh align="center">Perfil</DtTh>
            <DtTh align="center">Ambiente</DtTh>
            <DtTh align="center">Status</DtTh>
            <DtTh align="center">Último acesso</DtTh>
            <DtTh align="center">Ações</DtTh>
          </DtHead>
          <DtBody>
            {usuarios.map((item) => {
              const isolado = Boolean(item.ambienteIsolado || (item.contaId && item.contaId !== 'default'))
              return (
              <DtRow key={item.id}>
                <DtTd>
                  <span className="font-semibold text-slate-800">{item.nome}</span>
                  {item.id === eu?.id ? (
                    <span className="ml-2 text-[11px] font-bold text-emerald-700">você</span>
                  ) : null}
                </DtTd>
                <DtTd className="text-slate-500">{item.email}</DtTd>
                <DtTd align="center">
                  <StatusBadge tone={item.funcao === 'ADMIN' ? 'pago' : 'a_pagar'}>
                    {rotuloFuncao(item.funcao)}
                  </StatusBadge>
                </DtTd>
                <DtTd align="center">
                  <StatusBadge tone={isolado ? 'ativo' : 'a_pagar'}>
                    {isolado ? item.contaNome || 'Isolado' : 'Conta principal'}
                  </StatusBadge>
                </DtTd>
                <DtTd align="center">
                  <StatusBadge tone={item.ativo ? 'ativo' : 'inativo'}>
                    {item.ativo ? 'Ativo' : 'Inativo'}
                  </StatusBadge>
                </DtTd>
                <DtTd align="center" mono>
                  {item.ultimoAcesso ? formatDataBr(item.ultimoAcesso) : '—'}
                </DtTd>
                <DtTd align="center">
                  <div className="flex flex-wrap items-center justify-center gap-1.5">
                    <GhostButton onClick={() => abrirEditar(item)}>Editar</GhostButton>
                    <GhostButton onClick={() => abrirSenha(item)}>
                      <KeyRound className="size-3.5" />
                      Senha
                    </GhostButton>
                    {!isolado && item.funcao !== 'ADMIN' ? (
                      <GhostButton onClick={() => void isolar(item)}>Isolar conta</GhostButton>
                    ) : null}
                    <GhostButton onClick={() => void alternarStatus(item)}>
                      {item.ativo ? 'Desativar' : 'Ativar'}
                    </GhostButton>
                    <GhostButton onClick={() => void excluir(item)}>Excluir</GhostButton>
                  </div>
                </DtTd>
              </DtRow>
              )
            })}
          </DtBody>
        </DataTable>
      </DataTableState>

      {aberto ? (
        <Modal
          title={tituloModal}
          onClose={() => setAberto(false)}
          footer={
            <>
              <GhostButton onClick={() => setAberto(false)}>Cancelar</GhostButton>
              <PrimaryButton onClick={() => void salvar()} disabled={salvando}>
                {salvando ? (
                  <>
                    <Loader2 className="mr-2 inline size-4 animate-spin" />
                    Salvando…
                  </>
                ) : modo === 'senha' ? (
                  'Redefinir senha'
                ) : modo === 'novo' ? (
                  'Criar usuário'
                ) : (
                  'Salvar'
                )}
              </PrimaryButton>
            </>
          }
        >
          {modo === 'senha' ? (
            <Field
              label="Nova senha"
              type="password"
              value={form.senha}
              onChange={(senha) => setForm((f) => ({ ...f, senha }))}
              required
              error={erros && form.senha.length < 6}
              placeholder="Mínimo 6 caracteres"
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Field
                  label="Nome completo"
                  value={form.nome}
                  onChange={(nome) => setForm((f) => ({ ...f, nome }))}
                  required
                  error={erros && !form.nome.trim()}
                />
              </div>
              <Field
                label="E-mail"
                value={form.email}
                onChange={(email) => setForm((f) => ({ ...f, email }))}
                required
                error={erros && !form.email.trim()}
              />
              <FormField label="Perfil / função" required>
                <select
                  value={form.funcao}
                  onChange={(e) => {
                    const funcao = e.target.value as FuncaoUsuario
                    setForm((f) => ({
                      ...f,
                      funcao,
                      ambienteIsolado: funcao === 'PRODUTOR' ? true : f.ambienteIsolado,
                    }))
                  }}
                  className={inputControlClass}
                >
                  {FUNCOES_USUARIO.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </FormField>
              {modo === 'novo' ? (
                <Field
                  label="Senha inicial"
                  type="password"
                  value={form.senha}
                  onChange={(senha) => setForm((f) => ({ ...f, senha }))}
                  required
                  error={erros && form.senha.length < 6}
                  placeholder="Mínimo 6 caracteres"
                />
              ) : null}
              {modo === 'novo' ? (
                <div className="sm:col-span-2">
                  <Toggle
                    label="Ambiente isolado (dados começam do zero)"
                    checked={form.ambienteIsolado}
                    onChange={(ambienteIsolado) => setForm((f) => ({ ...f, ambienteIsolado }))}
                  />
                  <p className="mt-1 text-xs text-slate-500">
                    Ative para produtor novo: cadastros, notas e demais dados ficam vazios. Desative para
                    operador/contador que trabalha na mesma fazenda.
                  </p>
                </div>
              ) : null}
              <div className="sm:col-span-2">
                <Toggle
                  label="Usuário ativo"
                  checked={form.ativo}
                  onChange={(ativo) => setForm((f) => ({ ...f, ativo }))}
                />
              </div>
            </div>
          )}
        </Modal>
      ) : null}

      <Toast message={toast.text} tick={toast.tick} />
    </PageShell>
  )
}
