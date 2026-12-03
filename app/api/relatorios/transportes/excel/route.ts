import { exigirSessao } from '@/lib/auth'
import { gerarRelatorioTransportesExcel } from '@/lib/relatorio-transportes-excel'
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

    const { bytes, filename } = await gerarRelatorioTransportesExcel({
      contaId: gate.contaId,
      dataInicio,
      dataFim,
      veiculoId,
      motoristaId,
    })

    return new Response(Buffer.from(bytes), {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-store',
      },
    })
  } catch (error) {
    const mensagem =
      error instanceof Error ? error.message : 'Falha ao gerar a planilha de transportes.'
    return jsonErro(400, mensagem)
  }
}
