import { excluirLancamento, listarLancamentos, metricasFinanceiro, upsertLancamento } from '@/lib/persistencia-modulos'
import { exigirSessao } from '@/lib/auth'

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
  return Response.json({ lancamentos: filtrados, metricas })
}

export async function POST(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  let corpo: Record<string, unknown>
  try {
    corpo = (await request.json()) as Record<string, unknown>
  } catch {
    return Response.json({ ok: false, erro: 'JSON inválido.' }, { status: 400 })
  }
  const dado = (corpo.dado && typeof corpo.dado === 'object' ? corpo.dado : corpo) as Record<string, unknown>
  if (!dado?.descricao || !dado?.tipo || !dado?.categoria || dado?.valor == null || !dado?.dataVencimento) {
    return Response.json({ ok: false, erro: 'Informe descrição, tipo, categoria, valor e vencimento.' }, { status: 400 })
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
    const mensagem = error instanceof Error ? error.message : 'Falha ao gravar.'
    return Response.json({ ok: false, erro: mensagem }, { status: 500 })
  }
}

export async function PUT(request: Request) {
  return POST(request)
}

export async function DELETE(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  const id = new URL(request.url).searchParams.get('id')
  if (!id) return Response.json({ ok: false, erro: 'Informe o id.' }, { status: 400 })
  try {
    await excluirLancamento(id)
    return Response.json({ ok: true })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao excluir.'
    return Response.json({ ok: false, erro: mensagem }, { status: 500 })
  }
}
