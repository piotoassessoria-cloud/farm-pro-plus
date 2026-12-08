export type VeiculoDto = {
  id: string
  placa: string
  modelo: string
  marca: string
  ano: number | null
  tipo: string
  renavam: string | null
  chassi: string | null
  antt: string | null
  hodometroAtual: number
  capacidadeCarga: number | null
  mdfeJson?: string | null
  ativo: boolean
}

export type MotoristaDto = {
  id: string
  nome: string
  cpf: string
  cnh: string
  categoriaCnh: string
  vencimentoCnh: string | null
  telefone: string
  ativo: boolean
  funcionarioId?: string | null
  tipoRemuneracao?: string | null
  salarioBase?: number | null
  percentualComissao?: number | null
  baseComissao?: string | null
}

export type ViagemDto = {
  id: string
  codigoViagem: number
  veiculoId: string
  motoristaId: string | null
  origem: string
  destino: string
  tipoCarga: string
  pesoKg: number
  valorFrete: number
  valorPedagio: number
  dataSaida: string
  dataChegada: string | null
  kmInicial: number
  kmFinal: number | null
  status: string
  observacao: string | null
  veiculo?: VeiculoDto
  motorista?: MotoristaDto | null
}

export type AbastecimentoDto = {
  id: string
  veiculoId: string
  data: string
  litros: number
  valorLitro: number
  valorTotal: number
  hodometro: number
  posto: string | null
  tipoCombustivel: string
  tanqueCheio: boolean
  veiculo?: VeiculoDto
}

export type ManutencaoDto = {
  id: string
  veiculoId: string
  tipo: string
  descricao: string
  data: string
  hodometro: number
  valor: number
  oficina: string | null
  proximaRevisaoKm: number | null
  proximaRevisaoData?: string | null
  status: string
  anexoArquivo?: string[]
  veiculo?: VeiculoDto
}

export const TIPOS_VEICULO = [
  { value: 'CAMINHAO', label: 'Caminhão' },
  { value: 'CARRETA', label: 'Carreta' },
  { value: 'TRATOR', label: 'Trator' },
  { value: 'UTV', label: 'UTV' },
  { value: 'UTILITARIO', label: 'Utilitário' },
] as const

export const STATUS_VIAGEM = [
  { value: 'PLANEJADA', label: 'Planejada' },
  { value: 'EM_TRANSITO', label: 'Em trânsito' },
  { value: 'CONCLUIDA', label: 'Concluída' },
  { value: 'CANCELADA', label: 'Cancelada' },
] as const

export const TIPOS_COMBUSTIVEL = [
  { value: 'DIESEL', label: 'Diesel' },
  { value: 'GASOLINA', label: 'Gasolina' },
  { value: 'ETANOL', label: 'Etanol' },
  { value: 'ARLA', label: 'Arla' },
] as const

/** Tipos no lançamento de custo (Manutenção). Pneus ficam na categoria PNEUS. */
export const TIPOS_MANUTENCAO = [
  { value: 'PREVENTIVA', label: 'Preventiva' },
  { value: 'CORRETIVA', label: 'Corretiva' },
  { value: 'REVISAO', label: 'Revisão' },
  { value: 'OLEO', label: 'Óleo' },
  { value: 'BATERIA', label: 'Bateria' },
] as const

/** Alerta de bateria usa data de validade (não KM). */
export function ehManutencaoPorValidade(tipo?: string | null) {
  return String(tipo || '').toUpperCase() === 'BATERIA'
}

export function rotuloTipoVeiculo(tipo: string) {
  return TIPOS_VEICULO.find((item) => item.value === tipo)?.label ?? tipo
}

export function rotuloStatusViagem(status: string) {
  return STATUS_VIAGEM.find((item) => item.value === status)?.label ?? status
}

export function formatPlaca(placa: string) {
  return placa.replace(/\s/g, '').toUpperCase()
}

export function formatCpf(cpf: string) {
  const d = cpf.replace(/\D/g, '').slice(0, 11)
  if (d.length !== 11) return cpf
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`
}

/** Abastecimento diesel usado no cálculo tanque-cheio → tanque-cheio. */
export type AbastecimentoConsumoInput = {
  data: string | Date
  hodometro: number
  litros: number
  valor?: number
  tanqueCheio: boolean
}

/**
 * Corrige hodômetro com ponto de milhar BR lido como decimal
 * (ex.: 286.725 → 286725). Valores inteiros pequenos (ex.: 235) não mudam.
 */
export function normalizarHodometroKm(valor: number | null | undefined): number {
  const n = Number(valor)
  if (!Number.isFinite(n) || n <= 0) return 0
  if (n < 1000 && !Number.isInteger(n)) {
    const corrigido = Math.round(n * 1000)
    if (corrigido >= 50_000 && corrigido <= 999_999) return corrigido
  }
  return Math.round(n)
}

/** Trecho entre cheios com salto > isto é tratado como erro de hodômetro. */
const DELTA_KM_MAX_ENTRE_CHEIOS = 8_000

/**
 * Consumo entre tanques cheios (método clássico).
 * - KM = Δ hodômetro entre dois cheios consecutivos
 * - Litros/valor = soma dos abastecimentos **depois** do cheio inicial até o cheio final
 *   (inclui parciais no meio; o cheio inicial só marca a base)
 * Abastecimentos parciais antes do 1º tanque cheio não entram no km/L.
 * Saltos absurdos de hodômetro (dado corrompido) são ignorados no km/L.
 */
export function consumoEntreTanquesCheios(abastecimentos: AbastecimentoConsumoInput[]) {
  const lista = abastecimentos
    .filter((item) => Number(item.hodometro) > 0 && Number(item.litros) > 0)
    .map((item) => ({
      dataMs: new Date(item.data).getTime() || 0,
      hodometro: normalizarHodometroKm(item.hodometro),
      litros: Number(item.litros) || 0,
      valor: Number(item.valor) || 0,
      tanqueCheio: Boolean(item.tanqueCheio),
    }))
    .filter((item) => item.hodometro > 0)
    .sort((a, b) => a.hodometro - b.hodometro || a.dataMs - b.dataMs)

  const cheios: number[] = []
  for (let i = 0; i < lista.length; i++) {
    if (lista[i].tanqueCheio) cheios.push(i)
  }

  let kmPercorrido = 0
  let litrosConsumo = 0
  let valorConsumo = 0
  for (let s = 0; s < cheios.length - 1; s++) {
    const i0 = cheios[s]
    const i1 = cheios[s + 1]
    const delta = lista[i1].hodometro - lista[i0].hodometro
    if (delta <= 0 || delta > DELTA_KM_MAX_ENTRE_CHEIOS) continue
    kmPercorrido += delta
    for (let j = i0 + 1; j <= i1; j++) {
      litrosConsumo += lista[j].litros
      valorConsumo += lista[j].valor
    }
  }

  return {
    kmPercorrido,
    litrosConsumo,
    valorConsumo,
    mediaKmL: litrosConsumo > 0 && kmPercorrido > 0 ? kmPercorrido / litrosConsumo : null,
    custoPorKm: kmPercorrido > 0 ? valorConsumo / kmPercorrido : null,
    qtdTanquesCheios: cheios.length,
  }
}

/** km/L entre abastecimentos com tanque cheio do mesmo veículo. */
export function calcularKmPorLitro(abastecimentos: AbastecimentoDto[], veiculoId: string) {
  const { mediaKmL } = consumoEntreTanquesCheios(
    abastecimentos
      .filter((item) => item.veiculoId === veiculoId)
      .map((item) => ({
        data: item.data,
        hodometro: item.hodometro,
        litros: item.litros,
        valor: item.valorTotal,
        tanqueCheio: item.tanqueCheio,
      })),
  )
  return mediaKmL
}

// ——— Planilha de Controle de Transportes 2026 ———

export type TipoOperacaoFrete = 'COMERCIAL' | 'PROPRIO_FAZENDA'

export type ReceitaFreteDto = {
  id: string
  codigoViagem: string
  data: string
  veiculoPlaca: string
  motoristaId: string | null
  motoristaNome: string
  origem: string
  destino: string
  produto: string
  nf: string | null
  nfComplementar: string | null
  danfeArquivo: string | null
  /** Anexos por categoria (caminhos). Aceita legado com 1 arquivo. */
  comprovantesArquivo: string[]
  comprovanteCfArquivo: string[]
  nfArquivo: string[]
  cteArquivo: string[]
  mdfeArquivo: string[]
  romaneioArquivo: string[]
  reciboArquivo: string[]
  qtdKg: number
  sacas: number
  valorSaca: number
  /** R$/tonelada — quando preenchido, prevalece sobre valorSaca no cálculo. */
  valorTonelada?: number
  freteTotal: number
  valorPedagio: number
  kmInicial: number
  kmFinal: number | null
  status: string
  fechado: boolean
  tipoOperacao?: TipoOperacaoFrete | string
  centroCustoFazendaId?: string | null
  safraId?: string | null
  custoRateioInterno?: number | null
}

export const TIPOS_OPERACAO_FRETE = [
  { value: 'COMERCIAL' as const, label: 'Frete comercial (terceiros)' },
  { value: 'PROPRIO_FAZENDA' as const, label: 'Frete próprio (uso da fazenda)' },
] as const

export function ehFreteProprioFazenda(tipo?: string | null) {
  return String(tipo || 'COMERCIAL').toUpperCase() === 'PROPRIO_FAZENDA'
}

/** Situação de pagamento do custo (UI: A pagar / Pago). Persistido em `fechado`. */
export type StatusPagamentoCusto = 'A_PAGAR' | 'PAGO'

export const STATUS_PAGAMENTO_CUSTO = [
  { value: 'A_PAGAR' as const, label: 'A pagar' },
  { value: 'PAGO' as const, label: 'Pago' },
]

export function statusPagamentoDeFechado(fechado: boolean): StatusPagamentoCusto {
  return fechado ? 'PAGO' : 'A_PAGAR'
}

export function fechadoDeStatusPagamento(status: string | boolean | null | undefined): boolean {
  if (typeof status === 'boolean') return status
  const s = String(status || '').toUpperCase()
  if (s === 'A_PAGAR' || s === 'PENDENTE' || s === 'FALSE' || s === '0') return false
  if (s === 'PAGO' || s === 'PAGAR' || s === 'TRUE' || s === '1') return true
  return true
}

export function rotuloStatusPagamentoCusto(fechado: boolean) {
  return statusPagamentoDeFechado(fechado) === 'PAGO' ? 'Pago' : 'A pagar'
}

export type DespesaTransporteDto = {
  id: string
  data: string
  detalheDespesa: string
  qtd: number
  valor: number
  hodometroKm: number | null
  veiculoPlaca: string
  motoristaId: string | null
  motoristaNome: string | null
  /** Caminhos (legado: 1 string no banco; atual: JSON array). */
  comprovante: string[]
  reciboArquivo?: string[]
  ordemServicoArquivo?: string[]
  reciboNf: string | null
  categoria: string
  tipoManutencao: string | null
  /** Próximo KM de alerta (óleo/revisão/pneus). */
  kmTroca?: number | null
  /** Validade por data (ex.: bateria). */
  validadeEm?: string | null
  fechado: boolean
  codigoViagem: string | null
  /** Só DIESEL: se false, não inicia/fecha trecho de média km/L. */
  tanqueCheio?: boolean
  /** Rateio gerencial: repassa o custo para centro de custo da fazenda. */
  ratearParaFazenda?: boolean
  centroCustoFazendaId?: string | null
  safraId?: string | null
}

export type PreventivaAlerta = 'OK' | 'PROXIMO' | 'VENCIDO'

export type PreventivaDto = {
  id: string
  data: string
  hodometro: number
  oficina: string | null
  doc: string | null
  placa: string
  sistema: string
  itemServico: string
  qtd: number
  kmTroca: number | null
  validadeEm?: string | null
  fechado: boolean
  contaId?: string
  hodometroAtual?: number
  alerta?: PreventivaAlerta
  /** KM até a troca (negativo = já passou). Null se alerta for por validade. */
  kmRestante?: number | null
  /** Dias até a validade (negativo = já venceu). Null se alerta for por KM. */
  diasRestantes?: number | null
  /** Texto pronto p/ badge: "Faltam 1.200 km", "Vencido há 450 km", "Vence em 12 dias". */
  rotuloRestante?: string | null
  /** Score p/ ordenar urgência (maior = mais urgente). */
  urgencia?: number
}

export type AlertaPreventivaResumoDto = {
  id: string
  placa: string
  sistema: string
  itemServico: string
  alerta: Exclude<PreventivaAlerta, 'OK'>
  kmRestante: number | null
  diasRestantes: number | null
  rotuloRestante: string
  hodometroAtual: number
  kmTroca: number | null
  validadeEm: string | null
}

export type AetEstadualAlerta = {
  id: string
  uf: string
  vencimento: string | null
  arquivo: string | null
  alerta: 'OK' | 'PROXIMO' | 'VENCIDO' | 'SEM_DATA'
}

export type DocumentoFrotaDto = {
  id: string
  motoristaId: string | null
  motoristaNome: string
  cavaloPlaca: string
  carreta1Placa: string | null
  dollyPlaca: string | null
  carreta2Placa: string | null
  cnhArquivo: string | null
  crlvCavalo: string | null
  crlvCarreta1: string | null
  crlvDolly: string | null
  crlvCarreta2: string | null
  vencimentoAetFed: string | null
  aetFederalArquivo: string | null
  vencimentoAetEst: string | null
  aetsEstaduais: AetEstadualAlerta[]
  apoliceSeguro: string | null
  apoliceSeguroVencimento: string | null
  apoliceSeguroArquivo: string | null
  contratoServico: string | null
  contratoServicoArquivo: string | null
  alertaAetFed?: 'OK' | 'PROXIMO' | 'VENCIDO' | 'SEM_DATA'
  alertaAetEst?: 'OK' | 'PROXIMO' | 'VENCIDO' | 'SEM_DATA'
  alertaApolice?: 'OK' | 'PROXIMO' | 'VENCIDO' | 'SEM_DATA'
}

export type DashboardCategoriaDto = {
  categoria: string
  valor: number
  qtd: number
  litros: number
  percentual: number
}

export type DashboardAbastecimentoDto = {
  /** km/L no método tanque cheio → tanque cheio. */
  mediaPorKm: number | null
  /** R$/km só diesel do trecho cheio → cheio. */
  custoDieselPorKm: number | null
  /** R$/km com custos operacionais da frota (exclui CAPEX e milho/carga). */
  custoTotalPorKm: number | null
  /** Alias de custoDieselPorKm (compat). */
  custoPorKm: number | null
  /** Valor diesel+ARLA comprado no período (filtro), pode incluir fora do trecho. */
  totalAbastecido: number
  /** Litros de diesel comprados no período (filtro). */
  totalLitros: number
  /** R$/L médio do diesel comprado no período. */
  mediaPorLitro: number | null
  /** Km do trecho cheio → cheio. */
  kmPercorrido: number
  /** Litros diesel somados no trecho (base da média km/L). */
  litrosTrecho: number
  /** Valor diesel somado no trecho (base do custo diesel/km). */
  valorTrecho: number
}

export type DashboardTransportesDto = {
  /** Receita comercial (terceiros). */
  receitaTotal: number
  /** Atendimento interno (fazenda) — entra no resultado líquido como receita de transportes. */
  atendimentoInternoTotal: number
  qtdAtendimentoInterno: number
  /** Custos operacionais (exclui INVESTIMENTO). */
  despesaTotal: number
  /** CAPEX / setup — não entra em despesaTotal nem no resultado. */
  investimentoTotal: number
  /** receitaTotal + atendimentoInternoTotal − despesaTotal */
  resultadoLiquido: number
  mediaFielKmL: number | null
  consumoArlaPct: number | null
  litrosDiesel: number
  litrosArla: number
  kmTotal: number
  qtdReceitas: number
  qtdDespesas: number
  qtdInvestimentos: number
  porCategoria: Record<string, number>
  categorias: DashboardCategoriaDto[]
  abastecimento: DashboardAbastecimentoDto
  valorArla: number
  alertasPreventivas: number
  /** Itens críticos (Vencido/Próximo), ordenados por urgência. */
  alertasPreventivasLista: AlertaPreventivaResumoDto[]
  alertasAet: number
}

/** Grupos lógicos de categoria de lançamento (UI). */
export type GrupoCategoriaLancamento = 'FROTA' | 'OPERACAO' | 'ADMIN' | 'FAZENDA'

export const GRUPOS_CATEGORIA_LANCAMENTO: { id: GrupoCategoriaLancamento; label: string }[] = [
  { id: 'FROTA', label: 'Frota' },
  { id: 'OPERACAO', label: 'Operação / Motoristas' },
  { id: 'ADMIN', label: 'Administrativo / Impostos' },
  { id: 'FAZENDA', label: 'Fazenda / Insumos' },
]

/** Frota — combustível, manutenção e ativos da frota. */
export const CATEGORIAS_DESPESA_FROTA = [
  { value: 'DIESEL', label: 'Diesel' },
  { value: 'ARLA', label: 'ARLA' },
  { value: 'MANUTENCAO', label: 'Manutenção' },
  { value: 'PNEUS', label: 'Pneus' },
  { value: 'RODAGEM', label: 'Rodagem' },
  { value: 'SEGUROS', label: 'Seguros' },
  { value: 'INVESTIMENTO', label: 'Investimento' },
] as const

/** Operação / motoristas. */
export const CATEGORIAS_DESPESA_OPERACAO = [
  { value: 'FOLHA', label: 'Folha' },
  { value: 'COMISSOES', label: 'Comissões' },
  { value: 'ADIANTAMENTO_VALE', label: 'Adiantamento / Vale motorista' },
  { value: 'DIARIA_VIAGEM', label: 'Diária de viagem' },
] as const

/** Administrativo / impostos. */
export const CATEGORIAS_DESPESA_ADMIN = [
  { value: 'IMPOSTOS', label: 'Impostos' },
] as const

/** Fazenda / insumos (compra de carga e commodities). */
export const CATEGORIAS_DESPESA_FAZENDA = [
  { value: 'MILHO', label: 'Milho (compra)' },
] as const

/** Lista completa de Transportes/Custos (Frota + Operação + Admin + Fazenda). */
export const CATEGORIAS_DESPESA_TRANSPORTE = [
  ...CATEGORIAS_DESPESA_FROTA,
  ...CATEGORIAS_DESPESA_OPERACAO,
  ...CATEGORIAS_DESPESA_ADMIN,
  ...CATEGORIAS_DESPESA_FAZENDA,
] as const

export const SISTEMAS_PREVENTIVA = [
  { value: 'MOTOR', label: 'Motor' },
  { value: 'TRANSMISSAO', label: 'Transmissão' },
  { value: 'FREIOS', label: 'Freios' },
  { value: 'SUSPENSAO', label: 'Suspensão' },
  { value: 'RODAGEM', label: 'Rodagem' },
  { value: 'PNEUS', label: 'Pneus' },
  { value: 'ACOPLAMENTO', label: 'Acoplamento' },
  { value: 'ELETRICA', label: 'Elétrica' },
] as const

export type CategoriaDespesaOpcao = { value: string; label: string; grupo?: GrupoCategoriaLancamento }

const KEY_CATEGORIAS_EXTRA = 'farmpro_categorias_despesa_extra'
const KEY_CATEGORIAS_EXTRA_LEGADO = 'agronota_categorias_despesa_extra'

function slugCategoria(nome: string) {
  const base = nome
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
  return (base || 'OUTROS').slice(0, 40)
}

function chaveExtrasConta(contaId?: string | null) {
  const cid = String(contaId || 'default').trim() || 'default'
  return `${KEY_CATEGORIAS_EXTRA}:${cid}`
}

function lerExtrasRaw(chave: string): CategoriaDespesaOpcao[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(chave)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((item): item is CategoriaDespesaOpcao =>
        Boolean(item && typeof item === 'object' && 'value' in item && 'label' in item),
      )
      .map((item) => ({ value: String(item.value), label: String(item.label) }))
  } catch {
    return []
  }
}

function dedupeCategorias(lista: CategoriaDespesaOpcao[]): CategoriaDespesaOpcao[] {
  const visto = new Set<string>()
  const out: CategoriaDespesaOpcao[] = []
  for (const item of lista) {
    const value = String(item.value || '').trim()
    const label = String(item.label || '').trim()
    if (!value || !label) continue
    const chave = `${value.toUpperCase()}|${label.toLowerCase()}`
    if (visto.has(chave) || visto.has(value.toUpperCase())) continue
    visto.add(chave)
    visto.add(value.toUpperCase())
    out.push({ value, label, grupo: item.grupo })
  }
  return out.sort((a, b) => a.label.localeCompare(b.label, 'pt-BR', { sensitivity: 'base' }))
}

/** Categorias personalizadas da conta ativa (+ legado global migrado). */
export function listarCategoriasDespesaExtras(contaId?: string | null): CategoriaDespesaOpcao[] {
  if (typeof window === 'undefined') return []
  const chave = chaveExtrasConta(contaId)
  let lista = lerExtrasRaw(chave)

  // Migra legado global → conta ativa (uma vez).
  let legado = lerExtrasRaw(KEY_CATEGORIAS_EXTRA)
  if (legado.length === 0) {
    legado = lerExtrasRaw(KEY_CATEGORIAS_EXTRA_LEGADO)
  }
  if (legado.length > 0) {
    const mesclado = dedupeCategorias([...lista, ...legado])
    window.localStorage.setItem(chave, JSON.stringify(mesclado))
    try {
      window.localStorage.removeItem(KEY_CATEGORIAS_EXTRA)
      window.localStorage.removeItem(KEY_CATEGORIAS_EXTRA_LEGADO)
    } catch {
      /* ignore */
    }
    lista = mesclado
  }

  return dedupeCategorias(lista)
}

export function salvarCategoriaDespesaExtra(
  nome: string,
  contaId?: string | null,
): CategoriaDespesaOpcao {
  const label = nome.trim()
  if (!label) throw new Error('Informe o nome da categoria.')
  const value = slugCategoria(label)
  const existenteFixo = CATEGORIAS_DESPESA_TRANSPORTE.find(
    (c) => c.value === value || c.label.toLowerCase() === label.toLowerCase(),
  )
  if (existenteFixo) return { value: existenteFixo.value, label: existenteFixo.label }

  const atual = listarCategoriasDespesaExtras(contaId)
  const existenteExtra = atual.find(
    (c) => c.value === value || c.label.toLowerCase() === label.toLowerCase(),
  )
  if (existenteExtra) return existenteExtra

  const novo = { value, label }
  const proximo = dedupeCategorias([novo, ...atual])
  window.localStorage.setItem(chaveExtrasConta(contaId), JSON.stringify(proximo))
  try {
    window.localStorage.removeItem(KEY_CATEGORIAS_EXTRA)
    window.localStorage.removeItem(KEY_CATEGORIAS_EXTRA_LEGADO)
  } catch {
    /* ignore */
  }
  return novo
}

export type ModuloCategoriasLancamento = 'frota' | 'fazenda' | 'todas'

function fixasPorModulo(modulo: ModuloCategoriasLancamento): CategoriaDespesaOpcao[] {
  if (modulo === 'fazenda') {
    return CATEGORIAS_DESPESA_FAZENDA.map((c) => ({ ...c, grupo: 'FAZENDA' as const }))
  }
  // Frota/Custos também precisa de Compra de Milho no filtro (lançamentos MILHO na frota).
  return [
    ...CATEGORIAS_DESPESA_FROTA.map((c) => ({ ...c, grupo: 'FROTA' as const })),
    ...CATEGORIAS_DESPESA_OPERACAO.map((c) => ({ ...c, grupo: 'OPERACAO' as const })),
    ...CATEGORIAS_DESPESA_ADMIN.map((c) => ({ ...c, grupo: 'ADMIN' as const })),
    ...CATEGORIAS_DESPESA_FAZENDA.map((c) => ({ ...c, grupo: 'FAZENDA' as const })),
  ]
}

export function listarCategoriasDespesaTodas(
  contaId?: string | null,
  modulo: ModuloCategoriasLancamento = 'frota',
): CategoriaDespesaOpcao[] {
  const fixas = fixasPorModulo(modulo)
  const extras = listarCategoriasDespesaExtras(contaId).filter(
    (e) => !fixas.some((f) => f.value === e.value),
  )
  return [...fixas, ...dedupeCategorias(extras)]
}

/** Opções agrupadas para <select> com <optgroup>. */
export function listarCategoriasDespesaAgrupadas(
  contaId?: string | null,
  modulo: ModuloCategoriasLancamento = 'frota',
): { grupo: GrupoCategoriaLancamento; label: string; opcoes: CategoriaDespesaOpcao[] }[] {
  const todas = listarCategoriasDespesaTodas(contaId, modulo)
  const porGrupo = new Map<GrupoCategoriaLancamento | 'EXTRA', CategoriaDespesaOpcao[]>()
  for (const op of todas) {
    const g = op.grupo || 'EXTRA'
    const lista = porGrupo.get(g) || []
    lista.push(op)
    porGrupo.set(g, lista)
  }
  const saida: { grupo: GrupoCategoriaLancamento; label: string; opcoes: CategoriaDespesaOpcao[] }[] = []
  for (const g of GRUPOS_CATEGORIA_LANCAMENTO) {
    const opcoes = porGrupo.get(g.id)
    if (opcoes?.length) saida.push({ grupo: g.id, label: g.label, opcoes })
  }
  const extras = porGrupo.get('EXTRA')
  if (extras?.length) {
    saida.push({
      grupo: modulo === 'fazenda' ? 'FAZENDA' : 'FROTA',
      label: 'Personalizadas',
      opcoes: extras,
    })
  }
  return saida
}

export function rotuloCategoriaDespesa(categoria: string, contaId?: string | null) {
  if (categoria === 'DIESEL_S10') return 'Diesel'
  const fixa = CATEGORIAS_DESPESA_TRANSPORTE.find((item) => item.value === categoria)
  if (fixa) return fixa.label
  const extra = listarCategoriasDespesaExtras(contaId).find((item) => item.value === categoria)
  return extra?.label ?? categoria
}

/** Comparação estável de categoria (acento/caixa/espaço). */
export function normalizarCategoriaFiltro(valor: string) {
  return String(valor || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
}

/**
 * Opções do filtro/modal de Custos:
 * lista padrão (com Milho) + personalizadas da conta + categorias já usadas nos lançamentos.
 */
export function montarOpcoesCategoriaCustos(
  contaId?: string | null,
  categoriasNosLancamentos: Iterable<string> = [],
): CategoriaDespesaOpcao[] {
  const base = listarCategoriasDespesaTodas(contaId, 'todas')
  const porChave = new Map<string, CategoriaDespesaOpcao>()

  const registrar = (op: CategoriaDespesaOpcao) => {
    const value = String(op.value || '').trim()
    const label = String(op.label || '').trim()
    if (!value || !label) return
    const chaveValor = normalizarCategoriaFiltro(value)
    const chaveLabel = normalizarCategoriaFiltro(label)
    if (!porChave.has(chaveValor)) porChave.set(chaveValor, { value, label, grupo: op.grupo })
    if (!porChave.has(chaveLabel)) porChave.set(chaveLabel, { value, label, grupo: op.grupo })
  }

  for (const op of base) registrar(op)

  for (const raw of categoriasNosLancamentos) {
    const value = String(raw || '').trim()
    if (!value) continue
    const chave = normalizarCategoriaFiltro(value)
    if (porChave.has(chave)) continue
    const label = rotuloCategoriaDespesa(value, contaId)
    registrar({ value, label: label || value })
  }

  const saida: CategoriaDespesaOpcao[] = []
  const vistoValue = new Set<string>()
  for (const op of porChave.values()) {
    const chave = normalizarCategoriaFiltro(op.value)
    if (vistoValue.has(chave)) continue
    vistoValue.add(chave)
    saida.push(op)
  }
  return saida
}

export function categoriaDespesaCorrespondeFiltro(
  categoriaLancamento: string,
  filtroCategoria: string,
  contaId?: string | null,
) {
  if (!filtroCategoria) return true
  const alvo = normalizarCategoriaFiltro(filtroCategoria)
  const valor = normalizarCategoriaFiltro(categoriaLancamento)
  if (valor === alvo) return true
  const rotulo = normalizarCategoriaFiltro(rotuloCategoriaDespesa(categoriaLancamento, contaId))
  return rotulo === alvo
}

export function rotuloTipoManutencao(tipo?: string | null) {
  if (!tipo) return ''
  if (tipo === 'PNEU') return 'Pneu'
  return TIPOS_MANUTENCAO.find((item) => item.value === tipo)?.label ?? tipo
}

export function rotuloSistemaPreventiva(sistema: string) {
  return SISTEMAS_PREVENTIVA.find((item) => item.value === sistema)?.label ?? sistema
}

export function rotuloAlertaKm(alerta?: string) {
  if (alerta === 'VENCIDO') return 'Vencido'
  if (alerta === 'PROXIMO') return 'Próximo'
  return 'Em dia'
}

const LIMIAR_KM_PROXIMO = 5000

export function diasAteValidade(validadeEm?: string | Date | null, agora = new Date()): number | null {
  if (!validadeEm) return null
  const fim = validadeEm instanceof Date ? new Date(validadeEm) : new Date(String(validadeEm).slice(0, 10))
  if (Number.isNaN(fim.getTime())) return null
  const hoje = new Date(agora)
  hoje.setHours(0, 0, 0, 0)
  fim.setHours(0, 0, 0, 0)
  return Math.floor((fim.getTime() - hoje.getTime()) / 86_400_000)
}

export function calcularAlertaPreventiva(opcoes: {
  kmTroca?: number | null
  validadeEm?: string | Date | null
  hodometroAtual?: number | null
  limiarKm?: number
}): {
  alerta: PreventivaAlerta
  kmRestante: number | null
  diasRestantes: number | null
  rotuloRestante: string | null
  urgencia: number
} {
  const limiar = opcoes.limiarKm ?? LIMIAR_KM_PROXIMO
  const hod = Number(opcoes.hodometroAtual) || 0
  const diasRestantes = diasAteValidade(opcoes.validadeEm)

  if (diasRestantes != null) {
    let alerta: PreventivaAlerta = 'OK'
    if (diasRestantes < 0) alerta = 'VENCIDO'
    else if (diasRestantes <= 30) alerta = 'PROXIMO'
    const rotuloRestante =
      diasRestantes < 0
        ? `Vencido há ${Math.abs(diasRestantes).toLocaleString('pt-BR')} dia${Math.abs(diasRestantes) === 1 ? '' : 's'}`
        : diasRestantes === 0
          ? 'Vence hoje'
          : `Vence em ${diasRestantes.toLocaleString('pt-BR')} dia${diasRestantes === 1 ? '' : 's'}`
    const urgencia =
      alerta === 'VENCIDO' ? 2_000_000 - diasRestantes : alerta === 'PROXIMO' ? 1_000_000 - diasRestantes : 0
    return { alerta, kmRestante: null, diasRestantes, rotuloRestante, urgencia }
  }

  if (opcoes.kmTroca != null && !Number.isNaN(Number(opcoes.kmTroca))) {
    const kmTroca = Number(opcoes.kmTroca)
    const kmRestante = Math.round(kmTroca - hod)
    let alerta: PreventivaAlerta = 'OK'
    if (hod >= kmTroca) alerta = 'VENCIDO'
    else if (hod >= kmTroca - limiar) alerta = 'PROXIMO'
    const rotuloRestante =
      kmRestante < 0
        ? `Vencido há ${Math.abs(kmRestante).toLocaleString('pt-BR')} km`
        : kmRestante === 0
          ? 'No KM de troca'
          : `Faltam ${kmRestante.toLocaleString('pt-BR')} km`
    const urgencia =
      alerta === 'VENCIDO' ? 2_000_000 - kmRestante : alerta === 'PROXIMO' ? 1_000_000 - kmRestante : 0
    return { alerta, kmRestante, diasRestantes: null, rotuloRestante, urgencia }
  }

  return { alerta: 'OK', kmRestante: null, diasRestantes: null, rotuloRestante: null, urgencia: 0 }
}

export function ordenarPreventivasPorUrgencia<T extends { urgencia?: number; alerta?: string }>(itens: T[]): T[] {
  return [...itens].sort((a, b) => (b.urgencia || 0) - (a.urgencia || 0))
}

export function hrefManutencaoPreventiva(placa?: string | null, soAlertas = true) {
  const params = new URLSearchParams({ aba: 'preventiva' })
  if (placa) params.set('placa', placa)
  if (soAlertas) params.set('alerta', '1')
  return `/transportes/manutencao?${params.toString()}`
}

export function calcularSacas(qtdKg: number) {
  return qtdKg / 60
}

export function calcularToneladas(qtdKg: number) {
  return qtdKg / 1000
}
