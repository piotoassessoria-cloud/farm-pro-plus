import { exigirSessao } from '@/lib/auth'
import {
  listarOperacoes,
  listarSafras,
  listarTalhoes,
  upsertOperacao,
  upsertSafra,
  upsertTalhao,
} from '@/lib/persistencia-modulos'
import { jsonErro } from '@/lib/api-resposta'

export async function GET() {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  const [safras, talhoes, operacoes] = await Promise.all([
    listarSafras(gate.contaId),
    listarTalhoes(gate.contaId),
    listarOperacoes({ contaId: gate.contaId }),
  ])
  return Response.json({ safras, talhoes, operacoes })
}

export async function POST(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  let corpo: { entidade?: string; dado?: Record<string, unknown> }
  try {
    corpo = (await request.json()) as { entidade?: string; dado?: Record<string, unknown> }
  } catch {
    return jsonErro(400, 'JSON inválido.')
  }
  const entidade = corpo.entidade
  const dado = corpo.dado
  if (!entidade || !dado || typeof dado !== 'object') {
    return jsonErro(400, 'Informe entidade e dado.')
  }
  try {
    if (entidade === 'safra') {
      const item = await upsertSafra({
        ...(dado as Parameters<typeof upsertSafra>[0]),
        contaId: gate.contaId,
      })
      return Response.json({ ok: true, item })
    }
    if (entidade === 'talhao') {
      const item = await upsertTalhao(dado as Parameters<typeof upsertTalhao>[0])
      return Response.json({ ok: true, item })
    }
    if (entidade === 'operacao') {
      const item = await upsertOperacao(dado as Parameters<typeof upsertOperacao>[0])
      return Response.json({ ok: true, item })
    }
    return jsonErro(400, 'Entidade desconhecida.')
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao gravar.'
    return jsonErro(500, mensagem)
  }
}
