import { exigirSessao } from '@/lib/auth'
import { excluirSafra, listarSafras, metricasPlantio, upsertSafra } from '@/lib/persistencia-modulos'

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
    return Response.json({ ok: false, erro: 'JSON inválido.' }, { status: 400 })
  }
  if (!dado?.nome || !dado?.cultura || !dado?.dataInicio) {
    return Response.json({ ok: false, erro: 'Informe nome, cultura e data de início.' }, { status: 400 })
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
    return Response.json({ ok: false, erro: mensagem }, { status: 500 })
  }
}

export async function PUT(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  let dado: Record<string, unknown>
  try {
    dado = (await request.json()) as Record<string, unknown>
  } catch {
    return Response.json({ ok: false, erro: 'JSON inválido.' }, { status: 400 })
  }
  if (!dado?.id || !dado?.nome || !dado?.cultura || !dado?.dataInicio) {
    return Response.json({ ok: false, erro: 'Informe id, nome, cultura e data de início.' }, { status: 400 })
  }

  const { prisma } = await import('@/lib/db')
  const existente = await prisma.safra.findFirst({
    where: { id: String(dado.id), contaId: gate.contaId },
  })
  if (!existente) {
    return Response.json({ ok: false, erro: 'Safra não encontrada.' }, { status: 404 })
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
    return Response.json({ ok: false, erro: mensagem }, { status: 500 })
  }
}

export async function DELETE(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  const url = new URL(request.url)
  const id = url.searchParams.get('id')
  if (!id) return Response.json({ ok: false, erro: 'Informe o id da safra.' }, { status: 400 })

  const { prisma } = await import('@/lib/db')
  const existente = await prisma.safra.findFirst({
    where: { id, contaId: gate.contaId },
  })
  if (!existente) {
    return Response.json({ ok: false, erro: 'Safra não encontrada.' }, { status: 404 })
  }

  try {
    await excluirSafra(id)
    return Response.json({ ok: true })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao excluir.'
    return Response.json({ ok: false, erro: mensagem }, { status: 500 })
  }
}
