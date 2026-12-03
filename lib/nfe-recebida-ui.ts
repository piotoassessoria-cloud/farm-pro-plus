import type { Invoice } from '@/lib/invoices'
import type { NotaFiscalEmitida } from '@/components/nota-fiscal/types'
import { xmlNfeCompleto } from '@/lib/nfe/xml-nfe-leitura'

export type NfeRecebidaApi = {
  id: string
  chaveAcesso: string
  numeroNota: number
  serie: number
  cnpjEmitente: string
  nomeEmitente: string
  ieEmitente: string
  ieDestinatario?: string
  dataEmissao: string | Date
  valorTotal: number
  statusProcessamento: string
  payloadXml?: string
  resumo?: boolean
  cancelada?: boolean
  conferencia?: string
  cSitNFe?: string
  contaId?: string
  nomeConta?: string | null
  produtorId?: string | null
  produtor?: { id: string; nome: string; documento: string } | null
  manifestoJson?: string | null
  manifestacaoJson?: string | null
}

function dataCurta(iso: string | Date) {
  try {
    return new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Belem' })
  } catch {
    return String(iso || '').slice(0, 10)
  }
}

function dataIso(iso: string | Date) {
  return typeof iso === 'string' ? iso : new Date(iso).toISOString()
}

/** Coluna Propriedade: sinaliza IE ausente em vez de descartar a nota. */
function rotuloPropriedadeRecebida(nota: NfeRecebidaApi): string {
  const xml = nota.payloadXml || ''
  const ieDest = String(nota.ieDestinatario || '').replace(/\D/g, '')
  const semIe = !ieDest
  if (nota.resumo || !xmlNfeCompleto(xml)) {
    return semIe ? 'Resumo da SEFAZ · IE não informada na NFe' : 'Resumo da SEFAZ'
  }
  return semIe ? 'IE não informada na NFe' : 'XML completo'
}

/** Converte registro Prisma/API para a linha da tabela de Notas. */
export function nfeRecebidaParaInvoice(
  nota: NfeRecebidaApi,
): Invoice & { notaEmitida?: NotaFiscalEmitida } {
  const cancelada = Boolean(nota.cancelada)
  const xml = nota.payloadXml || undefined
  let manifesto: NotaFiscalEmitida['manifesto']
  try {
    manifesto = nota.manifestoJson ? (JSON.parse(nota.manifestoJson) as NotaFiscalEmitida['manifesto']) : undefined
  } catch {
    manifesto = undefined
  }
  return {
    id: nota.chaveAcesso,
    dataEmissao: dataCurta(nota.dataEmissao),
    dataIso: dataIso(nota.dataEmissao),
    serie: String(nota.serie),
    numero: String(nota.numeroNota),
    cliente: nota.produtor?.nome || 'Produtor',
    emitente: nota.nomeEmitente || 'Emitente não informado',
    documento: nota.cnpjEmitente,
    ie: nota.ieEmitente,
    documentoProdutor: nota.produtor?.documento || '',
    ieProdutor: nota.ieDestinatario || '',
    produtorId: nota.produtorId || nota.produtor?.id || '',
    propriedadeId: undefined,
    contaId: nota.contaId,
    nomeConta: nota.nomeConta || null,
    chave: nota.chaveAcesso,
    xmlContra: xml,
    propriedade: rotuloPropriedadeRecebida(nota),
    valor: Number(nota.valorTotal) || 0,
    tipo: 'despesa',
    situacao: cancelada ? 'Cancelada' : 'Autorizada',
    transporte: null,
    origem: 'contra',
    conferencia: nota.conferencia === 'conferida' ? 'conferida' : 'pendente',
    statusProcessamento: nota.statusProcessamento as Invoice['statusProcessamento'],
    notaEmitida: {
      id: `contra:${nota.chaveAcesso}`,
      numeroNota: nota.numeroNota,
      serie: nota.serie,
      chaveAcesso: nota.chaveAcesso,
      dataEmissao: dataIso(nota.dataEmissao),
      propriedadeId: '',
      produtorId: nota.produtorId || '',
      tipo: 'entrada',
      tipoDocumento: 'compra',
      naturezaId: '',
      clienteId: '',
      produtos: [],
      subtotal: Number(nota.valorTotal) || 0,
      desconto: 0,
      total: Number(nota.valorTotal) || 0,
      status: cancelada ? 'CANCELADA' : 'AUTORIZADA',
      protocolo: 'DISTDFE',
      xmlAutorizado: xml,
      manifesto,
      ambiente: 'producao',
    },
  }
}
