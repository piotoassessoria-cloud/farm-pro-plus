'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  DataTable,
  Field,
  FilterSelect,
  GhostButton,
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
  Toolbar,
} from '@/components/cadastro-ui'

import {
  CAD_PROPRIEDADES_KEY,
  parseDecimal,
  saveCadastro,
  type ProdutorCadastro,
  type PropriedadeCadastro,
} from '@/components/nota-fiscal/types'
import { digitosIe, inscricoesDoProdutor } from '@/lib/ie-emitente'
import { mensagemErroResposta } from '@/lib/api-cliente'

const vazio = { nome: '', inscricaoEstadual: '', municipioUf: '', areaHa: '' }

function listaApi<T>(json: unknown): T[] {
  if (Array.isArray(json)) return json as T[]
  if (json && typeof json === 'object' && Array.isArray((json as { itens?: unknown }).itens)) {
    return (json as { itens: T[] }).itens
  }
  return []
}

function ordenarPorIe(lista: PropriedadeCadastro[]) {
  return [...lista].sort((a, b) => {
    const na = Number(digitosIe(a.inscricaoEstadual) || 'NaN')
    const nb = Number(digitosIe(b.inscricaoEstadual) || 'NaN')
    const va = Number.isFinite(na) ? na : Number.POSITIVE_INFINITY
    const vb = Number.isFinite(nb) ? nb : Number.POSITIVE_INFINITY
    if (va !== vb) return va - vb
    return a.nome.localeCompare(b.nome, 'pt-BR', { sensitivity: 'base' })
  })
}

export default function PropriedadesPage() {
  const [itens, setItens] = useState<PropriedadeCadastro[]>([])
  const [produtores, setProdutores] = useState<ProdutorCadastro[]>([])
  const [busca, setBusca] = useState('')
  const [filtro, setFiltro] = useState('ativas')
  const [menu, setMenu] = useState<string | null>(null)
  const [aberto, setAberto] = useState(false)
  const [editando, setEditando] = useState<PropriedadeCadastro | null>(null)
  const [form, setForm] = useState(vazio)
  const [erros, setErros] = useState(false)
  const [toast, setToast] = useState({ text: '', tick: 0 })

  useEffect(() => {
    void (async () => {
      try {
        const [propsRes, prodRes] = await Promise.all([
          fetch('/api/cadastros/propriedades', { cache: 'no-store' }),
          fetch('/api/cadastros/produtores', { cache: 'no-store' }),
        ])
        if (!propsRes.ok) throw new Error(await mensagemErroResposta(propsRes, 'Falha ao carregar propriedades.'))
        if (!prodRes.ok) throw new Error(await mensagemErroResposta(prodRes, 'Falha ao carregar produtores.'))
        const propsJson = (await propsRes.json().catch(() => [])) as unknown
        const prodJson = (await prodRes.json().catch(() => [])) as unknown
        setItens(ordenarPorIe(listaApi<PropriedadeCadastro>(propsJson)))
        setProdutores(listaApi<ProdutorCadastro>(prodJson))
      } catch {
        // cadastro opcional até a API responder
      }
    })()
  }, [])

  function persistir(next: PropriedadeCadastro[]) {
    const ordenadas = ordenarPorIe(next)
    setItens(ordenadas)
    saveCadastro(CAD_PROPRIEDADES_KEY, ordenadas)
  }

  function avisar(text: string) {
    setToast({ text, tick: Date.now() })
  }

  const iesDoProdutor = useMemo(() => {
    const usadas = new Set(
      itens
        .filter((item) => item.id !== editando?.id)
        .map((item) => digitosIe(item.inscricaoEstadual))
        .filter((d) => d.length >= 2),
    )
    const saida: { ie: string; produtor: string }[] = []
    for (const produtor of produtores) {
      for (const ie of inscricoesDoProdutor(produtor)) {
        const d = digitosIe(ie)
        if (d.length < 2 || usadas.has(d)) continue
        usadas.add(d)
        saida.push({ ie, produtor: produtor.nome })
      }
    }
    return saida
  }, [produtores, itens, editando?.id])

  const visiveis = itens.filter((item) => {
    const ativa = item.ativo !== false
    if (filtro === 'ativas' && !ativa) return false
    if (filtro === 'inativas' && ativa) return false
    const q = busca.trim().toLowerCase()
    if (!q) return true
    return [item.nome, item.inscricaoEstadual, item.municipioUf].some((valor) =>
      String(valor || '')
        .toLowerCase()
        .includes(q),
    )
  })

  function abrir(item?: PropriedadeCadastro) {
    setEditando(item ?? null)
    setForm(
      item
        ? {
            nome: item.nome,
            inscricaoEstadual: item.inscricaoEstadual,
            municipioUf: item.municipioUf,
            areaHa: item.areaHa ? String(item.areaHa) : '',
          }
        : vazio,
    )
    setErros(false)
    setAberto(true)
  }

  function ieJaUsada(ie: string, ignorarId?: string) {
    const d = digitosIe(ie)
    if (d.length < 2) return false
    return itens.some((item) => item.id !== ignorarId && digitosIe(item.inscricaoEstadual) === d)
  }

  function salvar() {
    const ie = form.inscricaoEstadual.trim()
    const nome = form.nome.trim() || (ie ? `Estabelecimento IE ${ie}` : '')
    const areaDeclarada = parseDecimal(form.areaHa)
    if (digitosIe(ie).length < 2 || !nome) {
      setErros(true)
      return
    }
    if (ieJaUsada(ie, editando?.id)) {
      setErros(true)
      avisar('Já existe propriedade cadastrada com esta inscrição estadual.')
      return
    }
    const base: PropriedadeCadastro = {
      id: editando?.id ?? crypto.randomUUID(),
      nome,
      inscricaoEstadual: ie,
      municipioUf: form.municipioUf.trim(),
      areaHa: areaDeclarada,
      ativo: true,
      matriculas: editando?.matriculas,
    }
    persistir(editando ? itens.map((item) => (item.id === editando.id ? { ...item, ...base } : item)) : [base, ...itens])
    setAberto(false)
    avisar(editando ? 'Propriedade atualizada pela IE.' : 'Propriedade cadastrada pela IE.')
  }

  function gerarPelasIes() {
    const usadas = new Set(itens.map((item) => digitosIe(item.inscricaoEstadual)).filter((d) => d.length >= 2))
    const novas: PropriedadeCadastro[] = []
    for (const produtor of produtores) {
      const municipioUf = [produtor.municipio, produtor.uf].filter(Boolean).join('/')
      for (const ie of inscricoesDoProdutor(produtor)) {
        const d = digitosIe(ie)
        if (d.length < 2 || usadas.has(d)) continue
        usadas.add(d)
        novas.push({
          id: crypto.randomUUID(),
          nome: `Estabelecimento IE ${ie}`,
          inscricaoEstadual: ie,
          municipioUf,
          areaHa: 0,
          ativo: true,
        })
      }
    }
    if (!novas.length) {
      avisar('Todas as IEs do produtor já têm propriedade.')
      return
    }
    persistir([...novas, ...itens])
    avisar(`${novas.length} propriedade${novas.length === 1 ? '' : 's'} criada${novas.length === 1 ? '' : 's'} a partir da IE.`)
  }

  return (
    <PageShell>
      <PageTitle>Propriedades</PageTitle>
      <p className="mb-4 text-sm text-[#5b625f]">
        Cada propriedade é o estabelecimento da nota: cadastre uma fazenda por inscrição estadual (IE).
      </p>
      <Panel>
        <Toolbar>
          <SearchField value={busca} onChange={setBusca} placeholder="Buscar por IE, nome ou município" />
          <FilterSelect
            value={filtro}
            onChange={setFiltro}
            options={[
              { value: 'ativas', label: 'Ativas' },
              { value: 'inativas', label: 'Inativas' },
              { value: 'todas', label: 'Todas' },
            ]}
          />
          <GhostButton onClick={gerarPelasIes}>Gerar pelas IEs do produtor</GhostButton>
          <PrimaryButton onClick={() => abrir()}>Nova propriedade</PrimaryButton>
        </Toolbar>
        <DataTable>
          <thead>
            <tr>
              <Th>Inscrição estadual</Th>
              <Th>Nome</Th>
              <Th>Município/UF</Th>
              <Th>Área (ha)</Th>
              <Th>Ações</Th>
            </tr>
          </thead>
          <tbody>
            {visiveis.map((item) => (
              <tr key={item.id} className="hover:bg-[#f8faf9]">
                <Td className="font-bold tabular-nums">{item.inscricaoEstadual || '—'}</Td>
                <Td className="font-semibold">{item.nome}</Td>
                <Td>{item.municipioUf || '—'}</Td>
                <Td>
                  {(Number(item.areaHa) || 0).toLocaleString('pt-BR', {
                    minimumFractionDigits: 0,
                    maximumFractionDigits: 4,
                  })}
                </Td>
                <Td>
                  <RowMenu
                    open={menu === item.id}
                    onToggle={() => setMenu(menu === item.id ? null : item.id)}
                    onClose={() => setMenu(null)}
                    items={[
                      { label: 'Editar propriedade', onClick: () => abrir(item) },
                      {
                        label: 'Inativar propriedade',
                        danger: true,
                        onClick: () => {
                          persistir(itens.map((atual) => (atual.id === item.id ? { ...atual, ativo: false } : atual)))
                          avisar('Propriedade inativada com sucesso!')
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
          title={editando ? 'Editar propriedade' : 'Nova propriedade'}
          onClose={() => setAberto(false)}
          footer={
            <>
              <GhostButton onClick={() => setAberto(false)}>Cancelar</GhostButton>
              <NextButton onClick={salvar}>Salvar</NextButton>
            </>
          }
        >
          <p className="mb-3 text-sm text-[#5b625f]">A IE identifica o estabelecimento na NF-e. O nome é só para reconhecer a fazenda.</p>
          <div className="grid gap-4">
            <label className="block text-sm font-semibold text-[#2b2f2d]">
              Inscrição estadual <span className="text-destructive">*</span>
              <input
                list="ies-produtor-propriedade"
                value={form.inscricaoEstadual}
                onChange={(event) => setForm((atual) => ({ ...atual, inscricaoEstadual: event.target.value }))}
                placeholder="Selecione ou digite a IE"
                className={`mt-1.5 h-11 w-full rounded-lg border bg-white px-3 text-sm font-normal outline-none focus:border-[#1fa34a] ${
                  erros && digitosIe(form.inscricaoEstadual).length < 2 ? 'border-red-500' : 'border-[#e4e6e4]'
                }`}
              />
              <datalist id="ies-produtor-propriedade">
                {iesDoProdutor.map((item) => (
                  <option key={item.ie} value={item.ie}>
                    {item.produtor}
                  </option>
                ))}
              </datalist>
            </label>
            <Field
              label="Nome da fazenda"
              placeholder="Ex.: Beira Rio"
              value={form.nome}
              onChange={(nome) => setForm({ ...form, nome })}
            />
            <Field
              label="Município/UF"
              value={form.municipioUf}
              onChange={(municipioUf) => setForm({ ...form, municipioUf })}
            />
            <Field
              label="Área declarada (hectares)"
              value={form.areaHa}
              onChange={(areaHa) => setForm({ ...form, areaHa })}
              hint="Opcional. Referência para talhões e plantio."
            />
          </div>
        </Modal>
      )}

      <Toast message={toast.text} tick={toast.tick} />
    </PageShell>
  )
}
