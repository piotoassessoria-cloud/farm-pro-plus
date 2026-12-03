export type CteVinculoDto = {
  id: string
  numero: number
  serie: number
  emitenteNome: string
  statusXml: string
  semXmlTerceiro: boolean
}

export type LancamentoDto = {
  id: string
  descricao: string
  tipo: string
  categoria: string
  valor: number
  dataVencimento: string
  dataPagamento: string | null
  status: string
  clienteId: string | null
  produtorId: string | null
  centroCustoId?: string | null
  centroCusto?: { id: string; nome: string; codigo: string; tipo?: string } | null
  origemTipo?: string | null
  origemId?: string | null
  cliente?: { id: string; nome: string } | null
  produtor?: { id: string; nome: string } | null
  /** Presente quando origemTipo = CTE_IMPORTADO e o CT-e existe na mesma conta. */
  cteVinculo?: CteVinculoDto | null
}

export type MetricasFinanceiro = {
  aPagar: number
  aReceber: number
  pagos: number
  recebidos: number
  vencidos: number
  saldoProjetado: number
  fluxoMes: number
}

export const TIPOS_LANCAMENTO = [
  { value: 'PAGAR', label: 'A pagar' },
  { value: 'RECEBER', label: 'A receber' },
] as const

export const CATEGORIAS_FINANCEIRO = [
  { value: 'VENDA_GRAOS', label: 'Venda de grãos' },
  { value: 'RECEITA_FAZENDA', label: 'Receita da fazenda' },
  { value: 'ADUBO', label: 'Adubo' },
  { value: 'DEFENSIVO', label: 'Defensivo' },
  { value: 'SEMENTE', label: 'Semente' },
  { value: 'COMBUSTIVEL', label: 'Combustível' },
  { value: 'MAO_DE_OBRA', label: 'Mão de obra' },
  { value: 'INSUMO', label: 'Insumo' },
  { value: 'FRETE', label: 'Frete' },
  { value: 'CUSTO_FAZENDA', label: 'Custo operacional — Fazenda' },
  { value: 'CUSTO_FROTA', label: 'Custo operacional — Frota / Transportes' },
  { value: 'FOLHA_PAGAMENTO', label: 'Folha de pagamento' },
  { value: 'OUTROS', label: 'Outros' },
] as const

/** Valores persistidos: PENDENTE | PAGO | CANCELADO (RECEBIDO é alias de PAGO na UI). */
export const STATUS_LANCAMENTO = [
  { value: 'PENDENTE', label: 'Pendente' },
  { value: 'PAGO', label: 'Pago' },
  { value: 'RECEBIDO', label: 'Recebido' },
  { value: 'CANCELADO', label: 'Cancelado' },
] as const

export function statusFinanceiroNormalizado(status: string | null | undefined) {
  const s = String(status || '').toUpperCase()
  if (s === 'RECEBIDO' || s === 'PAGO') return 'PAGO'
  if (s === 'CANCELADO') return 'CANCELADO'
  return 'PENDENTE'
}

export function opcoesStatusPorTipo(tipo: string) {
  if (String(tipo).toUpperCase() === 'RECEBER') {
    return [
      { value: 'PENDENTE', label: 'A receber' },
      { value: 'PAGO', label: 'Recebido' },
      { value: 'CANCELADO', label: 'Cancelado' },
    ]
  }
  return [
    { value: 'PENDENTE', label: 'A pagar' },
    { value: 'PAGO', label: 'Pago' },
    { value: 'CANCELADO', label: 'Cancelado' },
  ]
}

export function rotuloTipo(tipo: string) {
  return TIPOS_LANCAMENTO.find((item) => item.value === tipo)?.label ?? tipo
}

export function rotuloCategoria(categoria: string) {
  return CATEGORIAS_FINANCEIRO.find((item) => item.value === categoria)?.label ?? categoria
}

export function rotuloStatus(status: string, tipo?: string) {
  const s = statusFinanceiroNormalizado(status)
  if (s === 'CANCELADO') return 'Cancelado'
  if (s === 'PAGO') {
    return String(tipo || '').toUpperCase() === 'RECEBER' ? 'Recebido' : 'Pago'
  }
  return String(tipo || '').toUpperCase() === 'RECEBER' ? 'A receber' : 'A pagar'
}

export function acaoBaixaLabel(tipo: string) {
  return String(tipo).toUpperCase() === 'RECEBER' ? 'Marcar recebido' : 'Marcar pago'
}
