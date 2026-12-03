import { prisma } from '@/lib/db'
import { classificarCteTomado } from '@/lib/cte/importar'
import { dataCalendarioOuAgora } from '@/lib/plantio'

export type RegistroCteSemXml = {
  chaveAcesso: string
  emitenteNome: string
  emitenteCnpjCpf?: string
  dataEmissao: string
  valorPrestacao: number
  ufInicio?: string
  ufFim?: string
  numero?: number
  serie?: number
  pesoKg?: number
  centroCustoFazendaId?: string | null
  safraId?: string | null
  observacao?: string
}

/**
 * Persiste CT-e de terceiros sem XML (SEFAZ bloqueou / DACTE / digitação).
 * Sempre vai para "Notas emitidas contra o produtor" (RECEBIDA_CONTRA).
 */
export async function registrarCteSemXml(
  dado: RegistroCteSemXml,
  contaId: string,
): Promise<{ id: string; novo: boolean }> {
  const chaveAcesso = dado.chaveAcesso.replace(/\D/g, '')
  if (chaveAcesso.length !== 44 || chaveAcesso.slice(20, 22) !== '57') {
    throw new Error('Informe uma chave de CT-e (modelo 57) com 44 dígitos.')
  }
  if (!dado.emitenteNome?.trim()) throw new Error('Informe a transportadora emitente.')
  if (!(Number(dado.valorPrestacao) > 0)) throw new Error('Informe o valor do frete.')

  const dataEmissao = dataCalendarioOuAgora(dado.dataEmissao.slice(0, 10))
  const numero = Number(dado.numero) || Number(chaveAcesso.slice(25, 34)) || 0
  const serie = Number(dado.serie) || Number(chaveAcesso.slice(22, 25)) || 0
  const emitenteCnpjCpf =
    (dado.emitenteCnpjCpf || '').replace(/\D/g, '') || chaveAcesso.slice(6, 20)
  const observacao =
    dado.observacao?.trim() ||
    'XML original indisponível na SEFAZ (produtor não consta como rem/dest/tomador/autXML). Registro SEM_XML_TERCEIRO.'

  const existente = await prisma.cteDocumento.findUnique({
    where: { contaId_chaveAcesso: { contaId, chaveAcesso } },
  })

  const payload = {
    modelo: '57',
    chaveAcesso,
    numero,
    serie,
    dataEmissao,
    naturezaOperacao: 'Frete tomado (terceiros)',
    cfop: '',
    valorPrestacao: Number(dado.valorPrestacao),
    valorReceber: Number(dado.valorPrestacao),
    ufInicio: (dado.ufInicio || '').toUpperCase().slice(0, 2),
    ufFim: (dado.ufFim || '').toUpperCase().slice(0, 2),
    municipioInicio: '',
    municipioFim: '',
    emitenteCnpjCpf,
    emitenteNome: dado.emitenteNome.trim().slice(0, 120),
    tomadorCnpjCpf: '',
    tomadorNome: '',
    placaVeiculo: '',
    motoristaCpf: '',
    motoristaNome: '',
    chavesNfeVinculadas: '[]',
    xmlOriginal: '',
    statusXml: 'SEM_XML_TERCEIRO',
    protocolo: '',
    dhAutorizacao: '',
    origem: 'RECEBIDA_CONTRA',
    status: 'AUTORIZADA',
    statusProcessamento: 'PENDENTE',
    observacao: observacao.slice(0, 500),
    contaId,
  }

  const row = existente
    ? await prisma.cteDocumento.update({
        where: { id: existente.id },
        data: {
          ...payload,
          // Não sobrescreve XML se já houver
          xmlOriginal: existente.xmlOriginal?.trim() ? existente.xmlOriginal : '',
          statusXml: existente.xmlOriginal?.trim() ? existente.statusXml : 'SEM_XML_TERCEIRO',
        },
      })
    : await prisma.cteDocumento.create({ data: payload })

  if (dado.centroCustoFazendaId) {
    await classificarCteTomado({
      id: row.id,
      contaId,
      centroCustoFazendaId: dado.centroCustoFazendaId,
      safraId: dado.safraId,
    })
  }

  return { id: row.id, novo: !existente }
}
