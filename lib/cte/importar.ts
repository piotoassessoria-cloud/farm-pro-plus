import { prisma } from '@/lib/db'
import { ehXmlCte, ehXmlNfe, lerDadosXmlCte, type DadosCteXml } from '@/lib/cte/xml-leitura'
import { ORIGEM, upsertPorOrigem } from '@/lib/lancamentos-sync'
import { upsertReceitaFrete } from '@/lib/persistencia-transportes'
import { dataCalendarioOuAgora } from '@/lib/plantio'

export type CteImportado = {
  id: string
  chaveAcesso: string
  origem: 'EMITIDA' | 'RECEBIDA_CONTRA'
  numero: number
  serie: number
  valorPrestacao: number
  novo: boolean
}

export type ResultadoImportXmlFiscal = {
  ok: boolean
  tipo: 'cte' | 'nfe' | 'desconhecido'
  mensagem: string
  cte?: CteImportado
}

export async function documentosDaConta(contaId: string) {
  const produtores = await prisma.produtor.findMany({
    where: { contaId },
    select: { documento: true },
  })
  return new Set(produtores.map((p) => p.documento.replace(/\D/g, '')).filter(Boolean))
}

export function classificarOrigemCte(
  dados: DadosCteXml,
  docsConta: Set<string>,
): 'EMITIDA' | 'RECEBIDA_CONTRA' {
  if (dados.emitenteCnpjCpf && docsConta.has(dados.emitenteCnpjCpf)) return 'EMITIDA'
  if (dados.tomadorCnpjCpf && docsConta.has(dados.tomadorCnpjCpf)) return 'RECEBIDA_CONTRA'
  // Destinatário/remetente também contam como "contra" se a conta estiver envolvida
  return 'RECEBIDA_CONTRA'
}

export async function importarCteXml(
  xml: string,
  contaId: string,
  opts?: { forcarOrigem?: 'EMITIDA' | 'RECEBIDA_CONTRA' },
): Promise<{ ok: true; item: CteImportado } | { ok: false; erro: string }> {
  let dados: DadosCteXml
  try {
    dados = lerDadosXmlCte(xml)
  } catch (error) {
    return { ok: false, erro: error instanceof Error ? error.message : 'XML de CT-e inválido.' }
  }

  const docs = await documentosDaConta(contaId)
  const origem = opts?.forcarOrigem || classificarOrigemCte(dados, docs)
  const dataEmissao = dataCalendarioOuAgora(dados.dataEmissao.slice(0, 10))

  const existente = await prisma.cteDocumento.findUnique({
    where: { contaId_chaveAcesso: { contaId, chaveAcesso: dados.chaveAcesso } },
  })
  if (existente) {
    // Completa XML se antes era SEM_XML_TERCEIRO
    if (!existente.xmlOriginal?.trim() && dados.xmlOriginal) {
      await prisma.cteDocumento.update({
        where: { id: existente.id },
        data: {
          xmlOriginal: dados.xmlOriginal,
          statusXml: 'COM_XML',
          protocolo: dados.protocolo || existente.protocolo,
          dhAutorizacao: dados.dhAutorizacao || existente.dhAutorizacao,
          emitenteNome: dados.emitenteNome || existente.emitenteNome,
          emitenteCnpjCpf: dados.emitenteCnpjCpf || existente.emitenteCnpjCpf,
          tomadorNome: dados.tomadorNome || existente.tomadorNome,
          tomadorCnpjCpf: dados.tomadorCnpjCpf || existente.tomadorCnpjCpf,
          valorPrestacao: dados.valorPrestacao || existente.valorPrestacao,
          valorReceber: dados.valorReceber || existente.valorReceber,
          ufInicio: dados.ufInicio || existente.ufInicio,
          ufFim: dados.ufFim || existente.ufFim,
          placaVeiculo: dados.placaVeiculo || existente.placaVeiculo,
          chavesNfeVinculadas: JSON.stringify(dados.chavesNfeVinculadas),
        },
      })
    }
    return {
      ok: true,
      item: {
        id: existente.id,
        chaveAcesso: existente.chaveAcesso,
        origem: existente.origem === 'EMITIDA' ? 'EMITIDA' : 'RECEBIDA_CONTRA',
        numero: existente.numero,
        serie: existente.serie,
        valorPrestacao: existente.valorPrestacao,
        novo: false,
      },
    }
  }

  const criado = await prisma.cteDocumento.create({
    data: {
      modelo: '57',
      chaveAcesso: dados.chaveAcesso,
      numero: dados.numero,
      serie: dados.serie,
      dataEmissao,
      naturezaOperacao: dados.naturezaOperacao,
      cfop: dados.cfop,
      valorPrestacao: dados.valorPrestacao,
      valorReceber: dados.valorReceber || dados.valorPrestacao,
      ufInicio: dados.ufInicio,
      ufFim: dados.ufFim,
      municipioInicio: dados.municipioInicio,
      municipioFim: dados.municipioFim,
      emitenteCnpjCpf: dados.emitenteCnpjCpf,
      emitenteNome: dados.emitenteNome,
      tomadorCnpjCpf: dados.tomadorCnpjCpf,
      tomadorNome: dados.tomadorNome,
      placaVeiculo: dados.placaVeiculo,
      motoristaCpf: dados.motoristaCpf,
      motoristaNome: dados.motoristaNome,
      chavesNfeVinculadas: JSON.stringify(dados.chavesNfeVinculadas),
      xmlOriginal: dados.xmlOriginal,
      statusXml: 'COM_XML',
      protocolo: dados.protocolo,
      dhAutorizacao: dados.dhAutorizacao,
      origem,
      status: 'AUTORIZADA',
      statusProcessamento: origem === 'EMITIDA' ? 'PROCESSADA_TRANSPORTE' : 'PENDENTE',
      contaId,
    },
  })

  let viagemFreteId: string | null = null
  if (origem === 'EMITIDA') {
    try {
      const frete = await sincronizarFreteDeCteEmitido(criado.id, contaId)
      viagemFreteId = frete?.id || null
    } catch {
      /* frete opcional — CT-e já persistido */
    }
  }

  if (viagemFreteId) {
    await prisma.cteDocumento.update({
      where: { id: criado.id },
      data: { viagemFreteId },
    })
  }

  return {
    ok: true,
    item: {
      id: criado.id,
      chaveAcesso: criado.chaveAcesso,
      origem,
      numero: criado.numero,
      serie: criado.serie,
      valorPrestacao: criado.valorPrestacao,
      novo: true,
    },
  }
}

export async function sincronizarFreteDeCteEmitido(cteId: string, contaId: string) {
  const cte = await prisma.cteDocumento.findFirst({ where: { id: cteId, contaId } })
  if (!cte || cte.origem !== 'EMITIDA') return null
  if (cte.viagemFreteId) {
    return prisma.viagemFrete.findFirst({ where: { id: cte.viagemFreteId, contaId } })
  }

  const placa = (cte.placaVeiculo || 'SEM-PLACA').toUpperCase()
  const codigoViagem = `CTE-${cte.numero || cte.chaveAcesso.slice(-8)}`
  const frete = await upsertReceitaFrete({
    contaId,
    codigoViagem,
    data: cte.dataEmissao,
    veiculoPlaca: placa,
    motoristaNome: cte.motoristaNome || 'Motorista CT-e',
    motoristaId: null,
    origem: cte.municipioInicio || cte.ufInicio || 'Origem',
    destino: cte.municipioFim || cte.ufFim || 'Destino',
    produto: cte.naturezaOperacao || 'Frete CT-e',
    nf: cte.chavesNfeVinculadas,
    freteTotal: cte.valorPrestacao,
    qtdKg: 0,
    valorSaca: 0,
    valorTonelada: 0,
    status: 'CONCLUIDA',
    fechado: true,
    tipoOperacao: 'COMERCIAL',
    cteArquivo: `cte:${cte.chaveAcesso}`,
  })

  await prisma.cteDocumento.update({
    where: { id: cte.id },
    data: { viagemFreteId: frete.id, statusProcessamento: 'PROCESSADA_TRANSPORTE' },
  })
  return frete
}

export async function classificarCteTomado(dado: {
  id: string
  contaId: string
  centroCustoFazendaId: string
  safraId?: string | null
}) {
  const cte = await prisma.cteDocumento.findFirst({
    where: { id: dado.id, contaId: dado.contaId, origem: 'RECEBIDA_CONTRA' },
  })
  if (!cte) throw new Error('CT-e não encontrado nesta conta.')

  const despesa = await upsertPorOrigem({
    contaId: dado.contaId,
    origemTipo: ORIGEM.CTE_IMPORTADO,
    origemId: cte.id,
    descricao: `Frete CT-e ${cte.serie}/${cte.numero} — ${cte.emitenteNome}`,
    tipo: 'PAGAR',
    categoria: 'TRANSPORTE',
    valor: cte.valorPrestacao,
    dataVencimento: cte.dataEmissao,
    dataPagamento: cte.dataEmissao,
    status: 'PAGO',
    centroCustoId: dado.centroCustoFazendaId,
  })

  return prisma.cteDocumento.update({
    where: { id: cte.id },
    data: {
      centroCustoFazendaId: dado.centroCustoFazendaId,
      safraId: dado.safraId || null,
      despesaId: despesa.id,
      statusProcessamento: 'PROCESSADA_FAZENDA',
    },
  })
}

export async function listarCtes(contaId: string, origem?: string) {
  return prisma.cteDocumento.findMany({
    where: {
      contaId,
      ...(origem ? { origem } : {}),
    },
    orderBy: { dataEmissao: 'desc' },
  })
}

export function detectarTipoXml(xml: string): 'cte' | 'nfe' | 'desconhecido' {
  if (ehXmlCte(xml)) return 'cte'
  if (ehXmlNfe(xml)) return 'nfe'
  return 'desconhecido'
}
