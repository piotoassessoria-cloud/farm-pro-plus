import { excluirLancamento, listarLancamentos, metricasFinanceiro, upsertLancamento } from '@/lib/persistencia-modulos'
import { exigirSessao } from '@/lib/auth'
import { jsonErro, respostaDeErro } from '@/lib/api-resposta'
import { prisma } from '@/lib/db'
import { ORIGEM } from '@/lib/lancamentos-sync'
import type { CteVinculoDto } from '@/lib/financeiro'

export async function GET(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  const url = new URL(request.url)
  const tipo = url.searchParams.get('tipo') || undefined
  const status = url.searchParams.get('status') || undefined
  const [lancamentos, metricas] = await Promise.all([
    listarLancamentos(gate.contaId),
    metricasFinanceiro(gate.contaId),
  ])
  const filtrados = lancamentos.filter((item) => {
    if (tipo && item.tipo !== tipo) return false
    if (status && item.status !== status) return false
    return true
  })

  const cteIds = [
    ...new Set(
      filtrados
        .filter((item) => item.origemTipo === ORIGEM.CTE_IMPORTADO && item.origemId)
        .map((item) => String(item.origemId)),
    ),
  ]
  const cteMap = new Map<string, CteVinculoDto>()
  if (cteIds.length > 0) {
    const ctes = await prisma.cteDocumento.findMany({
      where: { contaId: gate.contaId, id: { in: cteIds } },
      select: {
        id: true,
        numero: true,
        serie: true,
        emitenteNome: true,
        statusXml: true,
        xmlOriginal: true,
      },
    })
    for (const cte of ctes) {
      cteMap.set(cte.id, {
        id: cte.id,
        numero: cte.numero,
        serie: cte.serie,
        emitenteNome: cte.emitenteNome || '',
        statusXml: cte.statusXml || 'COM_XML',
        semXmlTerceiro:
          cte.statusXml === 'SEM_XML_TERCEIRO' || !String(cte.xmlOriginal || '').trim(),
      })
    }
  }

  const comVinculo = filtrados.map((item) => {
    if (item.origemTipo !== ORIGEM.CTE_IMPORTADO || !item.origemId) return item
    const cteVinculo = cteMap.get(String(item.origemId)) || null
    return { ...item, cteVinculo }
  })

  return Response.json({ lancamentos: comVinculo, metricas })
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
  const dado = (corpo.dado && typeof corpo.dado === 'object' ? corpo.dado : corpo) as Record<string, unknown>
  if (!dado?.descricao || !dado?.tipo || !dado?.categoria || dado?.valor == null || !dado?.dataVencimento) {
    return jsonErro(400, 'Informe descrição, tipo, categoria, valor e vencimento.')
  }
  try {
    const item = await upsertLancamento({
      id: dado.id ? String(dado.id) : undefined,
      descricao: String(dado.descricao),
      tipo: String(dado.tipo),
      categoria: String(dado.categoria),
      valor: Number(dado.valor),
      dataVencimento: String(dado.dataVencimento),
      dataPagamento: dado.dataPagamento ? String(dado.dataPagamento) : null,
      status: dado.status ? String(dado.status) : 'PENDENTE',
      clienteId: dado.clienteId ? String(dado.clienteId) : null,
      produtorId: dado.produtorId ? String(dado.produtorId) : null,
      centroCustoId: dado.centroCustoId ? String(dado.centroCustoId) : null,
      contaId: gate.contaId,
    })
    return Response.json({ ok: true, item })
  } catch (error) {
    return respostaDeErro(error, 'Falha ao gravar.')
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
    await excluirLancamento(id, gate.contaId)
    return Response.json({ ok: true })
  } catch (error) {
    return respostaDeErro(error, 'Falha ao excluir.')
  }
}
