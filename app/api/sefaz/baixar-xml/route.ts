import { exigirSessao } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { traduzirErroCertificado } from '@/lib/nfe/certificado'
import { cienciaEBaixarXmlRecebida } from '@/lib/nfe/baixar-xml-recebida'

/**
 * Baixa o XML completo de uma NF-e recebida que está só como resumo:
 * registra Ciência (se preciso) e consulta DistDFe pela chave, usando o
 * certificado A1 do produtor no SQLite (sem depender do localStorage).
 */
export async function POST(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  let corpo: { chave?: string; produtorId?: string }
  try {
    corpo = (await request.json()) as { chave?: string; produtorId?: string }
  } catch {
    return Response.json({ ok: false, erro: 'JSON inválido.' }, { status: 400 })
  }

  const chave = String(corpo.chave || '').replace(/\D/g, '')
  if (chave.length !== 44) {
    return Response.json({ ok: false, erro: 'Informe a chave de acesso com 44 dígitos.' }, { status: 400 })
  }

  const nota = await prisma.nfeRecebida.findFirst({
    where: { contaId: gate.contaId, chaveAcesso: chave },
  })
  if (!nota) {
    return Response.json({ ok: false, erro: 'NF-e não encontrada em Compras.' }, { status: 404 })
  }
  if (nota.payloadXml?.trim()) {
    if (nota.statusProcessamento === 'AGUARDANDO_XML' || nota.resumo) {
      await prisma.nfeRecebida.update({
        where: { id: nota.id },
        data: { statusProcessamento: 'XML_COMPLETO', resumo: false },
      })
    }
    return Response.json({
      ok: true,
      xmlBaixado: true,
      nfeRecebidaId: nota.id,
      mensagem: 'Esta NF-e já possui XML completo — pronta para triagem.',
    })
  }

  let produtor =
    (corpo.produtorId || nota.produtorId
      ? await prisma.produtor.findFirst({
          where: {
            id: corpo.produtorId || nota.produtorId || undefined,
            contaId: gate.contaId,
            ativo: true,
          },
        })
      : null) || null

  if (!produtor?.certificadoPfx || !produtor.certificadoSenha) {
    const candidatos = await prisma.produtor.findMany({
      where: {
        ativo: true,
        contaId: gate.contaId,
        certificadoPfx: { not: null },
        certificadoSenha: { not: null },
      },
    })
    produtor =
      candidatos.find((p) => Boolean(p.certificadoPfx?.trim()) && Boolean(p.certificadoSenha?.trim())) ||
      null
  }

  if (!produtor?.certificadoPfx || !produtor.certificadoSenha) {
    return Response.json(
      {
        ok: false,
        erro: 'Cadastre o certificado A1 do produtor destinatário para baixar o XML.',
      },
      { status: 400 },
    )
  }

  const validadeFmt =
    produtor.vencimento ||
    (produtor.certificadoValidade
      ? produtor.certificadoValidade.toLocaleDateString('pt-BR', { timeZone: 'America/Belem' })
      : null)

  try {
    const resultado = await cienciaEBaixarXmlRecebida({
      certificadoPfx: produtor.certificadoPfx,
      certificadoSenha: produtor.certificadoSenha,
      documento: produtor.documento,
      chave,
      uf: produtor.uf || 'PA',
      ambiente: 'producao',
      produtorId: produtor.id,
      contaId: gate.contaId,
      nfeRecebidaId: nota.id,
      registrarCiencia: true,
    })

    if (!resultado.xmlBaixado) {
      const motivoBruto = resultado.manifesto.xMotivo || 'XML ainda não disponível na distribuição nacional.'
      const motivo = /Senha|expir|TLS|SSL|certificado|\.pfx/i.test(motivoBruto)
        ? traduzirErroCertificado(new Error(motivoBruto), {
            nomeProdutor: produtor.nome,
            validadeFim: validadeFmt,
          })
        : motivoBruto
      return Response.json({
        ok: false,
        erro: motivo,
        cStat: resultado.manifesto.cStat,
        xmlBaixado: false,
        status: 'AGUARDANDO_XML',
        mensagem:
          'Ciência registrada. A SEFAZ ainda não liberou o procNFe — status: Resumo (Buscando XML…). Tente de novo em alguns minutos.',
      })
    }

    return Response.json({
      ok: true,
      xmlBaixado: true,
      nfeRecebidaId: resultado.nfeRecebidaId,
      status: 'XML_COMPLETO',
      mensagem: 'XML completo baixado. Status: Pronto para Triagem.',
    })
  } catch (erro) {
    const mensagem = traduzirErroCertificado(erro, {
      nomeProdutor: produtor.nome,
      validadeFim: validadeFmt,
    })
    return Response.json({ ok: false, erro: mensagem }, { status: 422 })
  }
}
