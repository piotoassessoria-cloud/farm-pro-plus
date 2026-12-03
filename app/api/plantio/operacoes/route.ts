import { exigirSessao } from '@/lib/auth'
import { excluirOperacao, listarOperacoes, registrarOperacaoComBaixa } from '@/lib/persistencia-modulos'
import { jsonErro, type StatusErroHttp } from '@/lib/api-resposta'

export async function GET(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  const url = new URL(request.url)
  const safraId = url.searchParams.get('safraId') || undefined
  const talhaoId = url.searchParams.get('talhaoId') || undefined
  const tipoOperacao = url.searchParams.get('tipoOperacao') || undefined
  const operacoes = await listarOperacoes({
    contaId: gate.contaId,
    safraId,
    talhaoId,
    tipoOperacao,
  })
  return Response.json({ operacoes })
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

  const obrigatorios = ['safraId', 'talhaoId', 'tipoOperacao', 'dataOperacao', 'itemEstoqueId', 'quantidadeAplicada'] as const
  for (const chave of obrigatorios) {
    if (dado[chave] == null || dado[chave] === '') {
      return jsonErro(400, `Campo obrigatório: ${chave}.`)
    }
  }

  // Garante que a safra pertence à conta
  const { prisma } = await import('@/lib/db')
  const safra = await prisma.safra.findFirst({
    where: { id: String(dado.safraId), contaId: gate.contaId },
  })
  if (!safra) {
    return jsonErro(404, 'Safra não encontrada nesta conta.')
  }

  try {
    const resultado = await registrarOperacaoComBaixa({
      contaId: gate.contaId,
      safraId: String(dado.safraId),
      talhaoId: String(dado.talhaoId),
      tipoOperacao: String(dado.tipoOperacao),
      dataOperacao: String(dado.dataOperacao),
      observacao: dado.observacao ? String(dado.observacao) : null,
      itemEstoqueId: String(dado.itemEstoqueId),
      quantidadeAplicada: Number(dado.quantidadeAplicada),
    })
    return Response.json({ ok: true, ...resultado })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao registrar operação.'
    const status: StatusErroHttp =
      mensagem.includes('Saldo insuficiente') || mensagem.includes('não encontr') ? 400 : 500
    return jsonErro(status, mensagem)
  }
}

export async function DELETE(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  const url = new URL(request.url)
  const id = url.searchParams.get('id')
  if (!id) return jsonErro(400, 'Informe o id da operação.')

  const { prisma } = await import('@/lib/db')
  const op = await prisma.registroOperacao.findFirst({
    where: { id, safra: { contaId: gate.contaId } },
    select: { id: true },
  })
  if (!op) return jsonErro(404, 'Operação não encontrada.')

  try {
    await excluirOperacao(id, gate.contaId)
    return Response.json({ ok: true })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao excluir.'
    return jsonErro(500, mensagem)
  }
}
