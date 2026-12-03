import { exigirSessao } from '@/lib/auth'
import { metricasFinanceiro } from '@/lib/persistencia-modulos'
import { prisma } from '@/lib/db'
import { jsonErro } from '@/lib/api-resposta'

export async function POST() {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  try {
    const { sincronizarCustosFrotaNoFinanceiro } = await import('@/lib/persistencia-transportes')
    const resultado = await sincronizarCustosFrotaNoFinanceiro(gate.contaId)
    const totalCustos = await prisma.despesaTransporte.aggregate({
      where: { contaId: gate.contaId },
      _sum: { valor: true },
    })
    const metricas = await metricasFinanceiro(gate.contaId)
    return Response.json({
      ok: true,
      ...resultado,
      totalCustosTransporte: totalCustos._sum.valor || 0,
      financeiroPago: metricas.pagos,
      financeiroAPagar: metricas.aPagar,
    })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao sincronizar.'
    return jsonErro(500, mensagem)
  }
}