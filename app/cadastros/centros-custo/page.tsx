'use client'

import { mensagemDePayload, mensagemErroResposta } from '@/lib/api-cliente'
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  DataTable,
  Field,
  GhostButton,
  Modal,
  NextButton,
  PageHeader,
  PageShell,
  Panel,
  PrimaryButton,
  RowMenu,
  SearchField,
  Td,
  Th,
  Toast,
  Toolbar,
} from '@/components/cadastro-ui'

type CentroCustoDto = {
  id: string
  contaId: string
  nome: string
  tipo: string
  codigo: string
  ativo: boolean
}

const TIPOS = [
  { value: 'FAZENDA', label: 'Fazenda' },
  { value: 'FROTA', label: 'Frota' },
  { value: 'ADMIN', label: 'Admin' },
] as const

const CODIGOS_PADRAO = new Set([
  'CORRECAO_CALCARIO',
  'PLANTIO_SEMENTES',
  'ADUBACAO_FERTILIZANTES',
  'APLICACOES_DEFENSIVOS',
  'COLHEITA',
  'MAQUINARIO_AGRICOLA',
  'MAO_OBRA_ADMIN',
  'FROTA',
])

export default function CentrosCustoPage() {
  const [itens, setItens] = useState<CentroCustoDto[]>([])
  const [busca, setBusca] = useState('')
  const [menu, setMenu] = useState<string | null>(null)
  const [aberto, setAberto] = useState(false)
  const [editando, setEditando] = useState<CentroCustoDto | null>(null)
  const [form, setForm] = useState({ nome: '', codigo: '', tipo: 'FAZENDA' })
  const [erros, setErros] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [toast, setToast] = useState({ text: '', tick: 0 })

  const avisar = useCallback((text: string) => setToast({ text, tick: Date.now() }), [])

  const carregar = useCallback(async () => {
    try {
      const res = await fetch('/api/cadastros/centros-custo', { cache: 'no-store' })
      const dado = (await res.json()) as { ok?: boolean; itens?: CentroCustoDto[]; erro?: string }
      if (!res.ok || dado.ok === false) {
        throw new Error(mensagemDePayload(dado) || (await mensagemErroResposta(res, 'Falha ao listar centros.')))
      }
      setItens(dado.itens || [])
    } catch (error) {
      avisar(error instanceof Error ? error.message : 'Falha ao carregar.')
    }
  }, [avisar])

  useEffect(() => {
    void carregar()
  }, [carregar])

  const visiveis = useMemo(() => {
    const q = busca.trim().toLowerCase()
    if (!q) return itens
    return itens.filter(
      (item) =>
        item.nome.toLowerCase().includes(q) ||
        item.codigo.toLowerCase().includes(q) ||
        item.tipo.toLowerCase().includes(q),
    )
  }, [itens, busca])

  function abrir(item?: CentroCustoDto) {
    setEditando(item ?? null)
    setForm(
      item
        ? { nome: item.nome, codigo: item.codigo, tipo: item.tipo || 'FAZENDA' }
        : { nome: '', codigo: '', tipo: 'FAZENDA' },
    )
    setErros(false)
    setAberto(true)
  }

  async function salvar() {
    if (!form.nome.trim()) {
      setErros(true)
      return
    }
    setSalvando(true)
    try {
      const res = await fetch('/api/cadastros/centros-custo', {
        method: editando ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editando?.id,
          nome: form.nome.trim(),
          tipo: form.tipo,
          codigo: editando ? editando.codigo : form.codigo.trim() || undefined,
          ativo: true,
        }),
      })
      const dado = (await res.json()) as { ok?: boolean; erro?: string }
      if (!res.ok || dado.ok === false) {
        throw new Error(mensagemDePayload(dado) || (await mensagemErroResposta(res, 'Não foi possível salvar.')))
      }
      setAberto(false)
      avisar(editando ? 'Centro atualizado.' : 'Centro criado.')
      await carregar()
    } catch (error) {
      avisar(error instanceof Error ? error.message : 'Falha ao salvar.')
    } finally {
      setSalvando(false)
    }
  }

  async function desativar(id: string) {
    try {
      const res = await fetch(`/api/cadastros/centros-custo?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      })
      const dado = (await res.json()) as { ok?: boolean; itens?: CentroCustoDto[]; erro?: string }
      if (!res.ok || dado.ok === false) {
        throw new Error(mensagemDePayload(dado) || (await mensagemErroResposta(res, 'Não foi possível desativar.')))
      }
      setItens(dado.itens || [])
      avisar('Centro desativado.')
    } catch (error) {
      avisar(error instanceof Error ? error.message : 'Falha ao desativar.')
    }
  }

  return (
    <PageShell>
      <PageHeader
        title="Centros de custo"
        description="Etapas da fazenda (calcário, plantio, adubação…) e centros de frota/admin. Seed automático na primeira carga da conta."
        actions={<PrimaryButton onClick={() => abrir()}>Novo centro</PrimaryButton>}
      />

      <Panel className="mt-4">
        <Toolbar>
          <SearchField value={busca} onChange={setBusca} placeholder="Buscar por nome, código ou tipo…" />
        </Toolbar>
        <DataTable>
          <thead>
            <tr>
              <Th>Nome</Th>
              <Th>Tipo</Th>
              <Th>Código</Th>
              <Th>Situação</Th>
              <Th>{''}</Th>
            </tr>
          </thead>
          <tbody>
            {visiveis.map((item) => (
              <tr key={item.id}>
                <Td className="font-semibold">{item.nome}</Td>
                <Td>{item.tipo}</Td>
                <Td mono>{item.codigo}</Td>
                <Td>{item.ativo ? 'Ativo' : 'Inativo'}</Td>
                <Td>
                  <RowMenu
                    open={menu === item.id}
                    onToggle={() => setMenu((m) => (m === item.id ? null : item.id))}
                    onClose={() => setMenu(null)}
                    items={[
                      { label: 'Editar', onClick: () => abrir(item) },
                      ...(item.ativo
                        ? [
                            {
                              label: 'Desativar',
                              onClick: () => void desativar(item.id),
                              danger: true as const,
                            },
                          ]
                        : []),
                    ]}
                  />
                </Td>
              </tr>
            ))}
          </tbody>
        </DataTable>
        {visiveis.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">Nenhum centro encontrado.</p>
        ) : null}
      </Panel>

      {aberto ? (
        <Modal
          title={editando ? 'Editar centro' : 'Novo centro'}
          onClose={() => !salvando && setAberto(false)}
          footer={
            <>
              <GhostButton onClick={() => setAberto(false)}>Cancelar</GhostButton>
              <NextButton onClick={() => void salvar()} disabled={salvando}>
                {salvando ? 'Salvando…' : 'Salvar'}
              </NextButton>
            </>
          }
        >
          <div className="grid gap-4">
            <Field
              label="Nome"
              value={form.nome}
              onChange={(nome) => setForm((a) => ({ ...a, nome }))}
              required
              error={erros && !form.nome.trim()}
            />
            <label className="block">
              <span className="text-sm font-semibold">Tipo</span>
              <select
                value={form.tipo}
                onChange={(e) => setForm((a) => ({ ...a, tipo: e.target.value }))}
                className="mt-1.5 h-11 w-full rounded-lg border border-input bg-card px-3 text-sm"
              >
                {TIPOS.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </label>
            <Field
              label="Código"
              value={form.codigo}
              onChange={(codigo) =>
                setForm((a) => ({ ...a, codigo: codigo.toUpperCase().replace(/[^A-Z0-9_]/g, '') }))
              }
              disabled={Boolean(editando)}
              hint={
                editando
                  ? CODIGOS_PADRAO.has(editando.codigo)
                    ? 'Código padrão — não alterável.'
                    : 'Código fixo após criação.'
                  : 'Opcional. Gerado a partir do nome se vazio.'
              }
            />
          </div>
        </Modal>
      ) : null}

      <Toast message={toast.text} tick={toast.tick} />
    </PageShell>
  )
}
