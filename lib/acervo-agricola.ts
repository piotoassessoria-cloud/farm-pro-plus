export type ItemAcervo = {
  codigo: string
  descricao: string
}

export type CfopAcervo = ItemAcervo & {
  tipo: 'Entrada' | 'Saída'
}

export const ACERVO_NCMS: ItemAcervo[] = [
  { codigo: '01022990', descricao: 'Outros bovinos vivos' },
  { codigo: '01041011', descricao: 'Ovinos reprodutores de raça pura' },
  { codigo: '04012010', descricao: 'Leite UHT' },
  { codigo: '07133319', descricao: 'Feijão comum, exceto para semeadura' },
  { codigo: '08039000', descricao: 'Bananas frescas ou secas' },
  { codigo: '09011110', descricao: 'Café não torrado, não descafeinado, em grão' },
  { codigo: '10011100', descricao: 'Trigo duro para semeadura' },
  { codigo: '10011900', descricao: 'Trigo duro, exceto para semeadura' },
  { codigo: '10019100', descricao: 'Trigo e misturas de trigo com centeio, para semeadura' },
  { codigo: '10019900', descricao: 'Trigo e misturas de trigo com centeio, exceto para semeadura' },
  { codigo: '10051000', descricao: 'Milho para semeadura' },
  { codigo: '10059010', descricao: 'Milho em grão, exceto para semeadura' },
  { codigo: '10061092', descricao: 'Arroz com casca, não parboilizado' },
  { codigo: '10063021', descricao: 'Arroz semibranqueado' },
  { codigo: '10082190', descricao: 'Painço, exceto para semeadura' },
  { codigo: '12011000', descricao: 'Soja para semeadura' },
  { codigo: '12019000', descricao: 'Soja, mesmo triturada, exceto para semeadura' },
  { codigo: '12060010', descricao: 'Sementes de girassol para semeadura' },
  { codigo: '12072110', descricao: 'Sementes de algodão para semeadura' },
  { codigo: '12149000', descricao: 'Outros produtos forrageiros' },
  { codigo: '15071000', descricao: 'Óleo de soja em bruto' },
  { codigo: '17011400', descricao: 'Outros açúcares de cana' },
  { codigo: '20089900', descricao: 'Outras frutas preparadas ou conservadas' },
  { codigo: '23040010', descricao: 'Bagaços e outros resíduos sólidos da extração do óleo de soja' },
  { codigo: '31052000', descricao: 'Adubos minerais ou químicos com nitrogênio, fósforo e potássio' },
  { codigo: '38089199', descricao: 'Outros inseticidas' },
  { codigo: '44034900', descricao: 'Outras madeiras tropicais em bruto' },
  { codigo: '52010020', descricao: 'Algodão simplesmente debulhado' },
]

export const ACERVO_CFOPS: CfopAcervo[] = [
  { codigo: '1101', tipo: 'Entrada', descricao: 'Compra para industrialização ou produção rural' },
  { codigo: '1102', tipo: 'Entrada', descricao: 'Compra para comercialização' },
  { codigo: '1151', tipo: 'Entrada', descricao: 'Transferência para industrialização ou produção rural' },
  { codigo: '1152', tipo: 'Entrada', descricao: 'Transferência de mercadoria adquirida ou recebida de terceiros' },
  { codigo: '1552', tipo: 'Entrada', descricao: 'Transferência de bem do ativo imobilizado' },
  { codigo: '1902', tipo: 'Entrada', descricao: 'Retorno de mercadoria remetida para depósito' },
  { codigo: '1949', tipo: 'Entrada', descricao: 'Outra entrada de mercadoria ou prestação de serviço não especificada' },
  { codigo: '1201', tipo: 'Entrada', descricao: 'Devolução de venda de produção do estabelecimento' },
  { codigo: '1551', tipo: 'Entrada', descricao: 'Compra de bem para o ativo imobilizado' },
  { codigo: '1901', tipo: 'Entrada', descricao: 'Entrada para depósito fechado ou armazém geral' },
  { codigo: '2101', tipo: 'Entrada', descricao: 'Compra para industrialização ou produção rural, interestadual' },
  { codigo: '2102', tipo: 'Entrada', descricao: 'Compra para comercialização, interestadual' },
  { codigo: '2201', tipo: 'Entrada', descricao: 'Devolução de venda de produção do estabelecimento, interestadual' },
  { codigo: '2901', tipo: 'Entrada', descricao: 'Entrada para depósito, interestadual' },
  { codigo: '5101', tipo: 'Saída', descricao: 'Venda de produção do estabelecimento' },
  { codigo: '5102', tipo: 'Saída', descricao: 'Venda de mercadoria adquirida ou recebida de terceiros' },
  { codigo: '5104', tipo: 'Saída', descricao: 'Venda de mercadoria adquirida de terceiros sujeita a substituição tributária' },
  { codigo: '5151', tipo: 'Saída', descricao: 'Transferência de produção do estabelecimento' },
  { codigo: '5152', tipo: 'Saída', descricao: 'Transferência de mercadoria adquirida ou recebida de terceiros' },
  { codigo: '5551', tipo: 'Saída', descricao: 'Venda de bem do ativo imobilizado' },
  { codigo: '5552', tipo: 'Saída', descricao: 'Transferência de bem do ativo imobilizado' },
  { codigo: '5201', tipo: 'Saída', descricao: 'Devolução de compra para industrialização ou produção rural' },
  { codigo: '5601', tipo: 'Saída', descricao: 'Transferência de crédito de ICMS acumulado' },
  { codigo: '5602', tipo: 'Saída', descricao: 'Transferência de saldo credor de ICMS' },
  { codigo: '5902', tipo: 'Saída', descricao: 'Retorno de mercadoria utilizada na industrialização' },
  { codigo: '5949', tipo: 'Saída', descricao: 'Outra saída de mercadoria ou prestação de serviço não especificada' },
  { codigo: '5901', tipo: 'Saída', descricao: 'Remessa para depósito ou armazenagem' },
  { codigo: '5905', tipo: 'Saída', descricao: 'Remessa para depósito fechado' },
  { codigo: '5908', tipo: 'Saída', descricao: 'Remessa de bem por contrato de comodato ou locação' },
  { codigo: '6101', tipo: 'Saída', descricao: 'Venda de produção do estabelecimento, interestadual' },
  { codigo: '6102', tipo: 'Saída', descricao: 'Venda de mercadoria adquirida ou recebida de terceiros, interestadual' },
  { codigo: '6151', tipo: 'Saída', descricao: 'Transferência de produção do estabelecimento, interestadual' },
  { codigo: '6152', tipo: 'Saída', descricao: 'Transferência de mercadoria adquirida ou recebida de terceiros, interestadual' },
  { codigo: '6201', tipo: 'Saída', descricao: 'Devolução de compra para industrialização, interestadual' },
  { codigo: '6901', tipo: 'Saída', descricao: 'Remessa para depósito ou armazenagem, interestadual' },
]

export const MODALIDADES_FRETE: ItemAcervo[] = [
  { codigo: '0', descricao: 'Contratação do frete por conta do remetente (CIF)' },
  { codigo: '1', descricao: 'Contratação do frete por conta do destinatário (FOB)' },
  { codigo: '2', descricao: 'Contratação do frete por conta de terceiros' },
  { codigo: '3', descricao: 'Transporte próprio por conta do remetente' },
  { codigo: '4', descricao: 'Transporte próprio por conta do destinatário' },
  { codigo: '9', descricao: 'Sem ocorrência de transporte' },
]

export const MEIOS_PAGAMENTO: ItemAcervo[] = [
  { codigo: '01', descricao: 'Dinheiro' },
  { codigo: '02', descricao: 'Cheque' },
  { codigo: '03', descricao: 'Cartão de crédito' },
  { codigo: '04', descricao: 'Cartão de débito' },
  { codigo: '05', descricao: 'Crédito loja' },
  { codigo: '15', descricao: 'Boleto bancário' },
  { codigo: '16', descricao: 'Depósito bancário' },
  { codigo: '17', descricao: 'Pagamento instantâneo (PIX)' },
  { codigo: '18', descricao: 'Transferência bancária ou carteira digital' },
  { codigo: '90', descricao: 'Sem pagamento' },
  { codigo: '99', descricao: 'Outros' },
]

export const UNIDADES_MEDIDA: ItemAcervo[] = [
  { codigo: 'KG', descricao: 'Quilograma' },
  { codigo: 'G', descricao: 'Grama' },
  { codigo: 'TON', descricao: 'Tonelada' },
  { codigo: 'SC', descricao: 'Saca' },
  { codigo: 'UN', descricao: 'Unidade' },
  { codigo: 'CB', descricao: 'Cabeça' },
  { codigo: 'L', descricao: 'Litro' },
  { codigo: 'ML', descricao: 'Mililitro' },
  { codigo: 'CX', descricao: 'Caixa' },
  { codigo: 'FD', descricao: 'Fardo' },
  { codigo: 'BD', descricao: 'Balde' },
  { codigo: 'DZ', descricao: 'Dúzia' },
  { codigo: 'MIL', descricao: 'Milheiro' },
  { codigo: 'M', descricao: 'Metro' },
  { codigo: 'M2', descricao: 'Metro quadrado' },
  { codigo: 'M3', descricao: 'Metro cúbico' },
  { codigo: 'HA', descricao: 'Hectare' },
]

export type ProdutoRecomendado = {
  descricao: string
  unidade: string
  ncm: string
}

export const PRODUTOS_RECOMENDADOS: ProdutoRecomendado[] = [
  { descricao: 'Bois vivos', unidade: 'CB', ncm: '01029000' },
  { descricao: 'Bovinos para reprodução', unidade: 'CB', ncm: '01022110' },
  { descricao: 'Suínos para abate', unidade: 'CB', ncm: '01039200' },
  { descricao: 'Leitões para engorda', unidade: 'CB', ncm: '01039100' },
  { descricao: 'Gergelim', unidade: 'UN', ncm: '12074090' },
  { descricao: 'Almeirão Catalonha', unidade: 'KG', ncm: '07052900' },
  { descricao: 'Banana nanica', unidade: 'KG', ncm: '08039000' },
  { descricao: 'Banana da terra', unidade: 'KG', ncm: '08039000' },
  { descricao: 'Abacate Hass', unidade: 'KG', ncm: '08044000' },
  { descricao: 'Palmeira Fenix', unidade: 'UN', ncm: '06012000' },
  { descricao: 'Lírio', unidade: 'UN', ncm: '06039000' },
  { descricao: 'Imbé', unidade: 'UN', ncm: '06039000' },
  { descricao: 'Centeio', unidade: 'KG', ncm: '10029000' },
  { descricao: 'Palha de trigo', unidade: 'KG', ncm: '12130000' },
  { descricao: 'Cevada Imperatriz granel', unidade: 'UN', ncm: '10039090' },
  { descricao: 'Triticale', unidade: 'KG', ncm: '10086090' },
  { descricao: 'Soja em grãos', unidade: 'KG', ncm: '12019000' },
  { descricao: 'Milho em grão', unidade: 'KG', ncm: '10059010' },
  { descricao: 'SSP - Super Simples 19% GRN', unidade: 'KG', ncm: '31031900' },
  { descricao: 'Plataforma de corte draper Massey Ferguson MF 9250 Dynaflex', unidade: 'UN', ncm: '84339090' },
  { descricao: 'Plataforma de corte Massey Ferguson MF 910 Flexible 30 pés', unidade: 'UN', ncm: '84339090' },
  { descricao: 'Pulverizador marca John Deere PV 4025', unidade: 'UN', ncm: '84244900' },
]

export const OBSERVACOES_FISCAIS_PADRAO: string[] = [
  'Funrural recolhido pela folha de pagamento conforme art. 14 da Lei 13.606/2018. Senar de 0,20% conforme Anexo IV da IN RFB 2110/2022. O comprador é responsável pelo recolhimento.',
  'Produto de produção própria do estabelecimento rural.',
  'ICMS diferido conforme a legislação do estado de origem da mercadoria.',
  'Mercadoria destinada à comercialização, saída de produção do estabelecimento do produtor rural.',
  'Operação sem incidência de IPI, por se tratar de produtor rural.',
]

export const OBSERVACAO_TRANSFERENCIA_ATIVO =
  'Transferência de bem do ativo imobilizado para outro estabelecimento do mesmo produtor rural. Operação não sujeita ao ICMS nos termos do art. 4º, inciso XIV, da Lei Complementar nº 87/96.'

function ehTransferenciaAtivo(tipoNota?: string | null, cfop?: string | null) {
  const digitos = String(cfop || '').replace(/\D/g, '')
  return (
    tipoNota === 'transferencia' ||
    ['1552', '5552', '5152', '6152', '5408', '6408'].includes(digitos)
  )
}

/** Chave estável dos dados da nota que influenciam a frase complementar. */
export function chaveObservacaoComplementar(opcoes: {
  tipoNota?: string | null
  cfop?: string | null
  totalNota: number
}) {
  const total = Number.isFinite(opcoes.totalNota) ? Number(opcoes.totalNota.toFixed(2)) : 0
  return [
    String(opcoes.tipoNota || '').trim().toLowerCase(),
    String(opcoes.cfop || '').replace(/\D/g, ''),
    total.toFixed(2),
  ].join('|')
}

/**
 * @deprecated Preferir montarObsComplementarPadrao em lib/ia/obs-complementar-padrao.ts
 * Mantido para compat: NÃO inclui Funrural (evita duplicar com o botão Funrural/Senar).
 */
export function montarObservacaoComplementarDeterministica(opcoes: {
  tipoNota?: string | null
  cfop?: string | null
  totalNota: number
  textoFunrural?: string
}): string {
  if (ehTransferenciaAtivo(opcoes.tipoNota, opcoes.cfop)) return OBSERVACAO_TRANSFERENCIA_ATIVO
  return [
    'Produto de produção própria do estabelecimento rural.',
    'Mercadoria destinada à comercialização, saída de produção do estabelecimento do produtor rural.',
    'ICMS diferido conforme a legislação do estado de origem da mercadoria.',
  ].join('\n\n')
}

/** Frases padrão priorizadas pelo tipo/CFOP (e opcionalmente sugestão da IA). */
export function observacoesPadraoPorContexto(opcoes: {
  tipoNota?: string | null
  cfop?: string | null
  sugestaoIa?: string | null
}): string[] {
  const transferencia = ehTransferenciaAtivo(opcoes.tipoNota, opcoes.cfop)

  const prioridade: string[] = []
  const sugestao = String(opcoes.sugestaoIa || '').trim()
  if (sugestao) prioridade.push(sugestao)
  if (transferencia) prioridade.push(OBSERVACAO_TRANSFERENCIA_ATIVO)

  const vistos = new Set(prioridade.map((f) => f.toLowerCase()))
  for (const frase of OBSERVACOES_FISCAIS_PADRAO) {
    if (vistos.has(frase.toLowerCase())) continue
    prioridade.push(frase)
    vistos.add(frase.toLowerCase())
  }
  return prioridade
}

export const TIPOS_NOTA_FISCAL = [
  { codigo: 'venda', descricao: 'Venda', operacao: 'saida' },
  { codigo: 'compra', descricao: 'Compra', operacao: 'entrada' },
  { codigo: 'remessa', descricao: 'Remessa', operacao: 'saida' },
  { codigo: 'retorno', descricao: 'Retorno', operacao: 'entrada' },
  { codigo: 'transferencia', descricao: 'Transferência', operacao: 'saida' },
  { codigo: 'devolucao', descricao: 'Devolução', operacao: 'entrada' },
  { codigo: 'ajuste', descricao: 'Ajuste', operacao: 'saida' },
] as const

export const TIPOS_OPERACAO = [
  { codigo: 'saida', descricao: 'Saída da propriedade' },
  { codigo: 'entrada', descricao: 'Entrada na propriedade' },
] as const

const PALAVRAS_NATUREZA: Record<string, string[]> = {
  venda: ['venda'],
  compra: ['compra'],
  remessa: ['remessa'],
  retorno: ['retorno'],
  transferencia: ['transfer'],
  devolucao: ['devolu'],
  ajuste: ['ajuste', 'outra'],
}

export function cfopsPorTipo(tipoNota: string | null | undefined) {
  const tipo = tipoNota === 'entrada' ? 'Entrada' : 'Saída'
  return ACERVO_CFOPS.filter((item) => item.tipo === tipo)
}

export function naturezasRecomendadas(tipoNota: string | null | undefined, operacao: string | null | undefined) {
  const direcao = operacao === 'entrada' ? 'Entrada' : 'Saída'
  const base = ACERVO_CFOPS.filter((item) => item.tipo === direcao)
  const palavras = PALAVRAS_NATUREZA[tipoNota || ''] ?? []
  const filtradas = base.filter((item) => palavras.some((palavra) => semAcento(item.descricao).includes(palavra)))
  return filtradas.length > 0 ? filtradas : base
}

function semAcento(valor: string) {
  return valor.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
}

export function opcoesAcervo(itens: ItemAcervo[]) {
  return itens.map((item) => ({ value: item.codigo, label: `${item.codigo} - ${item.descricao}` }))
}
