import { exigirSessao } from '@/lib/auth'
import {
  desativarCentroCusto,
  garantirCentrosPadrao,
  listarCentrosCusto,
  upsertCentroCusto,
} from '@/lib/centros-custo'
import { jsonErro } from '@/lib/api-resposta'

export async function GET(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  const url = new URL(request.url)
  const tipoParam = url.searchParams.get('tipo')
  const tipo =
    tipoParam === 'FAZENDA' || tipoParam === 'FROTA' || tipoParam === 'ADMIN'
      ? (tipoParam as 'FAZENDA' | 'FROTA' | 'ADMIN')
      : undefined
  await garantirCentrosPadrao(gate.contaId)
  const itens = await listarCentrosCusto(gate.contaId, {
    soAtivos: url.searchParams.get('ativos') === '1',
    tipo,
  })
  return Response.json({ ok: true, itens })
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
  const dado = (corpo.dado && typeof corpo.dado === 'object' ? corpo.dado : corpo) as Record<
    string,
    unknown
  >
  try {
    const item = await upsertCentroCusto({
      id: dado.id ? String(dado.id) : undefined,
      contaId: gate.contaId,
      nome: String(dado.nome || ''),
      tipo: dado.tipo ? String(dado.tipo) : 'FAZENDA',
      codigo: dado.codigo ? String(dado.codigo) : undefined,
      ativo: dado.ativo === undefined ? true : Boolean(dado.ativo),
    })
    return Response.json({ ok: true, item })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao gravar.'
    return jsonErro(400, mensagem)
  }
}

export async function PUT(request: Request) {
  return POST(request)
}

export async function DELETE(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  const id = new URL(request.url).searchParams.get('id')
  if (!id) return jsonErro(400, 'Informe o id.')
  try {
    await desativarCentroCusto(id, gate.contaId)
    const itens = await listarCentrosCusto(gate.contaId)
    return Response.json({ ok: true, itens })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao desativar.'
    return jsonErro(400, mensagem)
  }
}
