import { exigirSessao } from '@/lib/auth'
import {
  excluirDespesaTransporte,
  listarDespesasTransporte,
  upsertDespesaTransporte,
} from '@/lib/persistencia-transportes'
import { jsonErro, respostaDeErro } from '@/lib/api-resposta'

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
    return jsonErro(400, 'JSON inválido.')
  }
  if (!dado?.data || !dado?.detalheDespesa || !dado?.veiculoPlaca || !dado?.categoria) {
    return jsonErro(400, 'Informe data, detalhe, placa e categoria.')
  }
  try {
    const item = await upsertDespesaTransporte({
      ...(dado as Parameters<typeof upsertDespesaTransporte>[0]),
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
    await excluirDespesaTransporte(id, gate.contaId)
    return Response.json({ ok: true })
  } catch (error) {
    return respostaDeErro(error, 'Falha ao excluir.')
  }
}
