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
import { jsonErro, respostaDeErro } from '@/lib/api-resposta'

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
    return jsonErro(400, 'JSON inválido.')
  }
  const entidade = corpo.entidade
  const dado = corpo.dado
  if (!entidade || !dado || typeof dado !== 'object') {
    return jsonErro(400, 'Informe entidade e dado.')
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
      const item = await upsertApontamento({
        ...(dado as Parameters<typeof upsertApontamento>[0]),
        contaId: gate.contaId,
      })
      return Response.json({ ok: true, item })
    }
    return jsonErro(400, 'Entidade desconhecida.')
  } catch (error) {
    return respostaDeErro(error, 'Falha ao gravar.')
  }
}

export async function DELETE(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  const { searchParams } = new URL(request.url)
  const entidade = searchParams.get('entidade')
  const id = searchParams.get('id')
  if (!entidade || !id) {
    return jsonErro(400, 'Informe entidade e id.')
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
    return jsonErro(400, 'Entidade desconhecida.')
  } catch (error) {
    return respostaDeErro(error, 'Falha ao excluir.')
  }
}
