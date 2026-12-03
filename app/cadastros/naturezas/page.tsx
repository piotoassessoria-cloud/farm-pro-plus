'use client'

import { useCallback, useEffect, useState } from 'react'
import { Loader2, Pencil, Trash2 } from 'lucide-react'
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
  SearchField,
  Td,
  Th,
  Toast,
  Toolbar,
} from '@/components/cadastro-ui'

import { carregarNaturezasApi } from '@/lib/naturezas'
import { mensagemDePayload, mensagemErroResposta } from '@/lib/api-cliente'
import type { NaturezaCadastro } from '@/components/nota-fiscal/types'

const ufs = [
  'Qualquer estado',
  'AC',
  'AL',
  'AM',
  'AP',
  'BA',
  'CE',
  'DF',
  'ES',
  'GO',
  'MA',
  'MG',
  'MS',
  'MT',
  'PA',
  'PB',
  'PE',
  'PI',
  'PR',
  'RJ',
  'RN',
  'RO',
  'RR',
  'RS',
  'SC',
  'SE',
  'SP',
  'TO',
]

export default function NaturezasPage() {
  const [itens, setItens] = useState<NaturezaCadastro[]>([])
  const [busca, setBusca] = useState('')
  const [filtro, setFiltro] = useState('ativas')
  const [passo, setPasso] = useState<1 | 2 | null>(null)
  const [editando, setEditando] = useState<NaturezaCadastro | null>(null)
  const [origem, setOrigem] = useState('Qualquer estado')
  const [destino, setDestino] = useState('Qualquer estado')
  const [produto, setProduto] = useState('')
  const [cfop, setCfop] = useState('')
  const [descricao, setDescricao] = useState('')
  const [erros, setErros] = useState(false)
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [toast, setToast] = useState({ text: '', tick: 0 })

  const carregar = useCallback(async () => {
    setCarregando(true)
    try {
      const lista = await carregarNaturezasApi(true)
      setItens(lista)
    } catch (error) {
      setToast({
        text: error instanceof Error ? error.message : 'Falha ao carregar naturezas.',
        tick: Date.now(),
      })
    } finally {
      setCarregando(false)
    }
  }, [])

  useEffect(() => {
    void carregar()
  }, [carregar])

  function abrir(item?: NaturezaCadastro) {
    setEditando(item ?? null)
    setOrigem(item?.origemUf || 'Qualquer estado')
    setDestino(item?.destinoUf || 'Qualquer estado')
    setProduto(item?.quandoProduto || '')
    setCfop(item?.cfop || '')
    setDescricao(item?.descricao || '')
    setErros(false)
    setPasso(1)
  }

  async function salvar() {
    if (!cfop.trim() || !descricao.trim()) {
      setErros(true)
      return
    }
    setSalvando(true)
    try {
      const res = await fetch('/api/cadastros/naturezas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editando?.id,
          descricao: descricao.trim(),
          cfopPadrao: cfop.trim(),
          ativo: editando?.situacao !== 'inativa',
          origemUf: origem,
          destinoUf: destino,
          quandoProduto: produto.trim(),
        }),
      })
      const json = (await res.json()) as { ok?: boolean; erro?: string; natureza?: NaturezaCadastro }
      if (!res.ok || json.ok === false) {
        throw new Error(mensagemDePayload(json) || (await mensagemErroResposta(res, 'Falha ao salvar.')))
      }
      await carregar()
      setPasso(null)
      setToast({
        text: editando ? 'Natureza atualizada com sucesso!' : 'Natureza cadastrada com sucesso!',
        tick: Date.now(),
      })
    } catch (error) {
      setToast({
        text: error instanceof Error ? error.message : 'Falha ao salvar.',
        tick: Date.now(),
      })
    } finally {
      setSalvando(false)
    }
  }

  async function excluir(item: NaturezaCadastro) {
    if (!window.confirm(`Excluir a natureza ${item.cfop}?`)) return
    try {
      const res = await fetch(`/api/cadastros/naturezas?id=${encodeURIComponent(item.id)}`, {
        method: 'DELETE',
      })
      const json = (await res.json()) as { ok?: boolean; erro?: string }
      if (!res.ok || json.ok === false) {
        throw new Error(mensagemDePayload(json) || (await mensagemErroResposta(res, 'Falha ao excluir.')))
      }
      await carregar()
      setToast({ text: 'Natureza excluída.', tick: Date.now() })
    } catch (error) {
      setToast({
        text: error instanceof Error ? error.message : 'Falha ao excluir.',
        tick: Date.now(),
      })
    }
  }

  const visiveis = itens.filter((item) => {
    if (filtro === 'ativas' && item.situacao === 'inativa') return false
    if (filtro === 'inativas' && item.situacao !== 'inativa') return false
    const q = busca.trim().toLowerCase()
    if (!q) return true
    return item.descricao.toLowerCase().includes(q) || item.cfop.includes(q)
  })

  return (
    <PageShell>
      <PageTitle>Naturezas de operação</PageTitle>
      <Panel>
        <Toolbar>
          <SearchField value={busca} onChange={setBusca} placeholder="Buscar natureza ou CFOP" />
          <FilterSelect
            value={filtro}
            onChange={setFiltro}
            options={[
              { value: 'todas', label: 'Todas' },
              { value: 'ativas', label: 'Ativas' },
              { value: 'inativas', label: 'Inativas' },
            ]}
          />
          <PrimaryButton onClick={() => abrir()}>Nova natureza</PrimaryButton>
        </Toolbar>
        {carregando ? (
          <div className="flex items-center gap-2 py-10 text-muted-foreground">
            <Loader2 className="size-5 animate-spin" />
            Carregando…
          </div>
        ) : (
          <DataTable>
            <thead>
              <tr>
                <Th>Natureza da operação</Th>
                <Th>CFOP</Th>
                <Th>Situação</Th>
                <Th>Ações</Th>
              </tr>
            </thead>
            <tbody>
              {visiveis.map((item) => (
                <tr key={item.id} className="hover:bg-[#f8faf9]">
                  <Td className="max-w-md font-semibold">{item.descricao}</Td>
                  <Td>{item.cfop}</Td>
                  <Td>
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-bold ${item.situacao === 'inativa' ? 'bg-[#eef0ef] text-[#6b726e]' : 'bg-[#e8f7ee] text-[#1a8f40]'}`}
                    >
                      {item.situacao === 'inativa' ? 'Inativa' : 'Ativa'}
                    </span>
                  </Td>
                  <Td>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        aria-label={`Editar ${item.descricao}`}
                        onClick={() => abrir(item)}
                        className="rounded-md p-1.5 text-[#5b625f] hover:bg-[#f3f5f4]"
                      >
                        <Pencil className="size-4" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Excluir ${item.descricao}`}
                        onClick={() => void excluir(item)}
                        className="rounded-md p-1.5 text-[#5b625f] hover:bg-[#f3f5f4]"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        )}
      </Panel>

      {passo === 1 && (
        <Modal
          title="Regra de tributação"
          onClose={() => setPasso(null)}
          footer={
            <>
              <GhostButton onClick={() => setPasso(null)}>Cancelar</GhostButton>
              <NextButton onClick={() => setPasso(2)}>Próximo</NextButton>
            </>
          }
        >
          <p className="mb-4 text-sm font-semibold text-[#1a8f40]">
            Quando aplicar a regra de tributação
          </p>
          <div className="grid gap-4">
            <label className="block text-sm font-semibold text-[#2b2f2d]">
              Quando sair de <span className="text-[#d93025]">*</span>
              <select
                value={origem}
                onChange={(event) => setOrigem(event.target.value)}
                className="mt-1.5 h-11 w-full rounded-lg border border-[#d7dbd8] px-3 font-normal outline-none focus:border-[#1fa34a]"
              >
                {ufs.map((uf) => (
                  <option key={uf}>{uf}</option>
                ))}
              </select>
            </label>
            <label className="block text-sm font-semibold text-[#2b2f2d]">
              E for para <span className="text-[#d93025]">*</span>
              <select
                value={destino}
                onChange={(event) => setDestino(event.target.value)}
                className="mt-1.5 h-11 w-full rounded-lg border border-[#d7dbd8] px-3 font-normal outline-none focus:border-[#1fa34a]"
              >
                {ufs.map((uf) => (
                  <option key={uf}>{uf}</option>
                ))}
              </select>
            </label>
            <Field label="e quando for" value={produto} onChange={setProduto} />
          </div>
        </Modal>
      )}

      {passo === 2 && (
        <Modal
          title="Regras de tributação"
          onClose={() => setPasso(null)}
          footer={
            <>
              <GhostButton onClick={() => setPasso(1)} disabled={salvando}>
                Voltar
              </GhostButton>
              <NextButton onClick={() => void salvar()} disabled={salvando}>
                {salvando ? 'Salvando…' : 'Salvar'}
              </NextButton>
            </>
          }
        >
          <p className="mb-4 text-sm text-[#5b625f]">
            Saída de {origem} para {destino}
            {produto ? `, quando for ${produto}.` : '.'}
          </p>
          <div className="grid gap-4">
            <Field
              label="Natureza da operação"
              required
              error={erros && !descricao.trim()}
              value={descricao}
              onChange={setDescricao}
            />
            <Field
              label="CFOP"
              required
              error={erros && !cfop.trim()}
              value={cfop}
              onChange={setCfop}
            />
          </div>
        </Modal>
      )}

      <Toast message={toast.text} tick={toast.tick} />
    </PageShell>
  )
}
