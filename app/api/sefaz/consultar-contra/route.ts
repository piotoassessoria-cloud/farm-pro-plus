import { exigirSessao } from '@/lib/auth'
import { traduzirErroCertificado } from '@/lib/nfe/certificado'
import { listarNfeRecebidas } from '@/lib/nfe-recebida'
import { sincronizarNotasContraSefaz } from '@/lib/sefaz-consultar-contra'

/**
 * DistDFe (notas emitidas contra o produtor) usa sempre o Ambiente Nacional de Produção
 * (tpAmb=1). Homologação não traz as NF-e reais de compra/despesa.
 */
export async function POST(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  let corpo: { produtorId?: string } = {}
  try {
    corpo = (await request.json()) as { produtorId?: string }
  } catch {
    corpo = {}
  }

  try {
    const resultado = await sincronizarNotasContraSefaz({
      ambiente: 'producao',
      produtorId: corpo.produtorId || undefined,
      contaId: gate.contaId,
    })
    const notas = await listarNfeRecebidas({
      contaId: gate.contaId,
      incluirIgnoradas: false,
    })
    return Response.json({
      ok: resultado.ok,
      erro: resultado.erro,
      mensagem: resultado.mensagem,
      novas: resultado.novas,
      xmlCompletos: resultado.xmlCompletos,
      ciencias: resultado.ciencias,
      aindaHaBacklog: resultado.aindaHaBacklog,
      lotes: resultado.lotes,
      cStat: resultado.cStat,
      xMotivo: resultado.xMotivo,
      ultNSU: resultado.ultNSU,
      maxNSU: resultado.maxNSU,
      minutosRestantes: resultado.minutosRestantes,
      ambiente: 'producao',
      tpAmb: '1',
      notas,
    })
  } catch (error) {
    const mensagem = traduzirErroCertificado(error) || 'Falha ao consultar a SEFAZ.'
    return Response.json(
      {
        ok: false,
        erro: true,
        mensagem,
        novas: 0,
        cStat: '',
        xMotivo: mensagem,
        ultNSU: '',
        maxNSU: '',
        ambiente: 'producao',
        tpAmb: '1',
        notas: [],
      },
      { status: 500 },
    )
  }
}
