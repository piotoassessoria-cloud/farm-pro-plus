import type { NotaFiscalEmitida } from '@/components/nota-fiscal/types'
import type { LancamentoDto } from '@/lib/financeiro'

export const LIMITE_DECLARACAO_RURAL = 177_920
export const LIMITE_LIVRO_CAIXA = 56_000
export const LIMITE_LCDPR = 4_800_000

export type PapelRural = 'receita' | 'despesa'

export type LancamentoRural = {
  id: string
  numero: number
  serie: number
  data: string
  papel: PapelRural
  valor: number
  propriedadeId: string
  origem?: 'nota' | 'financeiro'
  descricao?: string
}

export type ApuracaoRural = {
  receita: number
  despesa: number
  resultadoLivro: number
  resultadoPresumido: number
  lancamentos: LancamentoRural[]
}

function anoEmBelem(valor: string | Date | null | undefined): number | null {
  if (!valor) return null
  const data = new Date(valor)
  if (Number.isNaN(data.getTime())) return null
  return Number(
    new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Belem', year: 'numeric' }).format(data),
  )
}

export function anoDaNota(nota: NotaFiscalEmitida): number | null {
  return anoEmBelem(nota.dataEmissao)
}

export function mesDaNota(nota: NotaFiscalEmitida): string | null {
  const data = new Date(nota.dataEmissao)
  if (Number.isNaN(data.getTime())) return null
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Belem', year: 'numeric', month: '2-digit' }).format(data)
}

/** Regime de caixa: usa data do pagamento/recebimento; fallback ao vencimento só se já estiver liquidado. */
export function anoDoLancamentoFinanceiro(
  item: Pick<LancamentoDto, 'dataPagamento' | 'dataVencimento' | 'status'>,
): number | null {
  const status = String(item.status || '').toUpperCase()
  if (status === 'PAGO' || status === 'RECEBIDO') {
    return anoEmBelem(item.dataPagamento || item.dataVencimento)
  }
  // Pendente/cancelado não entra no livro caixa
  return null
}

export function apurarAtividadeRural(notas: NotaFiscalEmitida[], ano: number): ApuracaoRural {
  const lancamentos = notas.flatMap((nota) => {
    if (nota.status !== 'AUTORIZADA' || anoDaNota(nota) !== ano) return []
    const efeito = efeitoDaNota(nota)
    if (!efeito) return []
    return [{
      id: nota.id,
      numero: nota.numeroNota,
      serie: nota.serie,
      data: nota.dataEmissao,
      papel: efeito.papel,
      valor: efeito.valor,
      propriedadeId: nota.propriedadeId,
      origem: 'nota' as const,
    }]
  })
  const receita = soma(lancamentos, 'receita')
  const despesa = soma(lancamentos, 'despesa')
  return {
    receita,
    despesa,
    resultadoLivro: receita - despesa,
    resultadoPresumido: Math.max(receita, 0) * 0.2,
    lancamentos,
  }
}

/** Lançamentos de frota/transporte — fora do LCDPR da atividade rural. */
export function ehLancamentoFrota(item: Pick<LancamentoDto, 'categoria' | 'origemTipo' | 'centroCusto'>): boolean {
  const cat = String(item.categoria || '').toUpperCase()
  const origem = String(item.origemTipo || '').toUpperCase()
  const tipoCentro = String(item.centroCusto?.tipo || '').toUpperCase()
  const codigoCentro = String(item.centroCusto?.codigo || '').toUpperCase()
  // Rateio gerencial frota → fazenda: entra na atividade rural (não isola)
  if (tipoCentro === 'FAZENDA') return false
  if (tipoCentro === 'FROTA' || codigoCentro === 'FROTA') return true
  if (cat === 'CUSTO_FROTA' || cat === 'COMBUSTIVEL' || cat === 'FRETE') return true
  if (
    origem.includes('TRANSPORTE') ||
    origem.includes('DESPESA_TRANSPORTE') ||
    origem.includes('RECEITA_FRETE') ||
    origem.includes('NFE_RECEBIDA_TRANSPORTE')
  ) {
    return true
  }
  return false
}

/** Frete próprio (uso da fazenda) — dedutível rural sem título bancário. */
export type FreteInternoRural = {
  id: string
  data: string
  valor: number
  descricao: string
}

export type ApuracaoRuralComTransporte = ApuracaoRural & {
  transporte: { receita: number; despesa: number; qtd: number }
}

/**
 * Regime de caixa da atividade rural (LCDPR):
 * - Receitas: NF-e de saída autorizadas (venda de produção)
 * - Despesas: lançamentos financeiros rurais já liquidados (PAGO)
 * - Frete próprio (fazenda): rateio gerencial dedutível
 * - Exclui: frota comercial, espelhos REGISTRO_OPERACAO (estoque/colheita)
 */
export function apurarAtividadeRuralComFinanceiro(
  notas: NotaFiscalEmitida[],
  financeiro: LancamentoDto[],
  ano: number,
  fretesInternos: FreteInternoRural[] = [],
): ApuracaoRuralComTransporte {
  const base = apurarAtividadeRural(notas, ano)
  const extras: LancamentoRural[] = []
  let receitaTransporte = 0
  let despesaTransporte = 0
  let qtdTransporte = 0
  for (const item of financeiro) {
    if (item.status === 'CANCELADO') continue
    const status = String(item.status || '').toUpperCase()
    const liquidado = status === 'PAGO' || status === 'RECEBIDO'
    const origem = String(item.origemTipo || '').toUpperCase()
    // Espelho de operação de campo / colheita: evita duplicar compra+aplicação e receita fantasma
    if (origem === 'REGISTRO_OPERACAO') continue
    const papel: PapelRural | null =
      item.tipo === 'RECEBER' ? 'receita' : item.tipo === 'PAGAR' ? 'despesa' : null
    if (!papel) continue
    const valor = Number(item.valor) || 0

    // Frota comercial: apuração separada (só liquidados, para o card isolado)
    if (ehLancamentoFrota(item)) {
      if (!liquidado || anoDoLancamentoFinanceiro(item) !== ano) continue
      qtdTransporte += 1
      if (papel === 'receita') receitaTransporte += valor
      else despesaTransporte += valor
      continue
    }

    // Atividade rural: só caixa (pago/recebido)
    if (!liquidado) continue
    if (anoDoLancamentoFinanceiro(item) !== ano) continue
    extras.push({
      id: `fin:${item.id}`,
      numero: 0,
      serie: 0,
      data: item.dataPagamento || item.dataVencimento,
      papel,
      valor,
      propriedadeId: '',
      origem: 'financeiro',
      descricao: item.descricao,
    })
  }
  for (const frete of fretesInternos) {
    if (anoEmBelem(frete.data) !== ano) continue
    const valor = Number(frete.valor) || 0
    if (valor <= 0) continue
    extras.push({
      id: `frete-interno:${frete.id}`,
      numero: 0,
      serie: 0,
      data: frete.data,
      papel: 'despesa',
      valor,
      propriedadeId: '',
      origem: 'financeiro',
      descricao: frete.descricao,
    })
  }
  const lancamentos = [...base.lancamentos, ...extras]
  const receita = soma(lancamentos, 'receita')
  const despesa = soma(lancamentos, 'despesa')
  return {
    receita,
    despesa,
    resultadoLivro: receita - despesa,
    resultadoPresumido: Math.max(receita, 0) * 0.2,
    lancamentos,
    transporte: {
      receita: receitaTransporte,
      despesa: despesaTransporte,
      qtd: qtdTransporte,
    },
  }
}

function efeitoDaNota(nota: NotaFiscalEmitida): { papel: PapelRural; valor: number } | null {
  const devolucao = nota.finalidade === 'devolucao' || nota.tipoDocumento === 'devolucao'
  const valor = Math.abs(nota.total)
  if (devolucao && nota.tipo === 'entrada') return { papel: 'receita', valor: -valor }
  if (devolucao && nota.tipo === 'saida') return { papel: 'despesa', valor: -valor }
  if (nota.tipo === 'entrada') return { papel: 'despesa', valor }
  if (nota.tipo === 'saida') return { papel: 'receita', valor }
  return null
}

function soma(lancamentos: LancamentoRural[], papel: PapelRural): number {
  return lancamentos.filter((item) => item.papel === papel).reduce((acc, item) => acc + item.valor, 0)
}
