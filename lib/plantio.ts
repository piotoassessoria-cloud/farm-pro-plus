export type StatusSafra = 'PLANEJADA' | 'EM_ANDAMENTO' | 'CONCLUIDA'

export type SafraDto = {
  id: string
  nome: string
  cultura: string
  dataInicio: string
  dataFim: string | null
  status: string
  talhoes?: Array<{ id: string; areaHectares: number }>
  operacoes?: Array<{ id: string }>
}

export type TalhaoDto = {
  id: string
  nome: string
  areaHectares: number
  propriedadeId: string
  safraId: string
  propriedade?: { id: string; nome: string }
  safra?: { id: string; nome: string; cultura: string }
}

export type ItemEstoqueDto = {
  id: string
  nome: string
  categoria: string
  unidadeMedida: string
  quantidade: number
  custoMedio: number
}

export type OperacaoDto = {
  id: string
  safraId: string
  talhaoId: string
  tipoOperacao: string
  dataOperacao: string
  observacao: string | null
  volumeKg?: number | null
  volumeSacas?: number | null
  safra?: { id: string; nome: string; cultura: string }
  talhao?: { id: string; nome: string; areaHectares: number; propriedade?: { nome: string } }
  insumosUsados?: Array<{
    id: string
    tipo?: string
    origem?: string
    quantidade: number
    valorUnitario: number
    item?: { id: string; nome: string; unidadeMedida: string }
  }>
}

export type ApuracaoTalhaoDto = {
  talhaoId: string
  nome: string
  areaHa: number
  custoInsumos: number
  custoPorHa: number | null
  volumeKg: number
  volumeSacas: number
  produtividadeScHa: number | null
  custoPorSaca: number | null
  qtdOperacoes: number
}

export type ApuracaoSafraDto = {
  safraId: string
  nome: string
  cultura: string
  status: string
  areaHa: number
  custoInsumos: number
  custoPorHa: number | null
  volumeKg: number
  volumeSacas: number
  produtividadeScHa: number | null
  custoPorSaca: number | null
  talhoes: ApuracaoTalhaoDto[]
}

export type MetricasPlantio = {
  safrasAtivas: number
  areaTotalHa: number
  operacoesNoMes: number
  custoInsumos: number
}

export const CULTURAS = ['Soja', 'Milho', 'Milho Safrinha', 'Algodão', 'Café', 'Feijão', 'Sorgo', 'Trigo'] as const

export const TIPOS_OPERACAO = [
  { value: 'PLANTIO', label: 'Plantio' },
  { value: 'PULVERIZACAO', label: 'Pulverização' },
  { value: 'ADUBACAO', label: 'Adubação' },
  { value: 'COLHEITA', label: 'Colheita' },
] as const

export const STATUS_SAFRA: Array<{ value: StatusSafra; label: string; progresso: number }> = [
  { value: 'PLANEJADA', label: 'Planejada', progresso: 15 },
  { value: 'EM_ANDAMENTO', label: 'Em andamento', progresso: 55 },
  { value: 'CONCLUIDA', label: 'Concluída', progresso: 100 },
]

export function progressoSafra(status: string) {
  return STATUS_SAFRA.find((item) => item.value === status)?.progresso ?? 10
}

export function rotuloStatusSafra(status: string) {
  return STATUS_SAFRA.find((item) => item.value === status)?.label ?? status
}

export function rotuloOperacao(tipo: string) {
  return TIPOS_OPERACAO.find((item) => item.value === tipo)?.label ?? tipo
}

export function formatHa(valor: number) {
  if (!Number.isFinite(valor)) return '—'
  return `${valor.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} ha`
}

export function formatBRL(valor: number) {
  if (!Number.isFinite(valor)) return '—'
  return valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

/** Converte texto em formato BR (1.234,56) ou US (1234.56) para number. */
export function numeroBr(valor: string | number | null | undefined): number {
  if (typeof valor === 'number') return Number.isFinite(valor) ? valor : NaN
  const limpo = String(valor ?? '')
    .trim()
    .replace(/\s/g, '')
    .replace(/^R\$\s?/i, '')
  if (!limpo) return NaN
  // 1.234,56 → remove milhares, vírgula vira decimal
  if (limpo.includes(',')) {
    return Number(limpo.replace(/\./g, '').replace(',', '.'))
  }
  // Só ponto: "3.560" / "1.234.567" = milhar BR (não decimal US)
  // "3.56" / "1234.5" = decimal US
  if (limpo.includes('.')) {
    if (/^\d{1,3}(\.\d{3})+$/.test(limpo)) {
      return Number(limpo.replace(/\./g, ''))
    }
    return Number(limpo)
  }
  return Number(limpo)
}

/** Exibe número no padrão brasileiro (vírgula decimal). */
export function formatNumeroBr(valor: number, casas = 2): string {
  if (!Number.isFinite(valor)) return ''
  return valor.toLocaleString('pt-BR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: casas,
  })
}

/** Dinheiro BR com 2 casas (3560 → 3.560,00). */
export function formatDinheiroBr(valor: number): string {
  if (!Number.isFinite(valor)) return ''
  return valor.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

/**
 * Datas "só dia" (YYYY-MM-DD / DateTime em meia-noite UTC) sem deslocar pelo fuso.
 * Evita o bug clássico: 2026-11-05 → exibe 04/11 no Brasil (UTC−3).
 */
export function partesDataCalendario(
  valor: string | Date | null | undefined,
): { y: number; m: number; d: number } | null {
  if (!valor) return null
  if (typeof valor === 'string') {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(valor.trim())
    if (m) return { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) }
    const data = new Date(valor)
    if (Number.isNaN(data.getTime())) return null
    return { y: data.getUTCFullYear(), m: data.getUTCMonth() + 1, d: data.getUTCDate() }
  }
  if (Number.isNaN(valor.getTime())) return null
  // DateTime gravado como meia-noite UTC (padrão do `new Date('YYYY-MM-DD')`)
  if (
    valor.getUTCHours() === 0 &&
    valor.getUTCMinutes() === 0 &&
    valor.getUTCSeconds() === 0 &&
    valor.getUTCMilliseconds() === 0
  ) {
    return { y: valor.getUTCFullYear(), m: valor.getUTCMonth() + 1, d: valor.getUTCDate() }
  }
  return { y: valor.getFullYear(), m: valor.getMonth() + 1, d: valor.getDate() }
}

/** Interpreta YYYY-MM-DD como dia civil local (meio-dia, evita DST). */
export function dataCalendarioLocal(valor: string | Date | null | undefined): Date | null {
  if (!valor) return null
  const partes = partesDataCalendario(valor)
  if (!partes) return null
  return new Date(partes.y, partes.m - 1, partes.d, 12, 0, 0, 0)
}

/** Como `dataCalendarioLocal`, mas fallback para agora se vazio/inválido. */
export function dataCalendarioOuAgora(valor?: string | Date | null): Date {
  return dataCalendarioLocal(valor) || new Date()
}

/** Fim do dia civil local (filtros `lte`). */
export function fimDoDiaCalendario(valor: string | Date | null | undefined): Date | null {
  const partes = partesDataCalendario(valor)
  if (!partes) return null
  return new Date(partes.y, partes.m - 1, partes.d, 23, 59, 59, 999)
}

/** YYYY-MM-DD no fuso local (não usar toISOString — falha à noite no BR). */
export function hojeInputDate(agora = new Date()) {
  const y = agora.getFullYear()
  const m = String(agora.getMonth() + 1).padStart(2, '0')
  const d = String(agora.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function formatDataBr(valor: string | Date | null | undefined) {
  const partes = partesDataCalendario(valor)
  if (!partes) return '—'
  const dd = String(partes.d).padStart(2, '0')
  const mm = String(partes.m).padStart(2, '0')
  return `${dd}/${mm}/${partes.y}`
}

export function paraInputDate(valor: string | Date | null | undefined) {
  const partes = partesDataCalendario(valor)
  if (!partes) return ''
  return `${partes.y}-${String(partes.m).padStart(2, '0')}-${String(partes.d).padStart(2, '0')}`
}
