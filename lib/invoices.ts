export type InvoiceStatus = 'Autorizada' | 'Autorizada/CC' | 'Cancelada' | 'Rejeitada' | 'Pendente' | 'Não enviada'

export function situacaoDaNota(status: string, temCarta = false): InvoiceStatus {
  if (status === 'CANCELADA') return 'Cancelada'
  if (status === 'AUTORIZADA') return temCarta ? 'Autorizada/CC' : 'Autorizada'
  if (status === 'REJEITADA') return 'Rejeitada'
  if (status === 'PROCESSANDO') return 'Pendente'
  return 'Não enviada'
}
export type ShippingStatus = 'entregue' | 'em-transito' | null

export interface Invoice {
  id: string
  dataEmissao: string
  dataIso?: string
  serie: string
  numero: string
  cliente: string
  emitente: string
  documento?: string
  ie?: string
  documentoProdutor?: string
  ieProdutor?: string
  produtorId?: string
  propriedadeId?: string
  contaId?: string
  nomeConta?: string | null
  clienteId?: string
  tipoDocumento?: string
  tipoOperacao?: string
  cfops?: string[]
  conferencia?: 'pendente' | 'conferida'
  statusProcessamento?:
    | 'PENDENTE'
    | 'AGUARDANDO_XML'
    | 'XML_COMPLETO'
    | 'EM_REVISAO'
    | 'PROCESSADA_FAZENDA'
    | 'PROCESSADA_TRANSPORTE'
    | 'IGNORADA_PESSOAL'
  chave?: string
  xmlContra?: string
  propriedade: string
  valor: number
  tipo: 'receita' | 'despesa'
  situacao: InvoiceStatus
  transporte: ShippingStatus
  origem: 'produtor' | 'contra'
  /** 55 = NF-e, 57 = CT-e */
  modeloDocumento?: '55' | '57'
  percursoCte?: string
  placaCte?: string
}

export const invoices: Invoice[] = []

export const resumo = {
  notas: 0,
  receitas: 0,
  despesas: 0,
  saldo: 0,
}

export const formatBRL = (value: number) =>
  value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

export function downloadInvoiceXml(invoice: Invoice) {
  const escape = (value: string) =>
    value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<NFe>
  <infNFe>
    <ide>
      <serie>${escape(invoice.serie)}</serie>
      <nNF>${escape(invoice.numero)}</nNF>
      <dhEmi>${escape(invoice.dataEmissao)}</dhEmi>
    </ide>
    <emit><xNome>${escape(invoice.emitente)}</xNome></emit>
    <dest><xNome>${escape(invoice.cliente)}</xNome></dest>
    <total><vNF>${invoice.valor.toFixed(2)}</vNF></total>
  </infNFe>
</NFe>`
  const blob = new Blob([xml], { type: 'application/xml' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `NFe-${invoice.numero}.xml`
  anchor.click()
  URL.revokeObjectURL(url)
}
