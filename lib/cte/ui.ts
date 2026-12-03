import type { Invoice } from '@/lib/invoices'
import type { NotaFiscalEmitida } from '@/components/nota-fiscal/types'

export type CteApi = {
  id: string
  modelo: string
  chaveAcesso: string
  numero: number
  serie: number
  dataEmissao: string
  naturezaOperacao: string
  cfop: string
  valorPrestacao: number
  valorReceber: number
  ufInicio: string
  ufFim: string
  municipioInicio: string
  municipioFim: string
  emitenteCnpjCpf: string
  emitenteNome: string
  tomadorCnpjCpf: string
  tomadorNome: string
  placaVeiculo: string
  motoristaCpf: string
  motoristaNome: string
  chavesNfeVinculadas: string[]
  xmlOriginal: string
  statusXml?: string
  protocolo: string
  dhAutorizacao: string
  origem: string
  status: string
  statusProcessamento: string
  centroCustoFazendaId?: string | null
  safraId?: string | null
  viagemFreteId?: string | null
  despesaId?: string | null
  observacao?: string
  contaId: string
}

export function cteParaInvoice(cte: CteApi): Invoice & {
  modeloDocumento?: '55' | '57'
  percursoCte?: string
  placaCte?: string
  cteDetalhe?: CteApi
} {
  const emitida = cte.origem === 'EMITIDA'
  const dataIso =
    typeof cte.dataEmissao === 'string'
      ? cte.dataEmissao.slice(0, 10)
      : new Date(cte.dataEmissao).toISOString().slice(0, 10)
  const [y, m, d] = dataIso.split('-')
  return {
    id: `cte:${cte.id}`,
    dataEmissao: `${d}/${m}/${y}`,
    dataIso,
    serie: String(cte.serie),
    numero: String(cte.numero),
    cliente: emitida ? cte.tomadorNome || 'Tomador' : cte.emitenteNome || 'Transportadora',
    emitente: cte.emitenteNome || 'Emitente CT-e',
    documento: emitida ? cte.tomadorCnpjCpf : cte.emitenteCnpjCpf,
    chave: cte.chaveAcesso,
    xmlContra: cte.xmlOriginal,
    propriedade: `${cte.ufInicio || '—'} → ${cte.ufFim || '—'}`,
    valor: cte.valorPrestacao,
    tipo: emitida ? 'receita' : 'despesa',
    situacao: cte.status === 'CANCELADA' ? 'Cancelada' : 'Autorizada',
    transporte: null,
    origem: emitida ? 'produtor' : 'contra',
    tipoDocumento: 'cte',
    tipoOperacao: emitida ? 'saida' : 'entrada',
    cfops: cte.cfop ? [cte.cfop] : [],
    statusProcessamento: cte.statusProcessamento as Invoice['statusProcessamento'],
    contaId: cte.contaId,
    modeloDocumento: '57',
    percursoCte: `${cte.ufInicio || '—'} → ${cte.ufFim || '—'}`,
    placaCte: cte.placaVeiculo || undefined,
    cteDetalhe: cte,
  }
}

/** Stub mínimo para ações que esperam NotaFiscalEmitida (download XML etc.). */
export function cteParaNotaStub(cte: CteApi): NotaFiscalEmitida {
  return {
    id: `cte:${cte.id}`,
    numeroNota: cte.numero,
    serie: cte.serie,
    chaveAcesso: cte.chaveAcesso,
    dataEmissao: cte.dataEmissao,
    propriedadeId: '',
    produtorId: '',
    tipo: cte.origem === 'EMITIDA' ? 'saida' : 'entrada',
    tipoDocumento: 'cte',
    naturezaId: cte.cfop || cte.naturezaOperacao,
    clienteId: '',
    produtos: [],
    subtotal: cte.valorPrestacao,
    desconto: 0,
    total: cte.valorPrestacao,
    placaVeiculo: cte.placaVeiculo,
    status: cte.status === 'CANCELADA' ? 'CANCELADA' : 'AUTORIZADA',
    protocolo: cte.protocolo,
    dhAutorizacao: cte.dhAutorizacao,
    xmlAutorizado: cte.xmlOriginal,
    observacoes: `CT-e ${cte.ufInicio}→${cte.ufFim}`,
  }
}

export function parseChavesNfe(json: string | null | undefined): string[] {
  if (!json) return []
  try {
    const parsed = JSON.parse(json) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.map((c) => String(c).replace(/\D/g, '')).filter((c) => c.length === 44)
  } catch {
    return []
  }
}
