export type ItemEstoqueDto = {
  id: string
  nome: string
  categoria: string
  ncm?: string | null
  unidadeMedida: string
  quantidade: number
  custoMedio: number
}

export type MovimentacaoEstoqueDto = {
  id: string
  itemId: string
  tipo: string
  quantidade: number
  valorUnitario: number
  origem: string
  createdAt?: string
  item?: { id: string; nome: string; unidadeMedida: string }
}

export const CATEGORIAS_ESTOQUE = [
  { value: 'INSUMO', label: 'Insumo' },
  { value: 'SEMENTE', label: 'Semente' },
  { value: 'COMBUSTIVEL', label: 'Combustível' },
  { value: 'GRAO_COLHEITA', label: 'Grão / colheita' },
] as const

export const UNIDADES_ESTOQUE = ['KG', 'L', 'SC', 'TON', 'UN', 'HA'] as const

export function rotuloCategoria(valor: string) {
  return CATEGORIAS_ESTOQUE.find((item) => item.value === valor)?.label ?? valor
}

export function formatQtd(valor: number, unidade?: string) {
  const qtd = valor.toLocaleString('pt-BR', { maximumFractionDigits: 3 })
  return unidade ? `${qtd} ${unidade}` : qtd
}
