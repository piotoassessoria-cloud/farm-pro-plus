export type FuncionarioDto = {
  id: string
  nome: string
  cpf: string
  cargo: string
  tipoContrato: string
  valorDiaria: number | null
  salarioFixo: number | null
  tipoRemuneracao?: string | null
  percentualComissao?: number | null
  baseComissao?: string | null
  centroCustoId?: string | null
  safraId?: string | null
  createdAt?: string
  updatedAt?: string
}

export type ItemFolhaDto = {
  id: string
  funcionarioId: string
  motoristaId: string | null
  tipo: string
  descricao: string
  data: string
  valor: number
  natureza: 'CREDITO' | 'DESCONTO'
  status: string
  competencia: string
  freteId: string | null
  veiculoPlaca: string | null
  despesaId: string | null
  clienteRota: string | null
  funcionarioNome?: string
  motoristaNome?: string
}

export type ApontamentoDto = {
  id: string
  funcionarioId: string
  data: string
  descricaoTarefa: string
  valorPago: number
  statusPagamento: string
  centroCustoId?: string | null
  safraId?: string | null
  funcionario?: { id: string; nome: string; cargo?: string } | null
  createdAt?: string
  updatedAt?: string
}

export type MetricasRh = {
  funcionarios: number
  diariasPendentes: number
  valorPendente: number
  valorPagoMes: number
}

export const CARGOS_RH = [
  { value: 'OPERADOR_MAQUINA', label: 'Operador de máquina' },
  { value: 'DIARISTA', label: 'Diarista' },
  { value: 'CAMPEIRO', label: 'Campeiro' },
  { value: 'TRATORISTA', label: 'Tratorista' },
  { value: 'MOTORISTA', label: 'Motorista' },
  { value: 'GERENTE', label: 'Gerente' },
  { value: 'ADMINISTRATIVO', label: 'Administrativo' },
  { value: 'OUTRO', label: 'Outro' },
] as const

export const TIPOS_CONTRATO_RH = [
  { value: 'CLT', label: 'CLT' },
  { value: 'DIARISTA', label: 'Diarista' },
  { value: 'PRESTADOR', label: 'Prestador' },
] as const

export const STATUS_PAGAMENTO_RH = [
  { value: 'PENDENTE', label: 'Pendente' },
  { value: 'PAGO', label: 'Pago' },
] as const

export const TIPOS_REMUNERACAO = [
  { value: 'FIXO_CLT', label: 'Salário fixo (CLT)' },
  { value: 'COMISSAO_FRETE', label: 'Comissão sobre frete' },
  { value: 'MISTO', label: 'Misto (fixo + comissão)' },
  { value: 'DIARISTA', label: 'Diarista' },
] as const

export const BASES_COMISSAO = [
  { value: 'FRETE_BRUTO', label: 'Frete bruto' },
  { value: 'FRETE_LIQUIDO', label: 'Frete líquido (frete − pedágio)' },
] as const

export type TipoRemuneracao = (typeof TIPOS_REMUNERACAO)[number]['value']
export type BaseComissao = (typeof BASES_COMISSAO)[number]['value']

export const ORIGEM_APONTAMENTO_RH = 'APONTAMENTO_RH'

export function rotuloCargo(cargo: string) {
  return CARGOS_RH.find((c) => c.value === cargo)?.label ?? cargo
}

export function rotuloTipoContrato(tipo: string) {
  return TIPOS_CONTRATO_RH.find((t) => t.value === tipo)?.label ?? tipo
}

export function rotuloStatusPagamento(status: string) {
  return STATUS_PAGAMENTO_RH.find((s) => s.value === status)?.label ?? status
}

export function rotuloTipoFolha(tipo: string) {
  switch (tipo) {
    case 'SALARIO_CLT':
      return 'Salário CLT'
    case 'COMISSAO_FRETE':
      return 'Comissão Frete'
    case 'COMISSAO_AVULSA':
      return 'Comissão avulsa'
    case 'DIARIA':
      return 'Diária'
    case 'ADIANTAMENTO_VALE':
      return 'Adiantamento/Vale'
    default:
      return tipo
  }
}

export function rotuloTipoRemuneracao(tipo: string) {
  return TIPOS_REMUNERACAO.find((t) => t.value === tipo)?.label ?? tipo
}

export function metricasRh(
  funcionarios: FuncionarioDto[],
  apontamentos: ApontamentoDto[],
  agora = new Date(),
): MetricasRh {
  const mes = agora.getMonth()
  const ano = agora.getFullYear()
  let diariasPendentes = 0
  let valorPendente = 0
  let valorPagoMes = 0
  for (const a of apontamentos) {
    if (a.statusPagamento === 'PENDENTE') {
      diariasPendentes += 1
      valorPendente += Number(a.valorPago) || 0
    }
    if (a.statusPagamento === 'PAGO') {
      const d = new Date(a.data)
      if (!Number.isNaN(d.getTime()) && d.getMonth() === mes && d.getFullYear() === ano) {
        valorPagoMes += Number(a.valorPago) || 0
      }
    }
  }
  return {
    funcionarios: funcionarios.length,
    diariasPendentes,
    valorPendente,
    valorPagoMes,
  }
}
