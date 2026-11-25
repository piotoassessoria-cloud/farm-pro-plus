import { prisma } from '@/lib/db'
import { idCentroPorCodigo } from '@/lib/centros-custo'
import { dataCalendarioOuAgora, hojeInputDate } from '@/lib/plantio'

export const ORIGEM_FOLHA_CLT = 'FOLHA_CLT'
export const CAT_FOLHA_PAGAMENTO = 'FOLHA_PAGAMENTO'

function idNovo() {
  return crypto.randomUUID()
}

/** Competência YYYY-MM; vencimento no último dia do mês. */
export function vencimentoCompetencia(competencia: string) {
  const m = /^(\d{4})-(\d{2})$/.exec(competencia.trim())
  if (!m) throw new Error('Informe a competência no formato AAAA-MM.')
  const y = Number(m[1])
  const mes = Number(m[2])
  if (mes < 1 || mes > 12) throw new Error('Mês inválido na competência.')
  return new Date(y, mes, 0, 12, 0, 0, 0)
}

export async function fecharFolhaClt(competencia?: string, contaId?: string) {
  const comp = (competencia || hojeInputDate().slice(0, 7)).trim()
  const dataVencimento = vencimentoCompetencia(comp)
  const funcionarios = await prisma.funcionario.findMany({
    where: {
      tipoContrato: 'CLT',
      salarioFixo: { gt: 0 },
      ...(contaId ? { contaId } : {}),
    },
    orderBy: { nome: 'asc' },
  })
  if (!funcionarios.length) {
    return {
      competencia: comp,
      criados: 0,
      atualizados: 0,
      total: 0,
      itens: [] as Array<{ funcionarioId: string; nome: string; valor: number; lancamentoId: string }>,
    }
  }

  let criados = 0
  let atualizados = 0
  const itens: Array<{ funcionarioId: string; nome: string; valor: number; lancamentoId: string }> = []

  for (const f of funcionarios) {
    const valor = Number(f.salarioFixo) || 0
    if (valor <= 0) continue
    const origemId = `${f.id}:${comp}`
    const contaId = f.contaId || 'default'
    const centroCustoId =
      f.centroCustoId ||
      (await idCentroPorCodigo(contaId, f.cargo === 'MOTORISTA' ? 'FROTA' : 'MAO_OBRA_ADMIN'))
    const existente = await prisma.lancamentoFinanceiro.findUnique({
      where: { origemTipo_origemId: { origemTipo: ORIGEM_FOLHA_CLT, origemId } },
    })
    const descricao = `Folha CLT ${comp} — ${f.nome}`
    const row = await prisma.lancamentoFinanceiro.upsert({
      where: { origemTipo_origemId: { origemTipo: ORIGEM_FOLHA_CLT, origemId } },
      create: {
        id: idNovo(),
        descricao,
        tipo: 'PAGAR',
        categoria: CAT_FOLHA_PAGAMENTO,
        valor,
        dataVencimento: dataCalendarioOuAgora(dataVencimento),
        status: 'PENDENTE',
        origemTipo: ORIGEM_FOLHA_CLT,
        origemId,
        centroCustoId,
        contaId,
      },
      update: {
        descricao,
        valor,
        categoria: CAT_FOLHA_PAGAMENTO,
        tipo: 'PAGAR',
        dataVencimento: dataCalendarioOuAgora(dataVencimento),
        status: existente?.status === 'PAGO' ? 'PAGO' : 'PENDENTE',
        centroCustoId,
        contaId,
      },
    })
    if (existente) atualizados += 1
    else criados += 1
    itens.push({
      funcionarioId: f.id,
      nome: f.nome,
      valor,
      lancamentoId: row.id,
    })
  }

  return {
    competencia: comp,
    criados,
    atualizados,
    total: itens.reduce((s, i) => s + i.valor, 0),
    itens,
  }
}
