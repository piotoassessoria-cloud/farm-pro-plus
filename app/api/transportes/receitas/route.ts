import { exigirSessao } from '@/lib/auth'
import {
  excluirReceitaFrete,
  listarReceitasFrete,
  upsertReceitaFrete,
} from '@/lib/persistencia-transportes'

export async function GET(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  const { searchParams } = new URL(request.url)
  const receitas = await listarReceitasFrete({
    contaId: gate.contaId,
    de: searchParams.get('de'),
    ate: searchParams.get('ate'),
    veiculoPlaca: searchParams.get('veiculoPlaca'),
    motoristaNome: searchParams.get('motoristaNome'),
  })
  return Response.json({ receitas })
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
  if (
    !dado?.codigoViagem ||
    !dado?.data ||
    !dado?.veiculoPlaca ||
    (!dado?.motoristaId && !dado?.motoristaNome) ||
    !dado?.origem ||
    !dado?.destino ||
    !dado?.produto
  ) {
    return Response.json(
      { ok: false, erro: 'Informe código, data, placa, motorista, origem, destino e produto.' },
      { status: 400 },
    )
  }
  try {
    const item = await upsertReceitaFrete({
      ...(dado as Parameters<typeof upsertReceitaFrete>[0]),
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
    await excluirReceitaFrete(id, gate.contaId)
    return Response.json({ ok: true })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao excluir.'
    const status = mensagem.includes('não encontr') ? 404 : 500
    return Response.json({ ok: false, erro: mensagem }, { status })
  }
}
