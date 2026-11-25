import { exigirSessao } from '@/lib/auth'
import { excluirOperacao, listarOperacoes, registrarColheita } from '@/lib/persistencia-modulos'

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
    return Response.json({ ok: false, erro: 'JSON inválido.' }, { status: 400 })
  }

  if (!dado.safraId || !dado.talhaoId || !dado.dataOperacao || dado.quantidadeColhida == null) {
    return Response.json(
      { ok: false, erro: 'Informe safra, talhão, data e quantidade colhida.' },
      { status: 400 },
    )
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
      entradaEstoque: dado.entradaEstoque !== false && dado.entradaEstoque !== '0',
    })
    return Response.json({ ok: true, ...resultado })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao registrar colheita.'
    return Response.json({ ok: false, erro: mensagem }, { status: 400 })
  }
}

export async function DELETE(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  const url = new URL(request.url)
  const id = url.searchParams.get('id')
  if (!id) return Response.json({ ok: false, erro: 'Informe o id.' }, { status: 400 })

  try {
    await excluirOperacao(id, gate.contaId)
    return Response.json({ ok: true })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao excluir.'
    const status = mensagem.includes('não encontr') ? 404 : 500
    return Response.json({ ok: false, erro: mensagem }, { status })
  }
}
