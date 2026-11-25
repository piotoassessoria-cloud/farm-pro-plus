import { exigirSessao } from '@/lib/auth'
import { excluirTalhao, listarTalhoes, upsertTalhao } from '@/lib/persistencia-modulos'

export async function GET(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  const url = new URL(request.url)
  const safraId = url.searchParams.get('safraId') || undefined
  const propriedadeId = url.searchParams.get('propriedadeId') || undefined
  const talhoes = await listarTalhoes(gate.contaId)
  const filtrados = talhoes.filter((item) => {
    if (safraId && item.safraId !== safraId) return false
    if (propriedadeId && item.propriedadeId !== propriedadeId) return false
    return true
  })
  return Response.json({ talhoes: filtrados })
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
  if (!dado?.nome || !dado?.propriedadeId || !dado?.safraId || dado?.areaHectares == null) {
    return Response.json({ ok: false, erro: 'Informe nome, área, propriedade e safra.' }, { status: 400 })
  }

  const { prisma } = await import('@/lib/db')
  const safra = await prisma.safra.findFirst({
    where: { id: String(dado.safraId), contaId: gate.contaId },
  })
  if (!safra) {
    return Response.json({ ok: false, erro: 'Safra não encontrada nesta conta.' }, { status: 404 })
  }

  try {
    const item = await upsertTalhao({
      id: dado.id ? String(dado.id) : undefined,
      nome: String(dado.nome),
      areaHectares: Number(dado.areaHectares),
      propriedadeId: String(dado.propriedadeId),
      safraId: String(dado.safraId),
    })
    return Response.json({ ok: true, item })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao gravar talhão.'
    return Response.json({ ok: false, erro: mensagem }, { status: 500 })
  }
}

export async function DELETE(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  const url = new URL(request.url)
  const id = url.searchParams.get('id')
  if (!id) return Response.json({ ok: false, erro: 'Informe o id do talhão.' }, { status: 400 })

  const { prisma } = await import('@/lib/db')
  const talhao = await prisma.talhao.findFirst({
    where: { id, safra: { contaId: gate.contaId } },
    select: { id: true },
  })
  if (!talhao) return Response.json({ ok: false, erro: 'Talhão não encontrado.' }, { status: 404 })

  try {
    await excluirTalhao(id)
    return Response.json({ ok: true })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao excluir talhão.'
    return Response.json({ ok: false, erro: mensagem }, { status: 500 })
  }
}
