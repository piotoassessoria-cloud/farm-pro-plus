import { exigirSessao } from '@/lib/auth'
import { classificarCteTomado, listarCtes } from '@/lib/cte/importar'
import { jsonErro, respostaDeErro } from '@/lib/api-resposta'
import { parseChavesNfe } from '@/lib/cte/ui'
import { prisma } from '@/lib/db'
import { ORIGEM, deletePorOrigem } from '@/lib/lancamentos-sync'
export async function GET(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  const url = new URL(request.url)
  const origem = url.searchParams.get('origem') || undefined
  const lista = await listarCtes(gate.contaId, origem || undefined)
  return Response.json({
    ok: true,
    ctes: lista.map((c) => ({
      ...c,
      dataEmissao: c.dataEmissao.toISOString(),
      chavesNfeVinculadas: parseChavesNfe(c.chavesNfeVinculadas),
    })),
  })
}

export async function PATCH(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  let dado: {
    id?: string
    centroCustoFazendaId?: string
    safraId?: string | null
  }
  try {
    dado = (await request.json()) as typeof dado
  } catch {
    return jsonErro(400, 'JSON inválido.')
  }
  if (!dado.id || !dado.centroCustoFazendaId) {
    return jsonErro(400, 'Informe o CT-e e o centro de custo da fazenda.')
  }
  try {
    const item = await classificarCteTomado({
      id: dado.id,
      contaId: gate.contaId,
      centroCustoFazendaId: dado.centroCustoFazendaId,
      safraId: dado.safraId,
    })
    return Response.json({
      ok: true,
      item: {
        ...item,
        dataEmissao: item.dataEmissao.toISOString(),
        chavesNfeVinculadas: parseChavesNfe(item.chavesNfeVinculadas),
      },
    })
  } catch (error) {
    return respostaDeErro(error, 'Falha ao classificar.')
  }
}

export async function DELETE(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  const id = new URL(request.url).searchParams.get('id')
  if (!id) return jsonErro(400, 'Informe o id.')
  const existente = await prisma.cteDocumento.findFirst({
    where: { id, contaId: gate.contaId },
    select: { id: true },
  })
  if (!existente) {
    return jsonErro(404, 'CT-e não encontrado.')
  }
  await prisma.$transaction(async (tx) => {
    await deletePorOrigem(
      { contaId: gate.contaId, origemTipo: ORIGEM.CTE_IMPORTADO, origemId: id },
      tx,
    )
    await tx.cteDocumento.delete({ where: { id } })
  })
  return Response.json({ ok: true })
}
