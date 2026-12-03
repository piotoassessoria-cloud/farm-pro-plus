import type { Ambiente } from '@/lib/ambiente'

export type ParteNfe = {
  nome: string
  documento: string
  inscricaoEstadual: string
  logradouro: string
  numero: string
  bairro: string
  municipio: string
  uf: string
  cep: string
  telefone: string
}

export type ItemNfe = {
  codigo: string
  descricao: string
  ncm: string
  cfop: string
  unidade: string
  quantidade: number
  valorUnitario: number
  cst: string
  aliquotaIcms?: number
  reducaoIcms?: number
  diferimentoIcms?: number
  icmsDesonerado?: boolean
  aliquotaFcp?: number
  baseStRetido?: number
  aliquotaSt?: number
  icmsStRetido?: number
  icmsSubstituto?: number
  classificacaoIbs?: string
  /** Informações adicionais do produto (`infAdProd`) — ex.: nº de série. */
  infAdProd?: string
}

export type PedidoAutorizacao = {
  certificadoPfx: string
  certificadoSenha: string
  chave: string
  natureza: string
  tipo: 'saida' | 'entrada'
  dhEmi: string
  informacoes: string
  desconto: number
  frete: string
  placa?: string
  ufPlaca?: string
  volumes?: string
  especie?: string
  pesoBruto?: string
  pesoLiquido?: string
  pagamento?: string
  finalidade?: 'devolucao' | 'complementar'
  chaveReferenciada?: string
  ambiente?: Ambiente
  /** Obrigatório quando tpEmis da chave ≠ 1 (ex.: SVC-AN = 6). */
  contingencia?: { dhCont: string; xJust: string }
  emitente: ParteNfe
  destinatario: ParteNfe
  produtos: ItemNfe[]
}

export type PedidoCancelamento = {
  certificadoPfx: string
  certificadoSenha: string
  chave: string
  protocolo: string
  justificativa: string
  documento: string
  ambiente?: Ambiente
}

export type PedidoCartaCorrecao = {
  certificadoPfx: string
  certificadoSenha: string
  chave: string
  documento: string
  correcao: string
  sequencia: number
  ambiente?: Ambiente
}

export type TipoManifestacaoDestinatario = 'ciencia' | 'confirmacao' | 'desconhecimento' | 'nao_realizada'

export type PedidoManifestacao = {
  certificadoPfx: string
  certificadoSenha: string
  chave: string
  documento: string
  tipo: TipoManifestacaoDestinatario
  justificativa?: string
  ambiente?: Ambiente
}

export type RetornoSefaz = {
  autorizado: boolean
  cStat: string
  xMotivo: string
  protocolo?: string
  dhRecbto?: string
  xml?: string
  /** Preenchido por /api/sefaz/manifestar após ciência/confirmação. */
  xmlBaixado?: boolean
  nfeRecebidaId?: string
}

export type RetornoConsultaProtocolo = RetornoSefaz & {
  situacao?: string
  cancelada?: boolean
}
