import { exigirSessao } from '@/lib/auth'
import {
  listarOperacoes,
  listarSafras,
  listarTalhoes,
  upsertSafra,
  upsertTalhao,
} from '@/lib/persistencia-modulos'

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
    return Response.json({ ok: false, erro: 'JSON inválido.' }, { status: 400 })
  }
  const entidade = corpo.entidade
  const dado = corpo.dado
  if (!entidade || !dado || typeof dado !== 'object') {
    return Response.json({ ok: false, erro: 'Informe entidade e dado.' }, { status: 400 })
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
      const safraId = String(dado.safraId || '')
      if (safraId) {
        const { prisma } = await import('@/lib/db')
        const safra = await prisma.safra.findFirst({
          where: { id: safraId, contaId: gate.contaId },
          select: { id: true },
        })
        if (!safra) {
          return Response.json({ ok: false, erro: 'Safra não encontrada nesta conta.' }, { status: 404 })
        }
      }
      const item = await upsertTalhao(dado as Parameters<typeof upsertTalhao>[0])
      return Response.json({ ok: true, item })
    }
    if (entidade === 'operacao') {
      return Response.json(
        {
          ok: false,
          erro:
            'Use /api/plantio/operacoes para lançar ou editar operações com baixa automática de estoque.',
        },
        { status: 400 },
      )
    }
    return Response.json({ ok: false, erro: 'Entidade desconhecida.' }, { status: 400 })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao gravar.'
    return Response.json({ ok: false, erro: mensagem }, { status: 500 })
  }
}
