import { exigirSessao } from '@/lib/auth'
import { excluirOperacao, listarOperacoes, registrarColheita } from '@/lib/persistencia-modulos'
import { jsonErro } from '@/lib/api-resposta'

export async function GET(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  const url = new URL(request.url)
  const safraId = url.searchParams.get('safraId') || undefined
  const talhaoId = url.searchParams.get('talhaoId') || undefined
  const colheitas = await listarOperacoes({
    contaId: gate.contaId,
    safraId,
    talhaoId,
    tipoOperacao: 'COLHEITA',
  })
  return Response.json({ colheitas })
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

  if (!dado.safraId || !dado.talhaoId || !dado.dataOperacao || dado.quantidadeColhida == null) {
    return jsonErro(400, 'Informe safra, talhão, data e quantidade colhida.')
  }

  const { prisma } = await import('@/lib/db')
  const safra = await prisma.safra.findFirst({
    where: { id: String(dado.safraId), contaId: gate.contaId },
  })
  if (!safra) {
    return jsonErro(404, 'Safra não encontrada nesta conta.')
  }

  try {
    const resultado = await registrarColheita({
      contaId: gate.contaId,
      safraId: String(dado.safraId),
      talhaoId: String(dado.talhaoId),
      dataOperacao: String(dado.dataOperacao),
      observacao: dado.observacao ? String(dado.observacao) : null,
      quantidadeColhida: Number(dado.quantidadeColhida),
      unidadeMedida: dado.unidadeMedida ? String(dado.unidadeMedida) : 'KG',
      valorUnitario: dado.valorUnitario != null ? Number(dado.valorUnitario) : undefined,
      itemEstoqueId: dado.itemEstoqueId ? String(dado.itemEstoqueId) : null,
    })
    return Response.json({ ok: true, ...resultado })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao registrar colheita.'
    return jsonErro(400, mensagem)
  }
}

export async function DELETE(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  const url = new URL(request.url)
  const id = url.searchParams.get('id')
  if (!id) return jsonErro(400, 'Informe o id.')

  const { prisma } = await import('@/lib/db')
  const op = await prisma.registroOperacao.findFirst({
    where: { id, safra: { contaId: gate.contaId }, tipoOperacao: 'COLHEITA' },
    select: { id: true },
  })
  if (!op) return jsonErro(404, 'Colheita não encontrada.')

  try {
    await excluirOperacao(id, gate.contaId)
    return Response.json({ ok: true })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao excluir.'
    return jsonErro(500, mensagem)
  }
}
