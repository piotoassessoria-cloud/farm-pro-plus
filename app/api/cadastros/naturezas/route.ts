import { exigirSessao } from '@/lib/auth'
import {
  excluirNatureza,
  listarNaturezas,
  naturezaParaCadastro,
  upsertNatureza,
} from '@/lib/naturezas'
import { jsonErro, respostaDeErro } from '@/lib/api-resposta'

export async function GET(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  const todas = new URL(request.url).searchParams.get('todas') === '1'
  try {
    const rows = await listarNaturezas(todas, gate.contaId)
    return Response.json({
      ok: true,
      naturezas: rows.map((row) =>
        naturezaParaCadastro({
          id: row.id,
          descricao: row.descricao,
          cfopPadrao: row.cfopPadrao,
          ativo: row.ativo,
          origemUf: row.origemUf,
          destinoUf: row.destinoUf,
          quandoProduto: row.quandoProduto,
          createdAt: row.createdAt,
          updatedAt: row.updatedAt,
        }),
      ),
    })
  } catch (error) {
    return respostaDeErro(error, 'Falha ao listar naturezas.', { naturezas: [] })
  }
}

export async function POST(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  let corpo: Record<string, unknown>
  try {
    corpo = (await request.json()) as Record<string, unknown>
  } catch {
    return jsonErro(400, 'JSON inválido.')
  }
  try {
    const item = await upsertNatureza({
      id: corpo.id ? String(corpo.id) : undefined,
      contaId: gate.contaId,
      descricao: String(corpo.descricao || ''),
      cfopPadrao: String(corpo.cfopPadrao || corpo.cfop || ''),
      ativo: corpo.ativo !== false && corpo.situacao !== 'inativa',
      origemUf: corpo.origemUf ? String(corpo.origemUf) : '',
      destinoUf: corpo.destinoUf ? String(corpo.destinoUf) : '',
      quandoProduto: corpo.quandoProduto ? String(corpo.quandoProduto) : '',
    })
    return Response.json({
      ok: true,
      natureza: naturezaParaCadastro({
        id: item.id,
        descricao: item.descricao,
        cfopPadrao: item.cfopPadrao,
        ativo: item.ativo,
        origemUf: item.origemUf,
        destinoUf: item.destinoUf,
        quandoProduto: item.quandoProduto,
      }),
    })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao gravar natureza.'
    return jsonErro(400, mensagem)
  }
}

export async function DELETE(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  const id = new URL(request.url).searchParams.get('id')
  if (!id) return jsonErro(400, 'Informe o id.')
  try {
    await excluirNatureza(id, gate.contaId)
    return Response.json({ ok: true })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao excluir.'
    return jsonErro(500, mensagem)
  }
}
