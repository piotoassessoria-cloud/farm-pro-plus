'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from 'react'
import {
  Download,
  Eye,
  FolderOpen,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react'
import {
  FilterChip,
  FilterChips,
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
  SearchField,
  Toast,
  Toolbar,
} from '@/components/cadastro-ui'
import { ExportContadorBotao } from '@/components/export-contador-dialog'
import { PdfPreview } from '@/components/pdf-preview'
import { carregarContextoContaAtiva, confirmarAcaoNaContaAtiva } from '@/lib/conta-ativa-cliente'

import {
  CATEGORIAS_DOCUMENTO,
  SUBCATEGORIAS_POR_CATEGORIA,
  categoriaPermiteSubcategoriaCadastro,
  categoriaValida,
  compararMatriculaTexto,
  numeroMatriculaTexto,
  ordenarVinculosDocumento,
  partesLabelMatricula,
  rotuloCategoria,
  type CategoriaDocumento,
  type DocumentoDto,
  type DocumentoSubcategoriaDto,
} from '@/lib/documentos-constantes'

type AbaFiltro =
  | 'TODOS'
  | 'PROPRIEDADES'
  | 'VEICULOS'
  | 'MAQUINARIOS'
  | 'FUNCIONARIOS'
  | 'CONTRATOS'
  | 'COMPROVANTES'
  | 'DOCUMENTOS_PESSOAIS'

const ABAS: { id: AbaFiltro; label: string; categorias: CategoriaDocumento[] | null }[] = [
  { id: 'TODOS', label: 'Todos', categorias: null },
  { id: 'PROPRIEDADES', label: 'Propriedades', categorias: ['PROPRIEDADES'] },
  { id: 'VEICULOS', label: 'Veículos', categorias: ['VEICULOS'] },
  { id: 'MAQUINARIOS', label: 'Maquinários', categorias: ['MAQUINARIOS'] },
  { id: 'FUNCIONARIOS', label: 'Funcionários', categorias: ['FUNCIONARIOS'] },
  { id: 'DOCUMENTOS_PESSOAIS', label: 'Documentos pessoais', categorias: ['DOCUMENTOS_PESSOAIS'] },
  { id: 'CONTRATOS', label: 'Contratos', categorias: ['CONTRATOS'] },
  { id: 'COMPROVANTES', label: 'Financeiro', categorias: ['COMPROVANTES'] },
]

type VinculoOpcao = { id: string; label: string; propriedadeId?: string }

function ehUuid(valor: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(valor.trim())
}

const formVazio = {
  titulo: '',
  categoria: 'PROPRIEDADES' as CategoriaDocumento,
  subcategoria: '',
  propriedadeId: '',
  veiculoId: '',
  funcionarioId: '',
  vinculoPropriedadeIds: [] as string[],
  vinculoVeiculoIds: [] as string[],
  vinculoFuncionarioIds: [] as string[],
  vinculoMatriculaIds: [] as string[],
  dataValidade: '',
  areaDeclaradaHa: '',
  dataEmissao: '',
}

function formatBytes(n: number) {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / (1024 * 1024)).toFixed(1)} MB`
}

function formatDataBr(iso: string | null) {
  if (!iso) return '—'
  const [y, m, d] = iso.split('-')
  if (!y || !m || !d) return iso
  return `${d}/${m}/${y}`
}

function numeroMenorMatricula(doc: DocumentoDto) {
  const nums = (doc.vinculos || [])
    .filter((v) => v.tipo === 'MATRICULA')
    .map((v) => numeroMatriculaTexto(v.label))
  return nums.length ? Math.min(...nums) : Number.POSITIVE_INFINITY
}

function vinculosVisiveis(doc: DocumentoDto) {
  let ordenados = ordenarVinculosDocumento(doc.vinculos || []).filter(
    (v) => v.label && !ehUuid(v.label),
  )
  if (doc.categoria === 'PROPRIEDADES') {
    return ordenados.filter((v) => v.tipo === 'MATRICULA')
  }
  if (ordenados.length) return ordenados
  if (doc.propriedade) {
    return [{ tipo: 'PROPRIEDADE' as const, alvoId: doc.propriedade.id, label: doc.propriedade.nome }]
  }
  if (doc.veiculo) {
    return [
      {
        tipo: 'VEICULO' as const,
        alvoId: doc.veiculo.id,
        label: `${doc.veiculo.placa} · ${doc.veiculo.modelo}`,
      },
    ]
  }
  if (doc.funcionario) {
    return [{ tipo: 'FUNCIONARIO' as const, alvoId: doc.funcionario.id, label: doc.funcionario.nome }]
  }
  return []
}

function BlocoVinculosCard({ doc }: { doc: DocumentoDto }) {
  const vinculos = vinculosVisiveis(doc)
  const soMatricula = vinculos.length > 0 && vinculos.every((v) => v.tipo === 'MATRICULA')
  const rotulo =
    soMatricula
      ? vinculos.length > 1
        ? 'Matrículas'
        : 'Matrícula'
      : vinculos.length > 1
        ? 'Vínculos'
        : 'Vínculo'
  return (
    <div className="min-w-0">
      <dt className="text-xs text-[#5b625f]">{rotulo}</dt>
      <dd className="mt-1 min-w-0">
        {vinculos.length === 0 ? (
          <span className="text-xs font-semibold text-[#3c4240]">Sem vínculo</span>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {vinculos.map((v, index) => (
              <ChipVinculo key={`${v.tipo}-${v.alvoId}-${index}`} label={v.label} tipo={v.tipo} />
            ))}
          </div>
        )}
      </dd>
    </div>
  )
}

function ChipVinculo({ label, tipo }: { label: string; tipo: string }) {
  if (tipo === 'MATRICULA') {
    const { numero, fazenda } = partesLabelMatricula(label)
    return (
      <span className="inline-flex max-w-full items-baseline gap-1 rounded-md bg-[#eef3f0] px-2 py-0.5 text-left">
        <span className="font-bold tabular-nums text-[#1d201f]">{numero}</span>
        {fazenda ? (
          <span className="min-w-0 truncate text-[10px] font-medium uppercase tracking-wide text-[#5b625f]">
            {fazenda}
          </span>
        ) : null}
      </span>
    )
  }
  return (
    <span className="inline-flex max-w-full truncate rounded-md bg-[#eef3f0] px-2 py-0.5 text-[11px] font-semibold text-[#3c4240]">
      {label}
    </span>
  )
}

function ListaVinculos({
  label,
  opcoes,
  ids,
  campo,
  onToggle,
}: {
  label: string
  opcoes: VinculoOpcao[]
  ids: string[]
  campo: 'vinculoPropriedadeIds' | 'vinculoVeiculoIds' | 'vinculoFuncionarioIds' | 'vinculoMatriculaIds'
  onToggle: (
    campo: 'vinculoPropriedadeIds' | 'vinculoVeiculoIds' | 'vinculoFuncionarioIds' | 'vinculoMatriculaIds',
    id: string,
  ) => void
}) {
  const [filtro, setFiltro] = useState('')
  const ehMatricula = campo === 'vinculoMatriculaIds'
  const ordenadas = useMemo(() => {
    const lista = [...opcoes]
    if (ehMatricula) lista.sort((a, b) => compararMatriculaTexto(a.label, b.label))
    else lista.sort((a, b) => a.label.localeCompare(b.label, 'pt-BR', { numeric: true, sensitivity: 'base' }))
    return lista
  }, [opcoes, ehMatricula])
  const selecionadas = ordenadas.filter((item) => ids.includes(item.id))
  const visiveis = ordenadas.filter((item) => {
    const q = filtro.trim().toLowerCase()
    if (!q) return true
    return item.label.toLowerCase().includes(q)
  })

  return (
    <Campo label={label}>
      {selecionadas.length > 0 ? (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {selecionadas.map((item) => (
            <ChipVinculo key={item.id} label={item.label} tipo={ehMatricula ? 'MATRICULA' : 'OUTRO'} />
          ))}
        </div>
      ) : null}
      {ordenadas.length > 8 ? (
        <input
          value={filtro}
          onChange={(event) => setFiltro(event.target.value)}
          placeholder="Filtrar por número ou fazenda…"
          className="mb-2 h-10 w-full rounded-lg border border-[#e4e6e4] bg-white px-3 text-sm outline-none focus:border-[#1fa34a]"
        />
      ) : null}
      <div className="max-h-56 overflow-y-auto rounded-lg border border-[#e4e6e4] bg-white">
        {visiveis.length === 0 ? (
          <p className="px-3 py-2 text-sm text-[#5b625f]">
            {ordenadas.length === 0 ? 'Nenhum item cadastrado.' : 'Nenhum item com esse filtro.'}
          </p>
        ) : (
          visiveis.map((item) => {
            const partes = ehMatricula ? partesLabelMatricula(item.label) : null
            const marcado = ids.includes(item.id)
            return (
              <label
                key={item.id}
                className={`flex cursor-pointer items-center gap-2 border-b border-[#f0f2f1] px-3 py-2 text-sm last:border-b-0 ${
                  marcado ? 'bg-[#e8f7ee]' : ''
                }`}
              >
                <input
                  type="checkbox"
                  checked={marcado}
                  onChange={() => onToggle(campo, item.id)}
                  className="size-4 shrink-0 accent-[#1fa34a]"
                />
                {partes ? (
                  <span className="flex min-w-0 flex-1 items-baseline justify-between gap-3">
                    <span className="font-bold tabular-nums text-[#1d201f]">{partes.numero}</span>
                    <span className="min-w-0 truncate text-right text-xs font-medium text-[#5b625f]">
                      {partes.fazenda}
                    </span>
                  </span>
                ) : (
                  <span className="min-w-0 truncate">{item.label}</span>
                )}
              </label>
            )
          })
        )}
      </div>
      <p className="mt-1.5 text-xs text-[#5b625f]">
        {ids.length === 0
          ? 'Nenhum item selecionado (opcional).'
          : `${ids.length} item${ids.length === 1 ? '' : 's'} em ordem numérica.`}
      </p>
    </Campo>
  )
}

function Campo({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block text-sm font-semibold text-[#2b2f2d]">
      {label}
      <div className="mt-1.5 font-normal">{children}</div>
    </label>
  )
}

function BadgeVencimento({ doc }: { doc: DocumentoDto }) {
  if (doc.statusVencimento === 'sem_validade' || doc.statusVencimento === 'ok') return null
  if (doc.statusVencimento === 'vencido') {
    return (
      <span className="rounded-md bg-[#fdeceb] px-2 py-0.5 text-xs font-bold text-[#8a1f15]">
        Vencido
      </span>
    )
  }
  return (
    <span className="rounded-md bg-[#fff4d6] px-2 py-0.5 text-xs font-bold text-[#8a5a00]">
      Vence em {doc.diasParaVencer} dia{doc.diasParaVencer === 1 ? '' : 's'}
    </span>
  )
}

export default function DocumentosPage() {
  const [documentos, setDocumentos] = useState<DocumentoDto[]>([])
  const [aba, setAba] = useState<AbaFiltro>(() => {
    if (typeof window === 'undefined') return 'TODOS'
    const cat = new URLSearchParams(window.location.search).get('categoria')
    if (cat && ABAS.some((a) => a.id === cat)) return cat as AbaFiltro
    return 'TODOS'
  })
  const [busca, setBusca] = useState(() => {
    if (typeof window === 'undefined') return ''
    return new URLSearchParams(window.location.search).get('busca') || ''
  })
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [toast, setToast] = useState({ text: '', tick: 0 })
  const [modalNovo, setModalNovo] = useState(false)
  const [editando, setEditando] = useState<DocumentoDto | null>(null)
  const [form, setForm] = useState(formVazio)
  const [arquivo, setArquivo] = useState<File | null>(null)
  const [arrastando, setArrastando] = useState(false)
  const [erroForm, setErroForm] = useState('')
  const [preview, setPreview] = useState<DocumentoDto | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const [propriedades, setPropriedades] = useState<VinculoOpcao[]>([])
  const [veiculos, setVeiculos] = useState<VinculoOpcao[]>([])
  const [funcionarios, setFuncionarios] = useState<VinculoOpcao[]>([])
  const [matriculas, setMatriculas] = useState<VinculoOpcao[]>([])
  const [subcatsCadastradas, setSubcatsCadastradas] = useState<DocumentoSubcategoriaDto[]>([])
  const [novaSubcat, setNovaSubcat] = useState('')
  const [salvandoSubcat, setSalvandoSubcat] = useState(false)
  const [novaMatricula, setNovaMatricula] = useState({
    numero: '',
    cartorio: '',
    comarca: '',
    propriedadeNome: '',
  })
  const [adicionandoItem, setAdicionandoItem] = useState(false)
  const [ehAdmin, setEhAdmin] = useState(false)
  const [escopo, setEscopo] = useState<'ativa' | 'todas'>('ativa')

  const avisar = useCallback((text: string) => setToast({ text, tick: Date.now() }), [])

  useEffect(() => {
    void carregarContextoContaAtiva().then((ctx) => setEhAdmin(Boolean(ctx?.ehAdmin)))
  }, [])

  const carregarSubcategorias = useCallback(async (categoria: CategoriaDocumento) => {
    if (!categoriaPermiteSubcategoriaCadastro(categoria)) {
      setSubcatsCadastradas([])
      return
    }
    try {
      const res = await fetch(
        `/api/documentos/subcategorias?categoria=${encodeURIComponent(categoria)}`,
        { cache: 'no-store' },
      )
      const json = (await res.json()) as {
        ok?: boolean
        subcategorias?: DocumentoSubcategoriaDto[]
      }
      setSubcatsCadastradas(Array.isArray(json.subcategorias) ? json.subcategorias : [])
    } catch {
      setSubcatsCadastradas([])
    }
  }, [])

  const carregar = useCallback(async () => {
    setCarregando(true)
    try {
      const params = new URLSearchParams()
      if (busca.trim()) params.set('busca', busca.trim())
      if (ehAdmin) params.set('todasContas', escopo === 'todas' ? '1' : '0')
      const qs = params.toString()
      const res = await fetch(`/api/documentos${qs ? `?${qs}` : ''}`, { cache: 'no-store' })
      const json = (await res.json()) as { ok?: boolean; documentos?: DocumentoDto[]; erro?: string }
      if (!res.ok || !json.ok) throw new Error(json.erro || 'Falha ao carregar documentos.')
      setDocumentos(Array.isArray(json.documentos) ? json.documentos : [])
    } catch (error) {
      avisar(error instanceof Error ? error.message : 'Falha ao carregar documentos.')
    } finally {
      setCarregando(false)
    }
  }, [avisar, busca, ehAdmin, escopo])

  useEffect(() => {
    void carregar()
  }, [carregar])

  useEffect(() => {
    void (async () => {
      try {
        const [propsRes, veiRes, rhRes] = await Promise.all([
          fetch('/api/cadastros/propriedades', { cache: 'no-store' }),
          fetch('/api/transportes/veiculos', { cache: 'no-store' }),
          fetch('/api/rh', { cache: 'no-store' }),
        ])
        const propsJson = (await propsRes.json().catch(() => null)) as unknown
        const veiJson = (await veiRes.json().catch(() => null)) as unknown
        const rhJson = (await rhRes.json().catch(() => null)) as unknown

        const propsLista = Array.isArray(propsJson)
          ? propsJson
          : Array.isArray((propsJson as { itens?: unknown })?.itens)
            ? (propsJson as { itens: unknown[] }).itens
            : []
        setPropriedades(
          propsLista
            .map((p) => {
              const item = p as { id: string; nome: string }
              return { id: item.id, label: item.nome }
            })
            .sort((a, b) => a.label.localeCompare(b.label, 'pt-BR', { sensitivity: 'base' })),
        )
        setMatriculas(
          propsLista
            .flatMap((p) => {
              const item = p as {
                id: string
                nome: string
                matriculas?: Array<{ id: string; numero: string }>
              }
              return (item.matriculas || []).map((m) => ({
                id: m.id,
                label: `Matrícula ${m.numero} · ${item.nome}`,
                propriedadeId: item.id,
              }))
            })
            .sort((a, b) => compararMatriculaTexto(a.label, b.label)),
        )

        const veiLista = Array.isArray(veiJson)
          ? veiJson
          : Array.isArray((veiJson as { veiculos?: unknown })?.veiculos)
            ? (veiJson as { veiculos: unknown[] }).veiculos
            : Array.isArray((veiJson as { itens?: unknown })?.itens)
              ? (veiJson as { itens: unknown[] }).itens
              : []
        setVeiculos(
          veiLista.map((v) => {
            const item = v as { id: string; placa: string; modelo?: string; marca?: string }
            return {
              id: item.id,
              label: `${item.placa}${item.modelo ? ` · ${item.modelo}` : ''}`,
            }
          }),
        )

        const funcLista = Array.isArray((rhJson as { funcionarios?: unknown })?.funcionarios)
          ? (rhJson as { funcionarios: unknown[] }).funcionarios
          : Array.isArray(rhJson)
            ? rhJson
            : []
        setFuncionarios(
          funcLista.map((f) => {
            const item = f as { id: string; nome: string }
            return { id: item.id, label: item.nome }
          }),
        )
      } catch {
        // vínculos opcionais
      }
    })()
  }, [])

  const filtrados = useMemo(() => {
    const abaAtual = ABAS.find((item) => item.id === aba)
    const base = abaAtual?.categorias
      ? documentos.filter((doc) => (abaAtual.categorias as readonly string[]).includes(doc.categoria))
      : documentos
    return [...base].sort((a, b) => {
      const na = numeroMenorMatricula(a)
      const nb = numeroMenorMatricula(b)
      if (na !== nb) return na - nb
      return a.titulo.localeCompare(b.titulo, 'pt-BR', { numeric: true, sensitivity: 'base' })
    })
  }, [aba, documentos])

  const subcats = useMemo(() => {
    const fixas = SUBCATEGORIAS_POR_CATEGORIA[form.categoria] || []
    if (!categoriaPermiteSubcategoriaCadastro(form.categoria)) return fixas
    const nomes = new Set(fixas.map((n) => n.toLowerCase()))
    const extras = subcatsCadastradas
      .filter((item) => item.categoria === form.categoria && !nomes.has(item.nome.toLowerCase()))
      .map((item) => item.nome)
    return [...fixas, ...extras].sort((a, b) => a.localeCompare(b, 'pt-BR'))
  }, [form.categoria, subcatsCadastradas])

  function formDeDocumento(doc: DocumentoDto) {
    const categoria = categoriaValida(doc.categoria)
      ? (doc.categoria as CategoriaDocumento)
      : ('PROPRIEDADES' as CategoriaDocumento)
    const vinculos = doc.vinculos || []
    const idsTipo = (tipo: 'PROPRIEDADE' | 'VEICULO' | 'FUNCIONARIO' | 'MATRICULA') => {
      const ids = vinculos.filter((v) => v.tipo === tipo).map((v) => v.alvoId)
      if (ids.length) return ids
      if (tipo === 'PROPRIEDADE' && doc.propriedadeId) return [doc.propriedadeId]
      if (tipo === 'VEICULO' && doc.veiculoId) return [doc.veiculoId]
      if (tipo === 'FUNCIONARIO' && doc.funcionarioId) return [doc.funcionarioId]
      return []
    }
    return {
      titulo: doc.titulo,
      categoria,
      subcategoria: doc.subcategoria || '',
      propriedadeId: doc.propriedadeId || '',
      veiculoId: doc.veiculoId || '',
      funcionarioId: doc.funcionarioId || '',
      vinculoPropriedadeIds: [] as string[],
      vinculoVeiculoIds: idsTipo('VEICULO'),
      vinculoFuncionarioIds: idsTipo('FUNCIONARIO'),
      vinculoMatriculaIds: idsTipo('MATRICULA'),
      dataValidade: doc.dataValidade || '',
      areaDeclaradaHa:
        doc.areaDeclaradaHa == null
          ? ''
          : String(doc.areaDeclaradaHa).replace('.', ','),
      dataEmissao: doc.dataEmissao || '',
    }
  }

  async function abrirNovo() {
    if (!(await confirmarAcaoNaContaAtiva('Novo documento / anexo'))) return
    setEditando(null)
    setForm(formVazio)
    setArquivo(null)
    setErroForm('')
    setNovaSubcat('')
    setNovaMatricula({ numero: '', cartorio: '', comarca: '', propriedadeNome: '' })
    setModalNovo(true)
    void carregarSubcategorias(formVazio.categoria)
  }

  async function abrirEditar(doc: DocumentoDto) {
    if (!(await confirmarAcaoNaContaAtiva(`Editar documento "${doc.titulo}"`))) return
    const proximo = formDeDocumento(doc)
    if (doc.propriedade) {
      setPropriedades((atual) =>
        atual.some((item) => item.id === doc.propriedade!.id)
          ? atual
          : [...atual, { id: doc.propriedade!.id, label: doc.propriedade!.nome }],
      )
    }
    if (doc.veiculo) {
      setVeiculos((atual) =>
        atual.some((item) => item.id === doc.veiculo!.id)
          ? atual
          : [
              ...atual,
              {
                id: doc.veiculo!.id,
                label: `${doc.veiculo!.placa}${doc.veiculo!.modelo ? ` · ${doc.veiculo!.modelo}` : ''}`,
              },
            ],
      )
    }
    if (doc.funcionario) {
      setFuncionarios((atual) =>
        atual.some((item) => item.id === doc.funcionario!.id)
          ? atual
          : [...atual, { id: doc.funcionario!.id, label: doc.funcionario!.nome }],
      )
    }
    for (const vinculo of doc.vinculos || []) {
      if (!vinculo.label || ehUuid(vinculo.label)) continue
      if (vinculo.tipo === 'PROPRIEDADE') {
        setPropriedades((atual) =>
          atual.some((item) => item.id === vinculo.alvoId)
            ? atual
            : [...atual, { id: vinculo.alvoId, label: vinculo.label }],
        )
      }
      if (vinculo.tipo === 'VEICULO') {
        setVeiculos((atual) =>
          atual.some((item) => item.id === vinculo.alvoId)
            ? atual
            : [...atual, { id: vinculo.alvoId, label: vinculo.label }],
        )
      }
      if (vinculo.tipo === 'FUNCIONARIO') {
        setFuncionarios((atual) =>
          atual.some((item) => item.id === vinculo.alvoId)
            ? atual
            : [...atual, { id: vinculo.alvoId, label: vinculo.label }],
        )
      }
      if (vinculo.tipo === 'MATRICULA') {
        setMatriculas((atual) =>
          atual.some((item) => item.id === vinculo.alvoId)
            ? atual
            : [...atual, { id: vinculo.alvoId, label: vinculo.label }],
        )
      }
    }
    setEditando(doc)
    setForm(proximo)
    setArquivo(null)
    setErroForm('')
    setNovaSubcat('')
    setNovaMatricula({ numero: '', cartorio: '', comarca: '', propriedadeNome: '' })
    setModalNovo(true)
    void carregarSubcategorias(proximo.categoria)
  }

  async function adicionarMatriculaItem() {
    const numero = novaMatricula.numero.trim()
    const propriedadeNome = novaMatricula.propriedadeNome.trim()
    if (!numero) {
      setErroForm('Informe o número da matrícula.')
      return
    }
    if (!propriedadeNome) {
      setErroForm('Informe a fazenda da matrícula (só para cadastro do item, não vira vínculo).')
      return
    }
    setAdicionandoItem(true)
    setErroForm('')
    try {
      const propRes = await fetch('/api/cadastros/propriedades', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nome: propriedadeNome }),
      })
      const propJson = (await propRes.json().catch(() => null)) as {
        ok?: boolean
        erro?: string
        item?: { id: string; nome: string }
      } | null
      if (!propRes.ok || !propJson?.ok || !propJson.item) {
        throw new Error(propJson?.erro || 'Falha ao localizar a fazenda da matrícula.')
      }
      setPropriedades((atual) =>
        atual.some((p) => p.id === propJson.item!.id)
          ? atual
          : [...atual, { id: propJson.item!.id, label: propJson.item!.nome }],
      )
      const res = await fetch('/api/cadastros/matriculas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          propriedadeId: propJson.item.id,
          numero,
          cartorio: novaMatricula.cartorio.trim(),
          comarca: novaMatricula.comarca.trim(),
        }),
      })
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean
        erro?: string
        item?: { id: string; numero: string; propriedadeId: string; propriedadeNome: string }
      } | null
      if (!res.ok || !json?.ok || !json.item) throw new Error(json?.erro || 'Falha ao adicionar matrícula.')
      const item = json.item
      setMatriculas((atual) => {
        if (atual.some((m) => m.id === item.id)) return atual
        return [
          ...atual,
          {
            id: item.id,
            label: `Matrícula ${item.numero} · ${item.propriedadeNome}`,
            propriedadeId: item.propriedadeId,
          },
        ].sort((a, b) => compararMatriculaTexto(a.label, b.label))
      })
      setForm((atual) => {
        const ids = atual.vinculoMatriculaIds.includes(item.id)
          ? atual.vinculoMatriculaIds
          : [...atual.vinculoMatriculaIds, item.id]
        const labels = new Map(matriculas.map((m) => [m.id, m.label]))
        labels.set(item.id, `Matrícula ${item.numero} · ${item.propriedadeNome}`)
        return {
          ...atual,
          vinculoMatriculaIds: [...ids].sort((a, b) =>
            compararMatriculaTexto(labels.get(a) || '', labels.get(b) || ''),
          ),
        }
      })
      setNovaMatricula({ numero: '', cartorio: '', comarca: '', propriedadeNome: '' })
      avisar(`Matrícula ${item.numero} vinculada.`)
    } catch (error) {
      setErroForm(error instanceof Error ? error.message : 'Falha ao adicionar matrícula.')
    } finally {
      setAdicionandoItem(false)
    }
  }

  async function cadastrarSubcategoria() {
    const nome = novaSubcat.trim()
    if (!nome) {
      setErroForm('Informe o nome da nova subcategoria.')
      return
    }
    setSalvandoSubcat(true)
    setErroForm('')
    try {
      const res = await fetch('/api/documentos/subcategorias', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ categoria: form.categoria, nome }),
      })
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean
        erro?: string
        subcategoria?: DocumentoSubcategoriaDto
      } | null
      if (!res.ok || !json?.ok || !json.subcategoria) {
        throw new Error(json?.erro || 'Falha ao cadastrar subcategoria.')
      }
      setSubcatsCadastradas((atual) => [...atual, json.subcategoria!])
      setForm((atual) => ({ ...atual, subcategoria: json.subcategoria!.nome }))
      setNovaSubcat('')
      avisar(`Subcategoria "${json.subcategoria.nome}" cadastrada.`)
    } catch (error) {
      setErroForm(error instanceof Error ? error.message : 'Falha ao cadastrar subcategoria.')
    } finally {
      setSalvandoSubcat(false)
    }
  }

  function receberArquivo(file: File | null) {
    if (!file) return
    const ok =
      /pdf$/i.test(file.type) ||
      /png|jpeg|jpg|webp/i.test(file.type) ||
      /\.(pdf|png|jpe?g|webp)$/i.test(file.name)
    if (!ok) {
      setErroForm('Use PDF, PNG, JPG ou WebP.')
      return
    }
    setArquivo(file)
    setErroForm('')
    if (!form.titulo.trim()) {
      setForm((atual) => ({ ...atual, titulo: file.name.replace(/\.[^.]+$/, '') }))
    }
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    setArrastando(false)
    const file = event.dataTransfer.files?.[0] || null
    receberArquivo(file)
  }

  async function salvar() {
    if (!editando && !arquivo) {
      setErroForm('Selecione um arquivo.')
      return
    }
    if (!form.titulo.trim()) {
      setErroForm('Informe o título.')
      return
    }
    setSalvando(true)
    setErroForm('')
    try {
      const body = new FormData()
      if (arquivo) body.set('arquivo', arquivo)
      body.set('titulo', form.titulo.trim())
      body.set('categoria', form.categoria)
      body.set('subcategoria', form.subcategoria)
      if (form.dataValidade) body.set('dataValidade', form.dataValidade)
      if (form.categoria === 'PROPRIEDADES') {
        if (form.areaDeclaradaHa.trim()) body.set('areaDeclaradaHa', form.areaDeclaradaHa.trim().replace(',', '.'))
        if (form.dataEmissao) body.set('dataEmissao', form.dataEmissao)
        for (const id of form.vinculoMatriculaIds) body.append('vinculoMatriculaIds', id)
      }
      if (form.categoria === 'MAQUINARIOS' && form.propriedadeId) {
        body.set('propriedadeId', form.propriedadeId)
      }
      if ((form.categoria === 'VEICULOS' || form.categoria === 'COMPROVANTES') && form.veiculoId) {
        body.set('veiculoId', form.veiculoId)
      }
      if (form.categoria === 'FUNCIONARIOS' && form.funcionarioId) {
        body.set('funcionarioId', form.funcionarioId)
      }
      if (form.categoria === 'COMPROVANTES' && form.dataEmissao) {
        body.set('dataEmissao', form.dataEmissao)
      }
      if (form.categoria === 'CONTRATOS') {
        for (const id of form.vinculoVeiculoIds) body.append('vinculoVeiculoIds', id)
        for (const id of form.vinculoFuncionarioIds) body.append('vinculoFuncionarioIds', id)
        for (const id of form.vinculoMatriculaIds) body.append('vinculoMatriculaIds', id)
      }
      const res = editando
        ? await fetch(`/api/documentos/${encodeURIComponent(editando.id)}`, { method: 'PATCH', body })
        : await fetch('/api/documentos/upload', { method: 'POST', body })
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean
        erro?: string
        documento?: DocumentoDto
      } | null
      if (!res.ok || !json?.ok) throw new Error(json?.erro || (editando ? 'Falha ao atualizar.' : 'Falha no upload.'))
      setModalNovo(false)
      setEditando(null)
      avisar(editando ? 'Documento atualizado.' : 'Documento salvo.')
      await carregar()
    } catch (error) {
      setErroForm(error instanceof Error ? error.message : 'Falha ao salvar.')
    } finally {
      setSalvando(false)
    }
  }

  async function excluir(doc: DocumentoDto) {
    if (!window.confirm(`Excluir "${doc.titulo}"? O arquivo será removido do disco.`)) return
    try {
      const res = await fetch(`/api/documentos/${encodeURIComponent(doc.id)}`, { method: 'DELETE' })
      const json = (await res.json().catch(() => null)) as { ok?: boolean; erro?: string } | null
      if (!res.ok || !json?.ok) throw new Error(json?.erro || 'Falha ao excluir.')
      avisar('Documento excluído.')
      await carregar()
    } catch (error) {
      avisar(error instanceof Error ? error.message : 'Falha ao excluir.')
    }
  }

  function baixar(doc: DocumentoDto) {
    const a = document.createElement('a')
    a.href = doc.caminhoArquivo
    a.download = doc.nomeArquivo || doc.titulo
    a.click()
  }

  function alternarVinculo(
    campo: 'vinculoPropriedadeIds' | 'vinculoVeiculoIds' | 'vinculoFuncionarioIds' | 'vinculoMatriculaIds',
    id: string,
  ) {
    setForm((atual) => {
      const ja = atual[campo].includes(id)
      let next = ja ? atual[campo].filter((item) => item !== id) : [...atual[campo], id]
      if (campo === 'vinculoMatriculaIds') {
        const ordem = new Map(matriculas.map((item, index) => [item.id, index]))
        next = [...next].sort((a, b) => (ordem.get(a) ?? 9999) - (ordem.get(b) ?? 9999))
      }
      return {
        ...atual,
        [campo]: next,
        ...(campo === 'vinculoPropriedadeIds' ? { propriedadeId: next[0] || '' } : {}),
      }
    })
  }

  return (
    <PageShell>
      <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
        <div className="min-w-0">
          <PageTitle>Documentos & Anexos</PageTitle>
          <p className="mt-1 text-sm text-[#5b625f]">
            Guarde títulos, CRLV, contratos e comprovantes no notebook, com alerta de validade.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ExportContadorBotao label="Pacote para contador" />
          <PrimaryButton
            onClick={() => {
              void abrirNovo()
            }}
          >
            <Plus className="size-4" />
            Novo Documento
          </PrimaryButton>
        </div>
      </div>

      <Panel className="mb-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="text-sm font-bold text-[#1d201f]">Exportar pacote para o contador</p>
            <p className="mt-1 text-sm text-[#5b625f]">
              ZIP mensal com XMLs (emitidas, eventos, compras, MDF-e) e planilha CSV UTF-8.
            </p>
          </div>
          <ExportContadorBotao
            label="Montar pacote do mês"
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#d7dbd8] bg-white px-3 py-2 text-sm font-bold text-[#3c4240] hover:bg-[#f5f7f6] sm:min-h-0 sm:w-auto sm:rounded-lg"
          />
        </div>
      </Panel>

      {ehAdmin ? (
        <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <span className="text-xs font-bold uppercase text-[#8b928f]">Escopo</span>
          <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">
            <button
              type="button"
              onClick={() => setEscopo('ativa')}
              className={`min-h-11 rounded-xl px-3 py-2 text-sm font-bold sm:min-h-0 sm:rounded-full sm:px-3 sm:py-1.5 sm:text-xs ${
                escopo === 'ativa' ? 'bg-[#1fa34a] text-white' : 'bg-[#eef0ef] text-[#5b625f]'
              }`}
            >
              Fazenda ativa
            </button>
            <button
              type="button"
              onClick={() => setEscopo('todas')}
              className={`min-h-11 rounded-xl px-3 py-2 text-sm font-bold sm:min-h-0 sm:rounded-full sm:px-3 sm:py-1.5 sm:text-xs ${
                escopo === 'todas' ? 'bg-[#1fa34a] text-white' : 'bg-[#eef0ef] text-[#5b625f]'
              }`}
            >
              Todas as fazendas
            </button>
          </div>
        </div>
      ) : null}

      <Panel>
        <FilterChips className="mb-3">
          {ABAS.map((item) => (
            <FilterChip key={item.id} active={aba === item.id} onClick={() => setAba(item.id)}>
              {item.label}
            </FilterChip>
          ))}
        </FilterChips>

        <Toolbar>
          <SearchField
            value={busca}
            onChange={setBusca}
            placeholder="Buscar por título, arquivo, chave, número ou fornecedor…"
          />
        </Toolbar>

        {!carregando && filtrados.length > 0 ? (
          <p className="mb-2 text-xs font-semibold text-[#5b625f]">
            {filtrados.length} documento{filtrados.length === 1 ? '' : 's'}
            {aba !== 'TODOS' ? ` em ${ABAS.find((item) => item.id === aba)?.label || ''}` : ''}
          </p>
        ) : null}

        {carregando ? (
          <div className="flex items-center gap-2 py-10 text-sm text-[#5b625f]">
            <Loader2 className="size-4 animate-spin" />
            Carregando documentos…
          </div>
        ) : filtrados.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-14 text-center text-[#5b625f]">
            <FolderOpen className="size-10 opacity-50" />
            <p className="text-sm font-medium">Nenhum documento nesta categoria.</p>
            <GhostButton
              onClick={() => {
                void abrirNovo()
              }}
            >
              Adicionar o primeiro
            </GhostButton>
          </div>
        ) : (
          <ul className="mt-1 grid min-w-0 gap-3 pb-2 sm:grid-cols-2 xl:grid-cols-3">
            {filtrados.map((doc) => (
              <ListCard key={doc.id}>
                <ListCardHeader
                  title={doc.titulo}
                  subtitle={`${rotuloCategoria(doc.categoria)}${doc.subcategoria ? ` · ${doc.subcategoria}` : ''}`}
                  badge={<BadgeVencimento doc={doc} />}
                />
                {escopo === 'todas' && doc.nomeConta ? (
                  <span className="mt-2 inline-flex max-w-full truncate rounded-full bg-[#e8f7ee] px-2.5 py-1 text-[11px] font-bold text-[#1a8f40]">
                    {doc.nomeConta}
                  </span>
                ) : null}
                <dl className="mt-3 space-y-1.5">
                  <BlocoVinculosCard doc={doc} />
                  <ListCardMeta label="Validade" value={formatDataBr(doc.dataValidade)} />
                  {doc.categoria === 'PROPRIEDADES' && doc.areaDeclaradaHa != null ? (
                    <ListCardMeta
                      label="Área"
                      value={`${doc.areaDeclaradaHa.toLocaleString('pt-BR', {
                        minimumFractionDigits: 0,
                        maximumFractionDigits: 4,
                      })} ha`}
                    />
                  ) : null}
                  {doc.dataEmissao &&
                  (doc.categoria === 'PROPRIEDADES' || doc.categoria === 'COMPROVANTES') ? (
                    <ListCardMeta
                      label={doc.categoria === 'COMPROVANTES' ? 'Data' : 'Emissão'}
                      value={formatDataBr(doc.dataEmissao)}
                    />
                  ) : null}
                  <ListCardMeta
                    label="Arquivo"
                    value={`${doc.nomeArquivo} · ${formatBytes(doc.tamanhoBytes)}`}
                  />
                </dl>
                <ListCardActions className="grid-cols-2 sm:grid-cols-4">
                  <ListCardActionButton onClick={() => setPreview(doc)}>
                    <Eye className="size-3.5 shrink-0" />
                    <span>Ver</span>
                  </ListCardActionButton>
                  <ListCardActionButton onClick={() => baixar(doc)}>
                    <Download className="size-3.5 shrink-0" />
                    <span>Baixar</span>
                  </ListCardActionButton>
                  <ListCardActionButton onClick={() => void abrirEditar(doc)}>
                    <Pencil className="size-3.5 shrink-0" />
                    <span>Editar</span>
                  </ListCardActionButton>
                  <ListCardActionButton danger onClick={() => void excluir(doc)}>
                    <Trash2 className="size-3.5 shrink-0" />
                    <span>Excluir</span>
                  </ListCardActionButton>
                </ListCardActions>
              </ListCard>
            ))}
          </ul>
        )}
      </Panel>

      {modalNovo ? (
        <Modal
          title={editando ? 'Editar documento' : 'Novo Documento'}
          onClose={() => {
            if (salvando) return
            setModalNovo(false)
            setEditando(null)
          }}
          footer={
            <>
              <GhostButton
                onClick={() => {
                  setModalNovo(false)
                  setEditando(null)
                }}
                disabled={salvando}
              >
                Cancelar
              </GhostButton>
              <NextButton onClick={() => void salvar()} disabled={salvando}>
                {salvando ? 'Salvando…' : editando ? 'Salvar alterações' : 'Salvar'}
              </NextButton>
            </>
          }
        >
          <div
            onDragOver={(event) => {
              event.preventDefault()
              setArrastando(true)
            }}
            onDragLeave={() => setArrastando(false)}
            onDrop={onDrop}
            className={`mb-4 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-8 text-center transition-colors ${
              arrastando ? 'border-[#1fa34a] bg-[#e8f7ee]' : 'border-[#d5dad7] bg-[#f7f9f8]'
            }`}
            onClick={() => inputRef.current?.click()}
          >
            <Upload className="size-8 text-[#1fa34a]" />
            <p className="mt-2 text-sm font-semibold text-[#2b2f2d]">
              {arquivo
                ? arquivo.name
                : editando
                  ? `Atual: ${editando.nomeArquivo} · clique para substituir`
                  : 'Arraste o arquivo ou clique para selecionar'}
            </p>
            <p className="mt-1 text-xs text-[#5b625f]">
              PDF, PNG, JPG ou WebP · até 20 MB
              {editando ? ' · arquivo opcional na edição' : ''}
            </p>
            <input
              ref={inputRef}
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp"
              className="sr-only"
              onChange={(event) => receberArquivo(event.target.files?.[0] || null)}
            />
          </div>

          <datalist id="lista-propriedades-matricula">
            {propriedades.map((item) => (
              <option key={item.id} value={item.label} />
            ))}
          </datalist>

          <div className="grid gap-3">
            <Campo label="Título">
              <input
                value={form.titulo}
                onChange={(event) => setForm((atual) => ({ ...atual, titulo: event.target.value }))}
                className="h-11 w-full rounded-lg border border-[#e4e6e4] px-3 text-sm outline-none focus:border-[#1fa34a]"
              />
            </Campo>
            <Campo label="Categoria">
              <select
                value={form.categoria}
                onChange={(event) => {
                  const categoria = event.target.value as CategoriaDocumento
                  setForm((atual) => ({
                    ...atual,
                    categoria,
                    subcategoria: '',
                    propriedadeId: '',
                    veiculoId: '',
                    funcionarioId: '',
                    vinculoPropriedadeIds: [],
                    vinculoVeiculoIds: [],
                    vinculoFuncionarioIds: [],
                    vinculoMatriculaIds: [],
                    areaDeclaradaHa: '',
                    dataEmissao: '',
                  }))
                  setNovaSubcat('')
                  void carregarSubcategorias(categoria)
                }}
                className="h-11 w-full rounded-lg border border-[#e4e6e4] px-3 text-sm outline-none focus:border-[#1fa34a]"
              >
                {CATEGORIAS_DOCUMENTO.map((cat) => (
                  <option key={cat} value={cat}>
                    {rotuloCategoria(cat)}
                  </option>
                ))}
              </select>
            </Campo>
            <Campo label="Subcategoria">
              <select
                value={form.subcategoria}
                onChange={(event) => setForm((atual) => ({ ...atual, subcategoria: event.target.value }))}
                className="h-11 w-full rounded-lg border border-[#e4e6e4] px-3 text-sm outline-none focus:border-[#1fa34a]"
              >
                <option value="">Selecione (opcional)</option>
                {subcats.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </Campo>

            {categoriaPermiteSubcategoriaCadastro(form.categoria) ? (
              <div className="rounded-xl border border-dashed border-[#d5dad7] bg-[#f7f9f8] p-3">
                <p className="text-xs font-semibold text-[#3c4240]">
                  Cadastrar nova subcategoria de documentos pessoais
                </p>
                <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                  <input
                    value={novaSubcat}
                    onChange={(event) => setNovaSubcat(event.target.value)}
                    placeholder="Ex.: CPF, RG, Comprovante de residência"
                    className="h-11 min-w-0 flex-1 rounded-lg border border-[#e4e6e4] bg-white px-3 text-sm outline-none focus:border-[#1fa34a]"
                  />
                  <button
                    type="button"
                    disabled={salvandoSubcat}
                    onClick={() => void cadastrarSubcategoria()}
                    className="h-11 shrink-0 rounded-lg bg-[#eceeed] px-4 text-sm font-bold text-[#3c4240] hover:bg-[#e0e3e1] disabled:opacity-50"
                  >
                    {salvandoSubcat ? 'Salvando…' : 'Cadastrar'}
                  </button>
                </div>
              </div>
            ) : null}

            {form.categoria === 'PROPRIEDADES' ? (
              <>
                <div className="grid gap-3 rounded-xl border border-[#e4e6e4] bg-[#f7f9f8] p-3">
                  <p className="text-sm font-bold text-[#2b2f2d]">Vincular matrículas</p>
                  <p className="text-xs text-[#5b625f]">
                    O documento vincula só a matrícula. Informe a fazenda apenas para cadastrar o item.
                  </p>
                  <ListaVinculos
                    label="Matrículas (ordem numérica)"
                    opcoes={matriculas}
                    ids={form.vinculoMatriculaIds}
                    campo="vinculoMatriculaIds"
                    onToggle={alternarVinculo}
                  />
                  <p className="text-xs font-semibold text-[#3c4240]">Cadastrar nova matrícula</p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <input
                      value={novaMatricula.numero}
                      onChange={(event) =>
                        setNovaMatricula((atual) => ({ ...atual, numero: event.target.value }))
                      }
                      inputMode="numeric"
                      placeholder="1. Nº da matrícula"
                      className="h-11 rounded-lg border border-[#e4e6e4] bg-white px-3 text-sm outline-none focus:border-[#1fa34a]"
                    />
                    <input
                      list="lista-propriedades-matricula"
                      value={novaMatricula.propriedadeNome}
                      onChange={(event) =>
                        setNovaMatricula((atual) => ({ ...atual, propriedadeNome: event.target.value }))
                      }
                      placeholder="2. Fazenda da matrícula"
                      className="h-11 rounded-lg border border-[#e4e6e4] bg-white px-3 text-sm outline-none focus:border-[#1fa34a]"
                    />
                    <input
                      value={novaMatricula.cartorio}
                      onChange={(event) =>
                        setNovaMatricula((atual) => ({ ...atual, cartorio: event.target.value }))
                      }
                      placeholder="3. Cartório (opcional)"
                      className="h-11 rounded-lg border border-[#e4e6e4] bg-white px-3 text-sm outline-none focus:border-[#1fa34a]"
                    />
                    <input
                      value={novaMatricula.comarca}
                      onChange={(event) =>
                        setNovaMatricula((atual) => ({ ...atual, comarca: event.target.value }))
                      }
                      placeholder="4. Comarca (opcional)"
                      className="h-11 rounded-lg border border-[#e4e6e4] bg-white px-3 text-sm outline-none focus:border-[#1fa34a]"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={adicionandoItem}
                    onClick={() => void adicionarMatriculaItem()}
                    className="h-11 rounded-lg bg-[#eceeed] px-4 text-sm font-bold text-[#3c4240] hover:bg-[#e0e3e1] disabled:opacity-50"
                  >
                    {adicionandoItem ? 'Adicionando…' : 'Adicionar matrícula'}
                  </button>
                </div>
                <Campo label="Área declarada (hectares)">
                  <input
                    inputMode="decimal"
                    value={form.areaDeclaradaHa}
                    onChange={(event) => setForm((atual) => ({ ...atual, areaDeclaradaHa: event.target.value }))}
                    placeholder="Ex.: 1250,50"
                    className="h-11 w-full rounded-lg border border-[#e4e6e4] px-3 text-sm outline-none focus:border-[#1fa34a]"
                  />
                  <p className="mt-1.5 text-xs text-[#5b625f]">
                    Área informada neste documento (pode diferir da área real da propriedade).
                  </p>
                </Campo>
                <Campo label="Data de emissão">
                  <input
                    type="date"
                    value={form.dataEmissao}
                    onChange={(event) => setForm((atual) => ({ ...atual, dataEmissao: event.target.value }))}
                    className="h-11 w-full rounded-lg border border-[#e4e6e4] px-3 text-sm outline-none focus:border-[#1fa34a]"
                  />
                </Campo>
              </>
            ) : null}

            {form.categoria === 'CONTRATOS' ? (
              <div className="grid gap-3 rounded-xl border border-[#e4e6e4] bg-[#f7f9f8] p-3">
                <p className="text-sm font-bold text-[#2b2f2d]">Vincular a um ou mais itens</p>
                <p className="text-xs text-[#5b625f]">
                  O contrato vincula matrículas, veículos e funcionários — não a propriedade.
                </p>
                <ListaVinculos
                  label="Matrículas (ordem numérica)"
                  opcoes={matriculas}
                  ids={form.vinculoMatriculaIds}
                  campo="vinculoMatriculaIds"
                  onToggle={alternarVinculo}
                />
                <p className="text-xs font-semibold text-[#3c4240]">Cadastrar nova matrícula</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  <input
                    value={novaMatricula.numero}
                    onChange={(event) =>
                      setNovaMatricula((atual) => ({ ...atual, numero: event.target.value }))
                    }
                    inputMode="numeric"
                    placeholder="1. Nº da matrícula"
                    className="h-11 rounded-lg border border-[#e4e6e4] bg-white px-3 text-sm outline-none focus:border-[#1fa34a]"
                  />
                  <input
                    list="lista-propriedades-matricula"
                    value={novaMatricula.propriedadeNome}
                    onChange={(event) =>
                      setNovaMatricula((atual) => ({ ...atual, propriedadeNome: event.target.value }))
                    }
                    placeholder="2. Fazenda da matrícula"
                    className="h-11 rounded-lg border border-[#e4e6e4] bg-white px-3 text-sm outline-none focus:border-[#1fa34a]"
                  />
                  <input
                    value={novaMatricula.cartorio}
                    onChange={(event) =>
                      setNovaMatricula((atual) => ({ ...atual, cartorio: event.target.value }))
                    }
                    placeholder="3. Cartório (opcional)"
                    className="h-11 rounded-lg border border-[#e4e6e4] bg-white px-3 text-sm outline-none focus:border-[#1fa34a]"
                  />
                  <input
                    value={novaMatricula.comarca}
                    onChange={(event) =>
                      setNovaMatricula((atual) => ({ ...atual, comarca: event.target.value }))
                    }
                    placeholder="4. Comarca (opcional)"
                    className="h-11 rounded-lg border border-[#e4e6e4] bg-white px-3 text-sm outline-none focus:border-[#1fa34a]"
                  />
                </div>
                <button
                  type="button"
                  disabled={adicionandoItem}
                  onClick={() => void adicionarMatriculaItem()}
                  className="h-11 rounded-lg bg-[#eceeed] px-4 text-sm font-bold text-[#3c4240] hover:bg-[#e0e3e1] disabled:opacity-50"
                >
                  {adicionandoItem ? 'Adicionando…' : 'Adicionar matrícula'}
                </button>
                <ListaVinculos
                  label="Veículos"
                  opcoes={veiculos}
                  ids={form.vinculoVeiculoIds}
                  campo="vinculoVeiculoIds"
                  onToggle={alternarVinculo}
                />
                <ListaVinculos
                  label="Funcionários"
                  opcoes={funcionarios}
                  ids={form.vinculoFuncionarioIds}
                  campo="vinculoFuncionarioIds"
                  onToggle={alternarVinculo}
                />
              </div>
            ) : null}

            {form.categoria === 'MAQUINARIOS' ? (
              <Campo label="Propriedade (opcional)">
                <select
                  value={form.propriedadeId}
                  onChange={(event) => setForm((atual) => ({ ...atual, propriedadeId: event.target.value, veiculoId: '' }))}
                  className="h-11 w-full rounded-lg border border-[#e4e6e4] px-3 text-sm outline-none focus:border-[#1fa34a]"
                >
                  <option value="">Sem vínculo</option>
                  {propriedades.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </Campo>
            ) : null}

            {form.categoria === 'VEICULOS' || form.categoria === 'COMPROVANTES' ? (
              <Campo label="Veículo (opcional)">
                <select
                  value={form.veiculoId}
                  onChange={(event) => setForm((atual) => ({ ...atual, veiculoId: event.target.value }))}
                  className="h-11 w-full rounded-lg border border-[#e4e6e4] px-3 text-sm outline-none focus:border-[#1fa34a]"
                >
                  <option value="">Sem vínculo</option>
                  {veiculos.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </Campo>
            ) : null}

            {form.categoria === 'COMPROVANTES' ? (
              <Campo label="Data do comprovante">
                <input
                  type="date"
                  value={form.dataEmissao}
                  onChange={(event) => setForm((atual) => ({ ...atual, dataEmissao: event.target.value }))}
                  className="h-11 w-full rounded-lg border border-[#e4e6e4] px-3 text-sm outline-none focus:border-[#1fa34a]"
                />
              </Campo>
            ) : null}

            {form.categoria === 'FUNCIONARIOS' ? (
              <Campo label="Funcionário (opcional)">
                <select
                  value={form.funcionarioId}
                  onChange={(event) => setForm((atual) => ({ ...atual, funcionarioId: event.target.value }))}
                  className="h-11 w-full rounded-lg border border-[#e4e6e4] px-3 text-sm outline-none focus:border-[#1fa34a]"
                >
                  <option value="">Sem vínculo</option>
                  {funcionarios.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </Campo>
            ) : null}

            <Campo label="Data de vencimento / validade">
              <input
                type="date"
                value={form.dataValidade}
                onChange={(event) => setForm((atual) => ({ ...atual, dataValidade: event.target.value }))}
                className="h-11 w-full rounded-lg border border-[#e4e6e4] px-3 text-sm outline-none focus:border-[#1fa34a]"
              />
            </Campo>
          </div>
          {erroForm ? <p className="mt-3 text-sm font-semibold text-[#8a1f15]">{erroForm}</p> : null}
        </Modal>
      ) : null}

      {preview ? (
        <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/50 sm:items-center sm:p-4">
          <div className="flex h-full w-full max-w-4xl flex-col overflow-hidden bg-white shadow-2xl sm:h-auto sm:max-h-[92vh] sm:rounded-2xl">
            <header
              className="flex shrink-0 items-center gap-2 bg-primary px-3 text-white sm:hidden"
              style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))', paddingBottom: '0.75rem' }}
            >
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-center text-sm font-bold">{preview.titulo}</h2>
              </div>
              <button type="button" onClick={() => setPreview(null)} className="rounded-md px-2 py-1 text-sm font-bold hover:bg-white/10">
                Fechar
              </button>
            </header>
            <div className="hidden items-center justify-between gap-3 border-b border-[#e4e6e4] px-5 py-4 sm:flex">
              <div className="min-w-0">
                <h2 className="truncate text-lg font-bold text-[#2b2f2d]">{preview.titulo}</h2>
                <p className="truncate text-xs text-[#5b625f]">{preview.nomeArquivo}</p>
              </div>
              <div className="flex shrink-0 gap-2">
                <button
                  type="button"
                  onClick={() => baixar(preview)}
                  className="rounded-lg border border-[#e4e6e4] px-3 py-2 text-sm font-bold text-[#3c4240]"
                >
                  Baixar
                </button>
                <button
                  type="button"
                  onClick={() => setPreview(null)}
                  className="rounded-lg bg-[#eceeed] px-3 py-2 text-sm font-bold text-[#3c4240]"
                >
                  Fechar
                </button>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-hidden bg-[#2b2f2d]">
              {preview.mimeType.startsWith('image/') ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={preview.caminhoArquivo}
                  alt={preview.titulo}
                  className="mx-auto h-full max-h-[75vh] w-full object-contain"
                />
              ) : preview.mimeType === 'application/pdf' ||
                preview.nomeArquivo.toLowerCase().endsWith('.pdf') ? (
                <PdfPreview
                  url={preview.caminhoArquivo}
                  title={preview.titulo}
                  className="h-[min(75vh,100%)] min-h-[50vh] rounded-none"
                />
              ) : (
                <iframe
                  title={preview.titulo}
                  src={preview.caminhoArquivo}
                  className="h-[min(75vh,100%)] min-h-[50vh] w-full border-0 bg-white"
                />
              )}
            </div>
            <div
              className="flex shrink-0 gap-2 border-t border-[#e3e6e4] bg-white px-4 pt-3 sm:hidden"
              style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
            >
              <button
                type="button"
                onClick={() => baixar(preview)}
                className="h-11 flex-1 rounded-full border border-[#e3e6e4] text-sm font-bold text-[#3c4240]"
              >
                Baixar
              </button>
              <button
                type="button"
                onClick={() => setPreview(null)}
                className="h-11 flex-1 rounded-full bg-primary text-sm font-bold text-white"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <Toast message={toast.text} tick={toast.tick} />
    </PageShell>
  )
}
