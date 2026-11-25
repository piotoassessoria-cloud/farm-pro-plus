import { exigirSessao } from '@/lib/auth'
import {
  excluirNatureza,
  listarNaturezas,
  naturezaParaCadastro,
  upsertNatureza,
} from '@/lib/naturezas'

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
    const mensagem = error instanceof Error ? error.message : 'Falha ao listar naturezas.'
    return Response.json({ ok: false, erro: mensagem, naturezas: [] }, { status: 500 })
  }
}

export async function POST(request: Request) {
  let corpo: Record<string, unknown>
  try {
    corpo = (await request.json()) as Record<string, unknown>
  } catch {
    return Response.json({ ok: false, erro: 'JSON inválido.' }, { status: 400 })
  }
  try {
    const item = await upsertNatureza({
      id: corpo.id ? String(corpo.id) : undefined,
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
    return Response.json({ ok: false, erro: mensagem }, { status: 400 })
  }
}

export async function DELETE(request: Request) {
  const id = new URL(request.url).searchParams.get('id')
  if (!id) return Response.json({ ok: false, erro: 'Informe o id.' }, { status: 400 })
  try {
    await excluirNatureza(id)
    return Response.json({ ok: true })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao excluir.'
    return Response.json({ ok: false, erro: mensagem }, { status: 500 })
  }
}
