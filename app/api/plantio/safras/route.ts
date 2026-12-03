import { exigirSessao } from '@/lib/auth'
import { excluirSafra, listarSafras, metricasPlantio, upsertSafra } from '@/lib/persistencia-modulos'
import { jsonErro } from '@/lib/api-resposta'

export async function GET() {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  const [safras, metricas] = await Promise.all([
    listarSafras(gate.contaId),
    metricasPlantio(gate.contaId),
  ])
  return Response.json({ safras, metricas })
}

export async function POST(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  let dado: Record<string, unknown>
  try {
    dado = (await request.json()) as Record<string, unknown>
  } catch {
    return jsonErro(400, 'JSON inválido.')
  }
  if (!dado?.nome || !dado?.cultura || !dado?.dataInicio) {
    return jsonErro(400, 'Informe nome, cultura e data de início.')
  }
  try {
    const item = await upsertSafra({
      contaId: gate.contaId,
      nome: String(dado.nome),
      cultura: String(dado.cultura),
      dataInicio: String(dado.dataInicio),
      dataFim: dado.dataFim ? String(dado.dataFim) : null,
      status: dado.status ? String(dado.status) : 'PLANEJADA',
    })
    return Response.json({ ok: true, item })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao criar safra.'
    return jsonErro(500, mensagem)
  }
}

export async function PUT(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  let dado: Record<string, unknown>
  try {
    dado = (await request.json()) as Record<string, unknown>
  } catch {
    return jsonErro(400, 'JSON inválido.')
  }
  if (!dado?.id || !dado?.nome || !dado?.cultura || !dado?.dataInicio) {
    return jsonErro(400, 'Informe id, nome, cultura e data de início.')
  }

  const { prisma } = await import('@/lib/db')
  const existente = await prisma.safra.findFirst({
    where: { id: String(dado.id), contaId: gate.contaId },
  })
  if (!existente) {
    return jsonErro(404, 'Safra não encontrada.')
  }

  try {
    const item = await upsertSafra({
      id: String(dado.id),
      contaId: gate.contaId,
      nome: String(dado.nome),
      cultura: String(dado.cultura),
      dataInicio: String(dado.dataInicio),
      dataFim: dado.dataFim ? String(dado.dataFim) : null,
      status: dado.status ? String(dado.status) : undefined,
    })
    return Response.json({ ok: true, item })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao atualizar safra.'
    return jsonErro(500, mensagem)
  }
}

export async function DELETE(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  const url = new URL(request.url)
  const id = url.searchParams.get('id')
  if (!id) return jsonErro(400, 'Informe o id da safra.')

  const { prisma } = await import('@/lib/db')
  const existente = await prisma.safra.findFirst({
    where: { id, contaId: gate.contaId },
  })
  if (!existente) {
    return jsonErro(404, 'Safra não encontrada.')
  }

  try {
    await excluirSafra(id)
    return Response.json({ ok: true })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao excluir.'
    return jsonErro(500, mensagem)
  }
}
