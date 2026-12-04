import { exigirSessao } from '@/lib/auth'
import {
  excluirReceitaFrete,
  listarReceitasFrete,
  upsertReceitaFrete,
} from '@/lib/persistencia-transportes'
import { jsonErro, respostaDeErro } from '@/lib/api-resposta'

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
    return jsonErro(400, 'JSON inválido.')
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
    return jsonErro(400, 'Informe código, data, placa, motorista, origem, destino e produto.')
  }
  try {
    const item = await upsertReceitaFrete({
      ...(dado as Parameters<typeof upsertReceitaFrete>[0]),
      contaId: gate.contaId,
    })
    return Response.json({ ok: true, item })
  } catch (error) {
    return respostaDeErro(error, 'Falha ao gravar.')
  }
}

export async function DELETE(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  const { searchParams } = new URL(request.url)
  const id = searchParams.get('id')
  if (!id) return jsonErro(400, 'Informe o id.')
  try {
    await excluirReceitaFrete(id, gate.contaId)
    return Response.json({ ok: true })
  } catch (error) {
    return respostaDeErro(error, 'Falha ao excluir.')
  }
}
