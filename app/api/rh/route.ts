import { exigirSessao } from '@/lib/auth'
import {
  excluirApontamento,
  excluirFuncionario,
  listarApontamentos,
  listarFuncionarios,
  upsertApontamento,
  upsertFuncionario,
} from '@/lib/persistencia-modulos'
import { metricasRh, type ApontamentoDto, type FuncionarioDto } from '@/lib/rh'

export async function GET() {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  const [funcionarios, apontamentos] = await Promise.all([
    listarFuncionarios(gate.contaId),
    listarApontamentos(gate.contaId),
  ])
  const funcs: FuncionarioDto[] = funcionarios.map((f) => ({
    id: f.id,
    nome: f.nome,
    cpf: f.cpf,
    cargo: f.cargo,
    tipoContrato: f.tipoContrato,
    valorDiaria: f.valorDiaria,
    salarioFixo: f.salarioFixo,
    tipoRemuneracao: f.tipoRemuneracao,
    percentualComissao: f.percentualComissao,
    baseComissao: f.baseComissao,
    centroCustoId: f.centroCustoId,
    safraId: f.safraId,
    createdAt: f.createdAt.toISOString(),
    updatedAt: f.updatedAt.toISOString(),
  }))
  const apts: ApontamentoDto[] = apontamentos.map((a) => ({
    id: a.id,
    funcionarioId: a.funcionarioId,
    data: a.data.toISOString(),
    descricaoTarefa: a.descricaoTarefa,
    valorPago: a.valorPago,
    statusPagamento: a.statusPagamento,
    centroCustoId: a.centroCustoId,
    safraId: a.safraId,
    funcionario: a.funcionario,
    createdAt: a.createdAt.toISOString(),
    updatedAt: a.updatedAt.toISOString(),
  }))
  const metricas = metricasRh(funcs, apts)
  return Response.json({ funcionarios: funcs, apontamentos: apts, metricas })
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
    if (entidade === 'funcionario') {
      const item = await upsertFuncionario({
        ...(dado as Parameters<typeof upsertFuncionario>[0]),
        contaId: gate.contaId,
      })
      return Response.json({ ok: true, item })
    }
    if (entidade === 'apontamento') {
      const item = await upsertApontamento(dado as Parameters<typeof upsertApontamento>[0])
      return Response.json({ ok: true, item })
    }
    return Response.json({ ok: false, erro: 'Entidade desconhecida.' }, { status: 400 })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao gravar.'
    return Response.json({ ok: false, erro: mensagem }, { status: 500 })
  }
}

export async function DELETE(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  const { searchParams } = new URL(request.url)
  const entidade = searchParams.get('entidade')
  const id = searchParams.get('id')
  if (!entidade || !id) {
    return Response.json({ ok: false, erro: 'Informe entidade e id.' }, { status: 400 })
  }
  try {
    if (entidade === 'funcionario') {
      await excluirFuncionario(id, gate.contaId)
      return Response.json({ ok: true })
    }
    if (entidade === 'apontamento') {
      await excluirApontamento(id, gate.contaId)
      return Response.json({ ok: true })
    }
    return Response.json({ ok: false, erro: 'Entidade desconhecida.' }, { status: 400 })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao excluir.'
    return Response.json({ ok: false, erro: mensagem }, { status: 500 })
  }
}
