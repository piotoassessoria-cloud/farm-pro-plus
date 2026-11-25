export const CATEGORIAS_DOCUMENTO = [
  'PROPRIEDADES',
  'VEICULOS',
  'MAQUINARIOS',
  'FUNCIONARIOS',
  'CONTRATOS',
  'COMPROVANTES',
  'DOCUMENTOS_PESSOAIS',
] as const

export type CategoriaDocumento = (typeof CATEGORIAS_DOCUMENTO)[number]

/** Subcategorias fixas. Documentos Pessoais começa vazio e usa cadastro dinâmico. */
export const SUBCATEGORIAS_POR_CATEGORIA: Record<CategoriaDocumento, string[]> = {
  PROPRIEDADES: ['Título', 'Matrícula', 'CAR', 'Certidão Inteiro Teor', 'CCIR', 'ITR'],
  VEICULOS: ['CRLV', 'Licenças', 'Contratos de leasing', 'Apólice de seguro'],
  MAQUINARIOS: ['Nota fiscal', 'Manual / garantia', 'Licenças', 'Contratos de leasing', 'Apólice de seguro'],
  FUNCIONARIOS: ['Contratos de trabalho', 'CNH', 'EPIs'],
  CONTRATOS: ['Arrendamentos', 'Contratos de prestação', 'Contratos de compra e venda', 'Outros contratos'],
  COMPROVANTES: ['Comprovantes', 'Notas', 'Recibos', 'Ordens de serviço', 'Boletos', 'Extratos'],
  DOCUMENTOS_PESSOAIS: [],
}

export type TipoVinculoDocumento = 'PROPRIEDADE' | 'VEICULO' | 'FUNCIONARIO' | 'MATRICULA'

export type DocumentoVinculoDto = {
  tipo: TipoVinculoDocumento
  alvoId: string
  label: string
}

export type DocumentoDto = {
  id: string
  titulo: string
  categoria: string
  subcategoria: string
  caminhoArquivo: string
  nomeArquivo: string
  mimeType: string
  tamanhoBytes: number
  dataValidade: string | null
  areaDeclaradaHa: number | null
  dataEmissao: string | null
  propriedadeId: string | null
  veiculoId: string | null
  funcionarioId: string | null
  vinculos: DocumentoVinculoDto[]
  contaId?: string
  nomeConta?: string | null
  createdAt: string
  updatedAt: string
  propriedade?: { id: string; nome: string } | null
  veiculo?: { id: string; placa: string; modelo: string; marca: string } | null
  funcionario?: { id: string; nome: string } | null
  statusVencimento: 'ok' | 'proximo' | 'vencido' | 'sem_validade'
  diasParaVencer: number | null
}

export type DocumentoSubcategoriaDto = {
  id: string
  categoria: string
  nome: string
  createdAt?: string
  updatedAt?: string
}

export function categoriaValida(valor: string): valor is CategoriaDocumento {
  return (CATEGORIAS_DOCUMENTO as readonly string[]).includes(valor)
}

export function rotuloCategoria(categoria: string): string {
  const mapa: Record<string, string> = {
    PROPRIEDADES: 'Propriedades',
    VEICULOS: 'Veículos',
    MAQUINARIOS: 'Maquinários',
    FUNCIONARIOS: 'Funcionários',
    CONTRATOS: 'Contratos',
    COMPROVANTES: 'Financeiro',
    DOCUMENTOS_PESSOAIS: 'Documentos pessoais',
  }
  return mapa[categoria] || categoria
}

export function categoriaPermiteSubcategoriaCadastro(categoria: string): boolean {
  return categoria === 'DOCUMENTOS_PESSOAIS'
}

export function numeroMatriculaTexto(texto: string): number {
  const achado = String(texto || '').match(/\d[\d.]*/)
  if (!achado) return Number.POSITIVE_INFINITY
  const n = Number(achado[0].replace(/\./g, ''))
  return Number.isFinite(n) ? n : Number.POSITIVE_INFINITY
}

export function compararMatriculaTexto(a: string, b: string): number {
  const na = numeroMatriculaTexto(a)
  const nb = numeroMatriculaTexto(b)
  if (na !== nb) return na - nb
  return String(a).localeCompare(String(b), 'pt-BR', { numeric: true, sensitivity: 'base' })
}

export function partesLabelMatricula(label: string): { numero: string; fazenda: string } {
  const limpo = String(label || '').replace(/^Matrícula\s+/i, '').trim()
  const partes = limpo.split(' · ').map((p) => p.trim()).filter(Boolean)
  return { numero: partes[0] || limpo, fazenda: partes.slice(1).join(' · ') }
}

export function ordenarVinculosDocumento(vinculos: DocumentoVinculoDto[]): DocumentoVinculoDto[] {
  const vistos = new Set<string>()
  const visiveis = vinculos.filter((v) => {
    if (v.tipo === 'PROPRIEDADE' || !v.label) return false
    const chave = `${v.tipo}:${v.alvoId}`
    if (vistos.has(chave)) return false
    vistos.add(chave)
    return true
  })
  return visiveis.sort((a, b) => {
    if (a.tipo === 'MATRICULA' && b.tipo === 'MATRICULA') return compararMatriculaTexto(a.label, b.label)
    if (a.tipo === 'MATRICULA') return -1
    if (b.tipo === 'MATRICULA') return 1
    return a.label.localeCompare(b.label, 'pt-BR', { numeric: true, sensitivity: 'base' })
  })
}
