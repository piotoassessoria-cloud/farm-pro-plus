  import { PRODUTOS_RECOMENDADOS } from '@/lib/acervo-agricola'
  import { gravarCadastroCache, lerCadastroCache } from '@/lib/dados-locais'
  import { gravarItem, lerItem } from '@/lib/sessao'

  export type Produto = {
    id: string
    descricao: string
    ncm: string
    unidade: string
    quantidade: number
    valorUnitario: number
    /** Baixa automática no estoque ao autorizar NF-e de saída (grãos/produção). */
    itemEstoqueId?: string | null
    ativo?: boolean
    cfop?: string
    cst?: string
    aliquotaIcms?: number
    reducaoIcms?: number
    diferimentoIcms?: number
    aliquotaFcp?: number
    baseStRetido?: number
    aliquotaSt?: number
    icmsStRetido?: number
    icmsSubstituto?: number
    ibsCbs?: string
    icmsDesonerado?: boolean
    /** Quando true, grava nº de série / descrição extra em infAdProd na NF-e. */
    incluirDescricao?: boolean
    /** Número de série do bem (máquina, implemento, etc.). */
    numeroSerie?: string
    /** Texto livre adicional do item (além do nº de série). */
    descricaoAdicional?: string
  }
  
  export type StatusNota = 'AUTORIZADA' | 'PROCESSANDO' | 'CANCELADA' | 'RASCUNHO' | 'REJEITADA'
  
  export type NotaFiscalEmitida = {
    id: string
    numeroNota: number
    serie: number
    chaveAcesso: string
    dataEmissao: string
    propriedadeId: string
    produtorId: string
    tipo: string
    tipoDocumento?: string
    destinoPropriedadeId?: string
    naturezaId: string
    clienteId: string
    produtos: Produto[]
    subtotal: number
    desconto: number
    total: number
    observacoes?: string
    placaVeiculo?: string
    frete?: string
    ufPlaca?: string
    volumes?: string
    especie?: string
    pesoBruto?: string
    pesoLiquido?: string
    pagamento?: string
    status: StatusNota
    protocolo?: string
    dhAutorizacao?: string
    motivoSefaz?: string
    cStat?: string
    ambiente?: 'homologacao' | 'producao'
    ieEmitente?: string
    xmlAutorizado?: string
    protocoloCancelamento?: string
    dhCancelamento?: string
    finalidade?: 'devolucao' | 'complementar'
    chaveReferenciada?: string
    cartasCorrecao?: CartaCorrecao[]
    manifesto?: ManifestoEmitido
    conferencia?: 'pendente' | 'conferida'
    contingencia?: 'svc-an'
    contingenciaJustificativa?: string
  }

  export type CartaCorrecao = {
    sequencia: number
    texto: string
    protocolo?: string
    dhEvento?: string
    cStat?: string
    xml?: string
  }

  export type ManifestoEmitido = {
    chave: string
    numero: number
    serie: number
    status: 'AUTORIZADO' | 'RECUSADO' | 'ENCERRADO' | 'CANCELADO' | 'REJEITADO' | 'RASCUNHO'
    protocolo?: string
    cStat?: string
    motivo?: string
    dhAutorizacao?: string
    xml?: string
    protocoloEvento?: string
    dhEvento?: string
    xmlEvento?: string
    ambiente?: 'homologacao' | 'producao'
    rascunho?: {
      peso: string
      cidadeOrigem: string
      cidadeDestino: string
      ufsPercurso?: string[]
      veiculoId: string
      reboqueId?: string
      reboqueIds?: string[]
      capReboque?: string
      capReboques?: Record<string, string>
      motoristaId: string
      seguradora: string
      apolice: string
      notaIds: string[]
      /** IDs/chaves de CT-e importados vinculados ao MDF-e. */
      cteIds?: string[]
      chavesCte?: string[]
    }
  }
  
  export type SelectOption = {
    value: string
    label: string
  }

  export type Option = SelectOption
  
  export const unidades: SelectOption[] = [
    { value: 'SC', label: 'SC — Saca / Saco' },
    { value: 'KG', label: 'KG — Quilograma' },
    { value: 'TON', label: 'TON — Tonelada' },
    { value: 'UN', label: 'UN — Unidade' },
    { value: 'L', label: 'L — Litro' },
    { value: 'CX', label: 'CX — Caixa' },
    { value: 'M3', label: 'M3 — Metro Cúbico' },
  ]
  
  export const propriedades: SelectOption[] = []
  
  export const produtores: SelectOption[] = []
  
  export const tiposNota: SelectOption[] = [
    { value: 'saida', label: 'Saída (NFe de Venda / Transferência)' },
    { value: 'entrada', label: 'Entrada (NFe de Emissão Própria)' },
  ]
  
  export const naturezas: SelectOption[] = [
    { value: '5101', label: '5.101 - Venda de produção do estabelecimento' },
    { value: '5413', label: '5.413 - Devolução de compra para comercialização (Sem tributação)' },
    { value: '5551', label: '5.551 - Venda de bem do ativo imobilizado' },
    { value: '5901', label: '5.901 - Remessa para consolidação/remessa para depósito' },
  ]
  
  export const clientes: SelectOption[] = []
  
  export function formatCurrency(value: number): string {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    }).format(value)
  }
  
  export function parseDecimal(value: string): number {
    if (!value) return 0
    const clean = value.replace(/[^\d,-]/g, '').replace(',', '.')
    const parsed = Number.parseFloat(clean)
    return Number.isNaN(parsed) ? 0 : parsed
  }

  export type CertificadoStatus = 'a-vencer' | 'cadastrado' | 'sem' | 'vencido'

  export type ProdutorCadastro = {
    id: string
    nome: string
    documento: string
    inscricaoEstadual: string
    inscricoesEstaduais?: string[]
    telefone: string
    endereco: string
    cep?: string
    bairro?: string
    municipio?: string
    numero?: string
    complemento?: string
    uf?: string
    certificado?: CertificadoStatus
    certificadoPfx?: string
    certificadoSenha?: string
    certificadoArquivo?: string
    certificadoTitular?: string
    certificadoDocumento?: string
    certificadoValidadeIso?: string
    certificadoDocDiverge?: boolean
    diasVencimento?: number
    vencimento?: string
    ativo?: boolean
    envioAutomatico?: boolean
  }

  export type MatriculaImovelCadastro = {
    id: string
    numero: string
    cartorio?: string
    comarca?: string
    areaHa?: number | null
  }

  export type PropriedadeCadastro = {
    id: string
    nome: string
    inscricaoEstadual: string
    municipioUf: string
    areaHa: number
    ativo?: boolean
    matriculas?: MatriculaImovelCadastro[]
  }

  export type ClienteCadastro = {
    id: string
    nome: string
    documento: string
    inscricaoEstadual: string
    municipioUf: string
    endereco: string
    cep?: string
    bairro?: string
    municipio?: string
    numero?: string
    complemento?: string
    uf?: string
    telefone?: string
    email: string
    indicadorIe?: string
    ativo?: boolean
    envioAutomatico?: boolean
  }

  export const CAD_PRODUTORES_KEY = 'cad_produtores'
  export const CAD_PROPRIEDADES_KEY = 'cad_propriedades'
  export const CAD_CLIENTES_KEY = 'cad_clientes'
  export const CAD_PRODUTOS_KEY = 'cad_produtos'

  export const produtoresIniciais: ProdutorCadastro[] = []

  export const propriedadesIniciais: PropriedadeCadastro[] = []

  export const clientesIniciais: ClienteCadastro[] = []

  export function formatHectares(value: number): string {
    return `${value.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} ha`
  }

  export function loadCadastro<T>(key: string, fallback: T[]): T[] {
    if (typeof window === 'undefined') return fallback
    const cache = lerCadastroCache(key)
    if (cache) return cache as T[]
    // Fallback legado (antes da hidratação SQLite / chaves fora do Prisma).
    const raw = lerItem(key)
    if (!raw) return fallback
    try {
      const parsed = JSON.parse(raw) as unknown
      return Array.isArray(parsed) ? (parsed as T[]) : fallback
    } catch {
      return fallback
    }
  }

  export function saveCadastro<T>(key: string, items: T[]): void {
    const gerenciado =
      key === CAD_PRODUTORES_KEY ||
      key === CAD_PROPRIEDADES_KEY ||
      key === CAD_CLIENTES_KEY ||
      key === CAD_PRODUTOS_KEY
    if (gerenciado) {
      gravarCadastroCache(key, items as unknown[])
      return
    }
    gravarItem(key, JSON.stringify(items))
  }

  export function resolveCadastro<T>(key: string, iniciais: T[], isLegado: (items: T[]) => boolean): T[] {
    if (typeof window === 'undefined') return iniciais
    const raw = lerItem(key)
    if (!raw) {
      if (iniciais.length) saveCadastro(key, iniciais)
      return iniciais
    }
    const loaded = loadCadastro(key, iniciais)
    if (loaded.length > 0 && isLegado(loaded)) {
      saveCadastro(key, iniciais)
      return iniciais
    }
    return loaded
  }

  export function garantirProdutosRecomendados(): Produto[] {
    if (typeof window === 'undefined') return []
    const salvos = loadCadastro<Produto>(CAD_PRODUTOS_KEY, [])
    const nomes = new Set(salvos.map((item) => semAcento(item.descricao)))
    const novos = PRODUTOS_RECOMENDADOS.filter((item) => !nomes.has(semAcento(item.descricao))).map((item) => ({
      id: crypto.randomUUID(),
      descricao: item.descricao,
      ncm: item.ncm,
      unidade: item.unidade,
      quantidade: 1,
      valorUnitario: 0,
      ativo: true,
    }))
    if (novos.length === 0) return salvos
    const next = [...novos, ...salvos]
    saveCadastro(CAD_PRODUTOS_KEY, next)
    return next
  }

  function semAcento(valor: string) {
    return valor.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  }

  export function produtoresParaOpcoes(items: ProdutorCadastro[]): SelectOption[] {
    return items.map((item) => ({
      value: item.id,
      label: `${item.nome} (CPF/CNPJ: ${item.documento})`,
    }))
  }

  export function propriedadesParaOpcoes(items: PropriedadeCadastro[]): SelectOption[] {
    return items.map((item) => {
      const ie = (item.inscricaoEstadual || '').trim()
      const nome = (item.nome || '').trim()
      return {
        value: item.id,
        label: ie ? (nome ? `IE ${ie} · ${nome}` : `IE ${ie}`) : nome,
      }
    })
  }

  export function clientesParaOpcoes(items: ClienteCadastro[]): SelectOption[] {
    return items.map((item) => ({
      value: item.id,
      label: `${item.nome} (CPF/CNPJ: ${item.documento})`,
    }))
  }

  export function nomeCadastro(
    id: string,
    cadastrados: { id: string; nome: string }[],
    opcoes: SelectOption[],
  ): string {
    const cadastrado = cadastrados.find((item) => item.id === id)
    if (cadastrado) return cadastrado.nome
    const opcao = opcoes.find((item) => item.value === id)
    if (!opcao) return id
    return opcao.label.split('(')[0]?.trim() || opcao.label
  }

  export const CAD_NATUREZAS_KEY = 'cad_naturezas'

  export type NaturezaCadastro = {
    id: string
    cfop: string
    descricao: string
    situacao?: 'ativa' | 'inativa'
    origemUf?: string
    destinoUf?: string
    quandoProduto?: string
  }

  export const naturezasIniciais: NaturezaCadastro[] = [
    { id: '5101', cfop: '5101', descricao: 'Venda de Produção da Propriedade', situacao: 'ativa' },
    { id: '5102', cfop: '5102', descricao: 'Saídas ou Prestações de serviços para o Estado', situacao: 'ativa' },
    { id: '5151', cfop: '5151', descricao: 'Transferência de Produção da Propriedade', situacao: 'ativa' },
    { id: '5908', cfop: '5908', descricao: 'REMESSA DE BEM POR CONTA DE CONTRATO DE COMODATO OU LOCAÇÃO', situacao: 'ativa' },
    { id: '5905', cfop: '5905', descricao: 'REMESSA PARA DEPÓSITO FECHADO', situacao: 'ativa' },
    { id: '5901', cfop: '5901', descricao: 'Remessa para Depósito ou Armazenagem', situacao: 'ativa' },
    { id: '5104', cfop: '5104', descricao: 'VENDA DE MERCADORIA ADQUIRIDA OU RECEBIDA DE TERCEIROS EM OPERAÇÃO COM MERCADORIA SUJEITA AO REGIME DE SUBSTITUIÇÃO TRIBUTÁRIA', situacao: 'ativa' },
    { id: '5551', cfop: '5551', descricao: 'Compra de Material para Uso ou Consumo', situacao: 'ativa' },
  ]

  export function naturezasParaOpcoes(items: NaturezaCadastro[]): SelectOption[] {
    return items.map((item) => ({
      value: item.cfop,
      label: item.descricao,
    }))
  }