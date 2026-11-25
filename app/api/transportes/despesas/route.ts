import { exigirSessao } from '@/lib/auth'
import {
  excluirDespesaTransporte,
  listarDespesasTransporte,
  upsertDespesaTransporte,
} from '@/lib/persistencia-transportes'

export async function GET(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  const { searchParams } = new URL(request.url)
  const despesas = await listarDespesasTransporte({
    contaId: gate.contaId,
    de: searchParams.get('de'),
    ate: searchParams.get('ate'),
    veiculoPlaca: searchParams.get('veiculoPlaca'),
    motoristaId: searchParams.get('motoristaId'),
    motoristaNome: searchParams.get('motoristaNome'),
    categoria: searchParams.get('categoria'),
  })
  return Response.json({ despesas })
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
  if (!dado?.data || !dado?.detalheDespesa || !dado?.veiculoPlaca || !dado?.categoria) {
    return Response.json(
      { ok: false, erro: 'Informe data, detalhe, placa e categoria.' },
      { status: 400 },
    )
  }
  try {
    const item = await upsertDespesaTransporte({
      ...(dado as Parameters<typeof upsertDespesaTransporte>[0]),
      contaId: gate.contaId,
    })
    return Response.json({ ok: true, item })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao gravar.'
    return Response.json({ ok: false, erro: mensagem }, { status: 500 })
  }
}

export async function DELETE(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  const { searchParams } = new URL(request.url)
  const id = searchParams.get('id')
  if (!id) return Response.json({ ok: false, erro: 'Informe o id.' }, { status: 400 })
  try {
    await excluirDespesaTransporte(id, gate.contaId)
    return Response.json({ ok: true })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao excluir.'
    const status = mensagem.includes('não encontr') ? 404 : 500
    return Response.json({ ok: false, erro: mensagem }, { status })
  }
}
