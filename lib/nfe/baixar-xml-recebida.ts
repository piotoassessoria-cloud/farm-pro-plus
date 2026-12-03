import { prisma } from '@/lib/db'
import type { Ambiente } from '@/lib/ambiente'
import { STATUS_PROC, statusProcessamentoFinal } from '@/lib/compras-nfe-recebida'
import { consultarDistribuicao } from '@/lib/nfe/distribuicao'
import { registrarManifestacao } from '@/lib/nfe/manifestacao'
import { upsertNfeRecebidaDeDocumento } from '@/lib/nfe-recebida'
import type { RetornoSefaz } from '@/lib/nfe/tipos'
import { xmlNfeCompleto } from '@/lib/nfe/xml-nfe-leitura'

export type ResultadoBaixarXmlRecebida = {
  manifesto: RetornoSefaz
  xmlBaixado: boolean
  nfeRecebidaId?: string
}

export { xmlNfeCompleto }

async function marcarStatusSeguro(
  id: string,
  status: string,
  extra?: { resumo?: boolean },
) {
  const row = await prisma.nfeRecebida.findUnique({
    where: { id },
    select: { statusProcessamento: true, payloadXml: true },
  })
  if (!row || statusProcessamentoFinal(row.statusProcessamento)) return
  // Nunca rebaixa nota que já tem XML completo para "aguardando".
  if (
    status === STATUS_PROC.AGUARDANDO_XML &&
    xmlNfeCompleto(row.payloadXml) &&
    extra?.resumo !== false
  ) {
    return
  }
  await prisma.nfeRecebida.update({
    where: { id },
    data: {
      statusProcessamento: status,
      ...(extra?.resumo != null ? { resumo: extra.resumo } : {}),
    },
  })
}

/** Corrige NF-e que já têm procNFe mas ficaram com resumo/AGUARDANDO_XML. */
export async function sanearNfeRecebidasComXml(contaId: string): Promise<number> {
  const suspeitas = await prisma.nfeRecebida.findMany({
    where: {
      contaId,
      cancelada: false,
      OR: [{ resumo: true }, { statusProcessamento: STATUS_PROC.AGUARDANDO_XML }],
      NOT: {
        statusProcessamento: {
          in: [
            STATUS_PROC.PROCESSADA_FAZENDA,
            STATUS_PROC.PROCESSADA_TRANSPORTE,
            STATUS_PROC.IGNORADA_PESSOAL,
          ],
        },
      },
    },
    select: { id: true, payloadXml: true, statusProcessamento: true },
    take: 200,
  })
  let corrigidas = 0
  for (const nota of suspeitas) {
    if (!xmlNfeCompleto(nota.payloadXml)) continue
    await prisma.nfeRecebida.update({
      where: { id: nota.id },
      data: {
        resumo: false,
        statusProcessamento: STATUS_PROC.XML_COMPLETO,
      },
    })
    corrigidas += 1
  }
  return corrigidas
}

/**
 * Só registra Ciência da Operação (210210) — libera o download do procNFe
 * nas próximas DistDFe, sem gastar cota de consChNFe no meio do catch-up de NSU.
 */
export async function registrarCienciaOperacao(opcoes: {
  certificadoPfx: string
  certificadoSenha: string
  documento: string
  chave: string
  ambiente?: Ambiente
  contaId: string
  nfeRecebidaId?: string | null
}): Promise<RetornoSefaz> {
  const chave = String(opcoes.chave || '').replace(/\D/g, '')
  const ambiente = opcoes.ambiente === 'homologacao' ? 'homologacao' : 'producao'
  if (opcoes.nfeRecebidaId) {
    const atual = await prisma.nfeRecebida.findUnique({
      where: { id: opcoes.nfeRecebidaId },
      select: { payloadXml: true },
    })
    if (!xmlNfeCompleto(atual?.payloadXml)) {
      await marcarStatusSeguro(opcoes.nfeRecebidaId, STATUS_PROC.AGUARDANDO_XML, { resumo: true })
    }
  }
  const manifesto = await registrarManifestacao({
    certificadoPfx: opcoes.certificadoPfx,
    certificadoSenha: opcoes.certificadoSenha,
    documento: opcoes.documento,
    chave,
    tipo: 'ciencia',
    ambiente,
  })
  const cStat = manifesto.cStat || ''
  const motivo = manifesto.xMotivo || ''
  const ok =
    manifesto.autorizado ||
    cStat === '135' ||
    cStat === '136' ||
    cStat === '573' ||
    cStat === '650' ||
    /duplicidade|j[aá].*registr|evento.*vinculado|ci[eê]ncia/i.test(motivo)
  return {
    ...manifesto,
    autorizado: ok,
  }
}

/**
 * Registra Ciência da Operação (se ainda não houver) e tenta baixar o XML
 * completo via DistDFe `consChNFe` — caminho oficial da SEFAZ para o destinatário.
 */
export async function cienciaEBaixarXmlRecebida(opcoes: {
  certificadoPfx: string
  certificadoSenha: string
  documento: string
  chave: string
  uf?: string | null
  ambiente?: Ambiente
  produtorId?: string | null
  contaId: string
  /** Se false, só consulta DistDFe (útil quando a ciência já foi registrada). */
  registrarCiencia?: boolean
  nfeRecebidaId?: string | null
}): Promise<ResultadoBaixarXmlRecebida> {
  const chave = String(opcoes.chave || '').replace(/\D/g, '')
  const ambiente = opcoes.ambiente === 'homologacao' ? 'homologacao' : 'producao'
  const uf = (opcoes.uf || 'PA').trim().toUpperCase() || 'PA'
  const contaId = opcoes.contaId

  const existente = await prisma.nfeRecebida.findFirst({
    where: {
      contaId,
      OR: [
        ...(opcoes.nfeRecebidaId ? [{ id: opcoes.nfeRecebidaId }] : []),
        { chaveAcesso: chave },
      ],
    },
    select: { id: true, payloadXml: true, statusProcessamento: true },
  })

  // Já tem procNFe (ex.: import manual / DistDFe anterior) — só saneia status.
  if (existente && xmlNfeCompleto(existente.payloadXml)) {
    if (
      !statusProcessamentoFinal(existente.statusProcessamento) &&
      existente.statusProcessamento !== STATUS_PROC.XML_COMPLETO
    ) {
      await marcarStatusSeguro(existente.id, STATUS_PROC.XML_COMPLETO, { resumo: false })
    } else if (existente.statusProcessamento === STATUS_PROC.XML_COMPLETO) {
      await prisma.nfeRecebida.update({
        where: { id: existente.id },
        data: { resumo: false },
      })
    }
    return {
      manifesto: {
        autorizado: true,
        cStat: '100',
        xMotivo: 'XML completo já estava na conta.',
      },
      xmlBaixado: true,
      nfeRecebidaId: existente.id,
    }
  }

  if (existente) {
    await marcarStatusSeguro(existente.id, STATUS_PROC.AGUARDANDO_XML, { resumo: true })
  }

  let manifesto: RetornoSefaz = {
    autorizado: true,
    cStat: '',
    xMotivo: 'Ciência já dispensada — consultando distribuição.',
  }

  if (opcoes.registrarCiencia !== false) {
    manifesto = await registrarManifestacao({
      certificadoPfx: opcoes.certificadoPfx,
      certificadoSenha: opcoes.certificadoSenha,
      documento: opcoes.documento,
      chave,
      tipo: 'ciencia',
      ambiente,
    })
    const cStat = manifesto.cStat || ''
    const motivo = manifesto.xMotivo || ''
    const ok =
      manifesto.autorizado ||
      cStat === '135' ||
      cStat === '136' ||
      cStat === '573' ||
      cStat === '650' ||
      /duplicidade|j[aá].*registr|evento.*vinculado|ci[eê]ncia/i.test(motivo)
    if (!ok) {
      return { manifesto, xmlBaixado: false }
    }
  }

  const tentativas = opcoes.registrarCiencia === false ? 1 : 2
  let xmlBaixado = false
  let nfeRecebidaId: string | undefined

  for (let i = 0; i < tentativas; i += 1) {
    if (i > 0) await new Promise((r) => setTimeout(r, 1500))

    const dist = await consultarDistribuicao({
      certificadoPfx: opcoes.certificadoPfx,
      certificadoSenha: opcoes.certificadoSenha,
      documento: opcoes.documento,
      uf,
      chave,
      ambiente,
    })

    let produtorId = opcoes.produtorId || null
    if (!produtorId) {
      const doc = String(opcoes.documento || '').replace(/\D/g, '')
      const produtor = await prisma.produtor.findFirst({
        where: {
          contaId,
          documento: { contains: doc.slice(-11) },
        },
        select: { id: true },
      })
      produtorId = produtor?.id || null
    }

    for (const documento of dist.documentos) {
      if (documento.tipo !== 'nota') continue
      const chaveDoc = String(documento.chave || '').replace(/\D/g, '')
      if (chaveDoc && chaveDoc !== chave) continue
      const row = await upsertNfeRecebidaDeDocumento({
        produtorId,
        contaId,
        documento,
      })
      if (row && xmlNfeCompleto(row.payloadXml)) {
        xmlBaixado = true
        nfeRecebidaId = row.id
        await marcarStatusSeguro(row.id, STATUS_PROC.XML_COMPLETO, { resumo: false })
        break
      }
    }

    if (xmlBaixado) break
  }

  return { manifesto, xmlBaixado, nfeRecebidaId }
}

/**
 * Para cada NF-e da conta ainda sem XML (resumo / AGUARDANDO_XML), registra Ciência
 * e tenta `consChNFe`. Limitado para respeitar o throttle da SEFAZ.
 */
export async function completarXmlNotasResumoDaConta(opcoes: {
  contaId: string
  produtorId?: string
  certificadoPfx: string
  certificadoSenha: string
  documento: string
  uf?: string | null
  ambiente?: Ambiente
  limite?: number
}): Promise<{ tentadas: number; baixadas: number; saneadas: number }> {
  const limite = Math.max(1, Math.min(opcoes.limite ?? 12, 20))
  const saneadas = await sanearNfeRecebidasComXml(opcoes.contaId)

  const pendentes = await prisma.nfeRecebida.findMany({
    where: {
      contaId: opcoes.contaId,
      cancelada: false,
      OR: [
        { resumo: true },
        { payloadXml: '' },
        { statusProcessamento: STATUS_PROC.AGUARDANDO_XML },
      ],
      NOT: {
        statusProcessamento: {
          in: [
            STATUS_PROC.PROCESSADA_FAZENDA,
            STATUS_PROC.PROCESSADA_TRANSPORTE,
            STATUS_PROC.IGNORADA_PESSOAL,
          ],
        },
      },
      ...(opcoes.produtorId ? { produtorId: opcoes.produtorId } : {}),
    },
    orderBy: { dataEmissao: 'desc' },
    take: limite * 2,
    select: { id: true, chaveAcesso: true, payloadXml: true },
  })

  // Só DistDFe/consChNFe para quem ainda não tem procNFe de verdade.
  const semXml = pendentes.filter((n) => !xmlNfeCompleto(n.payloadXml)).slice(0, limite)
  let baixadas = 0
  for (const nota of semXml) {
    const r = await cienciaEBaixarXmlRecebida({
      certificadoPfx: opcoes.certificadoPfx,
      certificadoSenha: opcoes.certificadoSenha,
      documento: opcoes.documento,
      chave: nota.chaveAcesso,
      uf: opcoes.uf,
      ambiente: opcoes.ambiente,
      produtorId: opcoes.produtorId,
      contaId: opcoes.contaId,
      nfeRecebidaId: nota.id,
      registrarCiencia: true,
    })
    if (r.xmlBaixado) baixadas += 1
  }
  return { tentadas: semXml.length, baixadas, saneadas }
}
