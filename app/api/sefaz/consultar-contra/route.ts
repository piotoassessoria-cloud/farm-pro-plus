import { exigirSessao } from '@/lib/auth'
import { listarNfeRecebidas } from '@/lib/nfe-recebida'
import { sincronizarNotasContraSefaz } from '@/lib/sefaz-consultar-contra'
import { jsonErro } from '@/lib/api-resposta'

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
      bloqueado: resultado.bloqueado,
      mensagem: resultado.mensagem,
      novas: resultado.novas,
      xmlCompletos: resultado.xmlCompletos,
      ciencias: resultado.ciencias,
      lotes: resultado.lotes,
      aindaHaBacklog: resultado.aindaHaBacklog,
      cStat: resultado.cStat,
      xMotivo: resultado.xMotivo,
      ultNSU: resultado.ultNSU,
      maxNSU: resultado.maxNSU,
      minutosRestantes: resultado.minutosRestantes,
      liberadoEm: resultado.liberadoEm,
      ambiente: 'producao',
      tpAmb: '1',
      notas,
    })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao consultar a SEFAZ.'
    return jsonErro(500, mensagem, {
      erro: true,
      novas: 0,
      ambiente: 'producao',
      tpAmb: '1',
      notas: [],
    })
  }
}
