import { prisma } from '@/lib/db'
import { CONTA_PADRAO } from '@/lib/conta'
import { dataCalendarioOuAgora } from '@/lib/plantio'
import type { DocumentoContra } from '@/lib/nfe/distribuicao'
import {
  STATUS_PROC,
  statusProcessamentoFinal,
  vincularProdutorEmNfeRecebidasSemVinculo,
} from '@/lib/compras-nfe-recebida'
import { xmlNfeCompleto } from '@/lib/nfe/xml-nfe-leitura'

export type StatusNfeRecebida =
  | 'PENDENTE'
  | 'AGUARDANDO_XML'
  | 'XML_COMPLETO'
  | 'EM_REVISAO'
  | 'PROCESSADA_FAZENDA'
  | 'PROCESSADA_TRANSPORTE'
  | 'IGNORADA_PESSOAL'

function chaveNorm(chave: string) {
  return String(chave || '').replace(/\D/g, '')
}

function statusAposCaptura(opcoes: {
  existenteStatus?: string | null
  temXmlCompleto: boolean
}): string {
  if (statusProcessamentoFinal(opcoes.existenteStatus)) {
    return opcoes.existenteStatus!
  }
  if (opcoes.temXmlCompleto) return STATUS_PROC.XML_COMPLETO
  return STATUS_PROC.AGUARDANDO_XML
}

export async function upsertNfeRecebidaDeDocumento(dado: {
  produtorId?: string | null
  contaId: string
  documento: DocumentoContra
}) {
  const contaId = dado.contaId || CONTA_PADRAO
  const doc = dado.documento
  if (doc.tipo === 'cancelamento') {
    const chave = chaveNorm(doc.chave)
    if (chave.length !== 44) return null
    const existente = await prisma.nfeRecebida.findUnique({
      where: { contaId_chaveAcesso: { contaId, chaveAcesso: chave } },
    })
    if (!existente) return null
    return prisma.nfeRecebida.update({
      where: { id: existente.id },
      data: { cancelada: true, cSitNFe: doc.cSitNFe || '2' },
    })
  }

  const chave = chaveNorm(doc.chave)
  if (chave.length !== 44) return null

  const existente = await prisma.nfeRecebida.findUnique({
    where: { contaId_chaveAcesso: { contaId, chaveAcesso: chave } },
  })
  const cancelada =
    Boolean(existente?.cancelada) || doc.cSitNFe === '2' || doc.cSitNFe === '3'
  // Só aceita procNFe/NFe como XML novo — resumo DistDFe não sobrescreve procNFe local.
  const xmlNovoCompleto = xmlNfeCompleto(doc.xml)
  const temXmlNovo = xmlNovoCompleto
  const payloadXml = temXmlNovo
    ? String(doc.xml)
    : xmlNfeCompleto(existente?.payloadXml)
      ? String(existente!.payloadXml)
      : ''
  const temXmlCompleto = xmlNfeCompleto(payloadXml)
  const resumo = temXmlCompleto
    ? false
    : existente
      ? existente.resumo || !xmlNfeCompleto(existente.payloadXml)
      : Boolean(doc.resumo)

  const statusProcessamento = statusAposCaptura({
    existenteStatus: existente?.statusProcessamento,
    temXmlCompleto,
  })

  return prisma.nfeRecebida.upsert({
    where: { contaId_chaveAcesso: { contaId, chaveAcesso: chave } },
    create: {
      chaveAcesso: chave,
      contaId,
      numeroNota: Number(doc.numero) || 0,
      serie: Number(doc.serie) || 0,
      cnpjEmitente: String(doc.documentoEmitente || '').replace(/\D/g, ''),
      nomeEmitente: doc.emitente || '',
      ieEmitente: doc.ieEmitente || '',
      ieDestinatario: doc.ieDestinatario || '',
      dataEmissao: dataCalendarioOuAgora(doc.dhEmi || new Date()),
      valorTotal: Number(doc.valor) || 0,
      statusProcessamento,
      payloadXml,
      nsu: doc.nsu || '',
      protocolo: doc.protocolo || '',
      cSitNFe: doc.cSitNFe || '1',
      resumo: !temXmlCompleto,
      cancelada,
      produtorId: dado.produtorId || null,
    },
    update: {
      numeroNota: Number(doc.numero) || existente?.numeroNota || 0,
      serie: Number(doc.serie) || existente?.serie || 0,
      cnpjEmitente:
        String(doc.documentoEmitente || '').replace(/\D/g, '') || existente?.cnpjEmitente || '',
      nomeEmitente: doc.emitente || existente?.nomeEmitente || '',
      ieEmitente: doc.ieEmitente || existente?.ieEmitente || '',
      ieDestinatario: doc.ieDestinatario || existente?.ieDestinatario || '',
      dataEmissao: doc.dhEmi ? dataCalendarioOuAgora(doc.dhEmi) : undefined,
      valorTotal: Number(doc.valor) > 0 ? Number(doc.valor) : undefined,
      payloadXml: temXmlNovo ? payloadXml : undefined,
      nsu: doc.nsu || undefined,
      protocolo: doc.protocolo || undefined,
      cSitNFe: doc.cSitNFe || undefined,
      resumo: temXmlCompleto ? false : resumo,
      cancelada,
      statusProcessamento,
      produtorId: dado.produtorId || existente?.produtorId || undefined,
    },
  })
}

export async function mesclarDocumentosNfeRecebida(
  produtorId: string,
  contaId: string,
  documentos: DocumentoContra[],
): Promise<{
  novas: number
  /** Novas notas ainda em resumo (resNFe) — candidatas à Ciência 210210. */
  novosResumos: Array<{ id: string; chave: string }>
}> {
  let novas = 0
  const novosResumos: Array<{ id: string; chave: string }> = []
  for (const documento of documentos) {
    const chave = chaveNorm(documento.chave)
    const antes =
      chave.length === 44
        ? await prisma.nfeRecebida.findUnique({
            where: { contaId_chaveAcesso: { contaId, chaveAcesso: chave } },
            select: { id: true, payloadXml: true, resumo: true },
          })
        : null
    const row = await upsertNfeRecebidaDeDocumento({ produtorId, contaId, documento })
    if (row && !antes && documento.tipo === 'nota') {
      novas += 1
      if (row.resumo || !xmlNfeCompleto(row.payloadXml)) {
        novosResumos.push({ id: row.id, chave: row.chaveAcesso })
      }
    } else if (
      row &&
      documento.tipo === 'nota' &&
      documento.resumo &&
      (row.resumo || !xmlNfeCompleto(row.payloadXml))
    ) {
      // Resumo reapareceu / ainda sem XML — garante Ciência nas próximas rodadas
      if (!xmlNfeCompleto(antes?.payloadXml)) {
        novosResumos.push({ id: row.id, chave: row.chaveAcesso })
      }
    }
  }
  return { novas, novosResumos }
}

export async function listarNfeRecebidas(filtro?: {
  contaId: string
  statusProcessamento?: string | null
  busca?: string | null
  incluirIgnoradas?: boolean
  chave?: string | null
  id?: string | null
  /** ADMIN: lista NF-e de todas as contas (fila consolidada). */
  todasContas?: boolean
}) {
  const contaId = filtro?.contaId
  if (!contaId && !filtro?.todasContas) {
    throw new Error('contaId é obrigatório para listar NF-e recebidas.')
  }

  if (!filtro?.todasContas && contaId) {
    await vincularProdutorEmNfeRecebidasSemVinculo(contaId)
    try {
      const { sanearNfeRecebidasComXml } = await import('@/lib/nfe/baixar-xml-recebida')
      await sanearNfeRecebidasComXml(contaId)
    } catch {
      /* listagem não depende do saneamento */
    }
  }

  const where: Record<string, unknown> = {}
  if (!filtro?.todasContas) where.contaId = contaId
  if (filtro?.id) where.id = filtro.id
  if (filtro?.chave) where.chaveAcesso = chaveNorm(filtro.chave)
  if (filtro?.statusProcessamento) {
    where.statusProcessamento = filtro.statusProcessamento
  } else if (!filtro?.incluirIgnoradas) {
    where.NOT = { statusProcessamento: STATUS_PROC.IGNORADA_PESSOAL }
  }
  const busca = String(filtro?.busca || '').trim()
  if (busca) {
    const digitos = busca.replace(/\D/g, '')
    const or: Array<Record<string, unknown>> = [
      { nomeEmitente: { contains: busca } },
      { cnpjEmitente: { contains: digitos || busca } },
    ]
    if (digitos.length >= 8) or.push({ chaveAcesso: { contains: digitos } })
    if (Number(digitos) > 0) or.push({ numeroNota: Number(digitos) })
    where.OR = or
  }
  const rows = await prisma.nfeRecebida.findMany({
    where,
    orderBy: { dataEmissao: 'desc' },
    include: { produtor: { select: { id: true, nome: true, documento: true } } },
  })

  const contaIds = [...new Set(rows.map((r) => r.contaId).filter(Boolean))]
  const contas =
    contaIds.length > 0
      ? await prisma.conta.findMany({
          where: { id: { in: contaIds } },
          select: { id: true, nome: true },
        })
      : []
  const nomePorConta = new Map(contas.map((c) => [c.id, c.nome]))

  return rows.map((row) => ({
    ...row,
    nomeConta:
      nomePorConta.get(row.contaId) ||
      (row.contaId === 'default' ? 'Conta principal' : row.contaId),
  }))
}

export async function obterNfeRecebidaPorIdOuChave(idOuChave: string, contaId: string) {
  const chave = chaveNorm(idOuChave)
  return prisma.nfeRecebida.findFirst({
    where: {
      contaId,
      OR: [
        { id: idOuChave },
        ...(chave.length === 44 ? [{ chaveAcesso: chave }] : []),
      ],
    },
    include: { produtor: { select: { id: true, nome: true, documento: true } } },
  })
}

export async function atualizarStatusNfeRecebida(
  idOuChave: string,
  statusProcessamento: string,
  contaId: string,
  extra?: {
    conferencia?: string
    manifestoJson?: string | null
    manifestacaoJson?: string | null
  },
) {
  const nota = await obterNfeRecebidaPorIdOuChave(idOuChave, contaId)
  if (!nota) throw new Error('NF-e recebida não encontrada.')
  if (
    statusProcessamentoFinal(nota.statusProcessamento) &&
    nota.statusProcessamento !== statusProcessamento
  ) {
    throw new Error('Esta NF-e já foi decidida e o status não pode ser alterado.')
  }

  return prisma.nfeRecebida.update({
    where: { id: nota.id },
    data: {
      statusProcessamento,
      conferencia:
        extra?.conferencia ||
        (statusProcessamento === STATUS_PROC.PROCESSADA_FAZENDA ||
        statusProcessamento === STATUS_PROC.PROCESSADA_TRANSPORTE ||
        statusProcessamento === STATUS_PROC.IGNORADA_PESSOAL ||
        statusProcessamento === STATUS_PROC.EM_REVISAO
          ? 'conferida'
          : nota.conferencia),
      ...(extra && 'manifestoJson' in extra ? { manifestoJson: extra.manifestoJson } : {}),
      ...(extra && 'manifestacaoJson' in extra
        ? { manifestacaoJson: extra.manifestacaoJson }
        : {}),
    },
  })
}
