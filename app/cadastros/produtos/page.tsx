'use client'

import { useEffect, useState } from 'react'
import {
  DataTable,
  Field,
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
  Toolbar,
} from '@/components/cadastro-ui'

import { BuscaNcm } from '@/components/nota-fiscal/busca-ncm'
import { CAD_PRODUTOS_KEY, garantirProdutosRecomendados, saveCadastro, type Produto } from '@/components/nota-fiscal/types'
import { UNIDADES_MEDIDA } from '@/lib/acervo-agricola'

const vazio = { descricao: '', ncm: '', unidade: 'KG' }

export default function ProdutosPage() {
  const [itens, setItens] = useState<Produto[]>([])
  const [busca, setBusca] = useState('')
  const [menu, setMenu] = useState<string | null>(null)
  const [aberto, setAberto] = useState(false)
  const [editando, setEditando] = useState<Produto | null>(null)
  const [form, setForm] = useState(vazio)
  const [unidadesAbertas, setUnidadesAbertas] = useState(false)
  const [erros, setErros] = useState(false)
  const [toast, setToast] = useState({ text: '', tick: 0 })

  useEffect(() => {
    setItens(garantirProdutosRecomendados())
  }, [])

  function persistir(next: Produto[]) {
    setItens(next)
    saveCadastro(CAD_PRODUTOS_KEY, next)
  }

  function abrir(item?: Produto) {
    setEditando(item ?? null)
    setForm(item ? { descricao: item.descricao, ncm: item.ncm, unidade: item.unidade } : vazio)
    setErros(false)
    setAberto(true)
  }

  function salvar() {
    const ncm = form.ncm.replace(/\D/g, '')
    if (!form.descricao.trim() || ncm.length !== 8) {
      setErros(true)
      return
    }
    const base: Produto = {
      id: editando?.id ?? crypto.randomUUID(),
      descricao: form.descricao.trim(),
      ncm,
      unidade: form.unidade || 'KG',
      quantidade: editando?.quantidade ?? 1,
      valorUnitario: editando?.valorUnitario ?? 0,
      ativo: true,
    }
    persistir(editando ? itens.map((item) => (item.id === editando.id ? base : item)) : [base, ...itens])
    setAberto(false)
    setToast({ text: editando ? 'Produto atualizado com sucesso!' : 'Produto cadastrado com sucesso!', tick: Date.now() })
  }

  const visiveis = itens.filter((item) => {
    if (item.ativo === false) return false
    const q = busca.trim().toLowerCase()
    if (!q) return true
    return item.descricao.toLowerCase().includes(q) || item.ncm.includes(q)
  })

  return (
    <PageShell>
      <PageTitle>Produtos</PageTitle>
      <Panel>
        <Toolbar>
          <SearchField value={busca} onChange={setBusca} placeholder="Pesquisar por produto ou NCM" />
          <PrimaryButton onClick={() => abrir()}>Novo produto</PrimaryButton>
        </Toolbar>
        <DataTable>
          <thead>
            <tr>
              <Th>Nome do produto</Th>
              <Th>NCM - Classificação</Th>
              <Th>Ações</Th>
            </tr>
          </thead>
          <tbody>
            {visiveis.map((item) => (
              <tr key={item.id} className="hover:bg-[#f8faf9]">
                <Td className="font-semibold">{item.descricao}</Td>
                <Td>{item.ncm}</Td>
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
                          setToast({ text: 'Produto inativado com sucesso!', tick: Date.now() })
                        },
                      },
                    ]}
                  />
                </Td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      </Panel>

      {aberto && (
        <Modal
          title={editando ? 'Editar produto' : 'Novo produto'}
          onClose={() => setAberto(false)}
          footer={
            <>
              <GhostButton onClick={() => setAberto(false)}>Cancelar</GhostButton>
              <NextButton onClick={salvar}>Salvar</NextButton>
            </>
          }
        >
          <div className="grid gap-4">
            <Field label="Nome do produto" required error={erros && !form.descricao.trim()} value={form.descricao} onChange={(descricao) => setForm({ ...form, descricao })} />
            <BuscaNcm value={form.ncm} erro={erros && form.ncm.replace(/\D/g, '').length !== 8} onChange={(ncm) => setForm({ ...form, ncm })} />
            <label className="relative block">
              <span className="text-sm font-semibold text-foreground">Unidade</span>
              <input
                value={form.unidade}
                placeholder="Busque KG, saca, tonelada..."
                onFocus={() => setUnidadesAbertas(true)}
                onBlur={() => window.setTimeout(() => setUnidadesAbertas(false), 150)}
                onChange={(event) => {
                  setForm({ ...form, unidade: event.target.value })
                  setUnidadesAbertas(true)
                }}
                className="mt-1.5 flex h-11 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus:border-primary"
              />
              {unidadesAbertas && (
                <ul className="absolute z-20 mt-1 max-h-48 w-full overflow-auto rounded-lg border border-[#e4e6e4] bg-white py-1 shadow-lg">
                  {UNIDADES_MEDIDA.filter((item) => {
                    const termo = form.unidade.trim().toLowerCase()
                    if (!termo) return true
                    return item.codigo.toLowerCase().includes(termo) || item.descricao.toLowerCase().includes(termo)
                  }).map((item) => (
                    <li key={item.codigo}>
                      <button
                        type="button"
                        className="block w-full px-3 py-2 text-left text-sm hover:bg-[#f4f5f4]"
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => {
                          setForm({ ...form, unidade: item.codigo })
                          setUnidadesAbertas(false)
                        }}
                      >
                        <span className="font-semibold">{item.codigo}</span>
                        <span className="text-[#5b625f]"> — {item.descricao}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </label>
          </div>
        </Modal>
      )}

      <Toast message={toast.text} tick={toast.tick} />
    </PageShell>
  )
}
