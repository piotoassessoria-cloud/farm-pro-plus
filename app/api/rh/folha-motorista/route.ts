import { exigirSessao } from '@/lib/auth'
import {
  backfillFolhaDeDespesas,
  fecharFolhaMotorista,
  lancarItemFolhaManual,
  listarExtratoFolhaMotorista,
} from '@/lib/rh-folha-motorista'
import { prisma } from '@/lib/db'

export async function GET(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  const url = new URL(request.url)
  const funcionarioId = url.searchParams.get('funcionarioId')
  const motoristaId = url.searchParams.get('motoristaId')
  const competencia = url.searchParams.get('competencia')
  const de = url.searchParams.get('de')
  const ate = url.searchParams.get('ate')
  const status = url.searchParams.get('status')

  // Garante que lançamentos FOLHA/COMISSOES de Transportes entrem no extrato
  await backfillFolhaDeDespesas(gate.contaId)

  const [extrato, motoristas, funcionarios] = await Promise.all([
    listarExtratoFolhaMotorista({
      contaId: gate.contaId,
      funcionarioId,
      motoristaId,
      competencia,
      de,
      ate,
      status,
    }),
    prisma.motorista.findMany({
      where: { contaId: gate.contaId, ativo: true },
      orderBy: { nome: 'asc' },
      select: {
        id: true,
        nome: true,
        cpf: true,
        funcionarioId: true,
        tipoRemuneracao: true,
        salarioBase: true,
        percentualComissao: true,
        baseComissao: true,
      },
    }),
    prisma.funcionario.findMany({
      where: { contaId: gate.contaId },
      orderBy: { nome: 'asc' },
      select: {
        id: true,
        nome: true,
        cpf: true,
        cargo: true,
        tipoContrato: true,
        salarioFixo: true,
        tipoRemuneracao: true,
        percentualComissao: true,
        baseComissao: true,
      },
    }),
  ])

  return Response.json({
    ...extrato,
    motoristas,
    funcionarios,
  })
}

export async function POST(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  let corpo: {
    acao?: string
    funcionarioId?: string
    motoristaId?: string | null
    tipo?: string
    descricao?: string
    data?: string
    valor?: number
    competencia?: string
    dataPagamento?: string
    id?: string
  }
  try {
    corpo = (await request.json()) as typeof corpo
  } catch {
    return Response.json({ ok: false, erro: 'JSON inválido.' }, { status: 400 })
  }

  try {
    if (corpo.acao === 'fechar') {
      if (!corpo.funcionarioId || !corpo.competencia) {
        return Response.json(
          { ok: false, erro: 'Informe funcionarioId e competencia.' },
          { status: 400 },
        )
      }
      const resultado = await fecharFolhaMotorista({
        contaId: gate.contaId,
        funcionarioId: corpo.funcionarioId,
        competencia: corpo.competencia,
        dataPagamento: corpo.dataPagamento,
      })
      return Response.json({
        ok: true,
        ...resultado,
        mensagem: `Folha quitada: ${resultado.itens} item(ns), líquido ${resultado.liquido.toFixed(2)}.`,
      })
    }

    if (corpo.acao === 'lancar' || !corpo.acao) {
      if (!corpo.funcionarioId || !corpo.tipo || !corpo.data || corpo.valor == null) {
        return Response.json(
          { ok: false, erro: 'Informe funcionarioId, tipo, data e valor.' },
          { status: 400 },
        )
      }
      const tipo = String(corpo.tipo).toUpperCase() as
        | 'SALARIO_CLT'
        | 'COMISSAO_AVULSA'
        | 'DIARIA'
        | 'ADIANTAMENTO_VALE'
        | 'OUTRO'
      const item = await lancarItemFolhaManual({
        contaId: gate.contaId,
        funcionarioId: corpo.funcionarioId,
        motoristaId: corpo.motoristaId,
        tipo,
        descricao: corpo.descricao || '',
        data: corpo.data,
        valor: Number(corpo.valor) || 0,
        id: corpo.id,
      })
      return Response.json({ ok: true, item })
    }

    return Response.json({ ok: false, erro: 'Ação desconhecida.' }, { status: 400 })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha na folha.'
    return Response.json({ ok: false, erro: mensagem }, { status: 400 })
  }
}
