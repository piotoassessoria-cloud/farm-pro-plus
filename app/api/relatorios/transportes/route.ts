import { exigirSessao } from '@/lib/auth'
import { montarRelatorioTransportes } from '@/lib/relatorio-transportes'
import { jsonErro } from '@/lib/api-resposta'
export async function GET(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  try {
    const url = new URL(request.url)
    const dataInicio = String(url.searchParams.get('dataInicio') || url.searchParams.get('de') || '')
    const dataFim = String(url.searchParams.get('dataFim') || url.searchParams.get('ate') || '')
    const veiculoId = url.searchParams.get('veiculoId')
    const motoristaId = url.searchParams.get('motoristaId')

    const relatorio = await montarRelatorioTransportes({
      contaId: gate.contaId,
      dataInicio,
      dataFim,
      veiculoId,
      motoristaId,
    })

    return Response.json({ ok: true, relatorio })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao montar o relatório de transportes.'
    return jsonErro(400, mensagem)
  }
}
