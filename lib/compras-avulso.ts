import { prisma } from '@/lib/db'
import { idCentroPorCodigo } from '@/lib/centros-custo'
import { CAT_FIN_FAZENDA, statusFinanceiroDaDecisao } from '@/lib/compras-nfe-recebida'
import { dataCalendarioOuAgora, hojeInputDate } from '@/lib/plantio'
import { upsertDespesaTransporte } from '@/lib/persistencia-transportes'

function idNovo() {
  return crypto.randomUUID()
}

const ORIGEM_AVULSO_FAZENDA = 'COMPRA_AVULSO_FAZENDA'
const MARCA_AVULSO = 'AVULSO-COMPRAS'

/** Lançamento avulso sem NF-e → estoque + pedido + contas a pagar (custo fazenda). */
export async function processarAvulsoFazenda(input: {
  contaId: string
  data?: string
  descricao: string
  quantidade?: number
  valorUnitario?: number
  valorTotal?: number
  unidade?: string
  categoriaItem?: string
  ncm?: string
  itemEstoqueId?: string | null
  criarItem?: boolean
  nomeItem?: string
  dataVencimento?: string
  statusPagamento?: string | null
}) {
  const contaId = String(input.contaId || '').trim()
  if (!contaId) throw new Error('contaId é obrigatório para lançamento avulso.')
  const descricao = String(input.descricao || '').trim()
  if (!descricao) throw new Error('Informe a descrição do serviço/compra.')
  const qtd = Number(input.quantidade) > 0 ? Number(input.quantidade) : 1
  const valorUnitario =
    input.valorUnitario != null && Number(input.valorUnitario) > 0
      ? Number(input.valorUnitario)
      : input.valorTotal != null
        ? Number(input.valorTotal) / qtd
        : 0
  const valorTotal =
    input.valorTotal != null && Number(input.valorTotal) > 0
      ? Number(input.valorTotal)
      : qtd * valorUnitario
  if (valorTotal <= 0) throw new Error('Informe o valor da compra/serviço.')
  const fin = statusFinanceiroDaDecisao(input.statusPagamento)
  const centroCustoId = await idCentroPorCodigo(contaId, 'PLANTIO_SEMENTES')

  return prisma.$transaction(async (tx) => {
    let itemId = input.itemEstoqueId || null
    if (itemId) {
      const existente = await tx.itemEstoque.findFirst({ where: { id: itemId, contaId } })
      if (!existente) throw new Error('Item de estoque não pertence a esta conta/fazenda.')
    }
    if (!itemId && input.criarItem !== false) {
      itemId = idNovo()
      await tx.itemEstoque.create({
        data: {
          id: itemId,
          nome: (input.nomeItem || descricao).trim(),
          categoria: input.categoriaItem || 'INSUMO',
          ncm: input.ncm || '',
          unidadeMedida: input.unidade || 'UN',
          quantidade: 0,
          custoMedio: 0,
          contaId,
        },
      })
    }
    if (!itemId) throw new Error('Vincule ou crie um item de estoque.')

    const estoque = await tx.itemEstoque.findFirst({ where: { id: itemId, contaId } })
    if (!estoque) throw new Error('Item de estoque não encontrado.')

    const novoSaldo = estoque.quantidade + qtd
    const custoMedio =
      valorUnitario > 0 && novoSaldo > 0
        ? (estoque.quantidade * estoque.custoMedio + qtd * valorUnitario) / novoSaldo
        : estoque.custoMedio

    await tx.movimentacaoEstoque.create({
      data: {
        id: idNovo(),
        itemId,
        tipo: 'ENTRADA',
        quantidade: qtd,
        valorUnitario,
        origem: 'COMPRA_AVULSO',
      },
    })
    await tx.itemEstoque.update({
      where: { id: itemId },
      data: { quantidade: novoSaldo, custoMedio },
    })

    const pedidoId = idNovo()
    await tx.pedidoCompra.create({
      data: {
        id: pedidoId,
        dataPedido: dataCalendarioOuAgora(input.data),
        valorTotal,
        status: 'RECEBIDO',
        chaveAcessoNfe: null,
        notaFiscalId: null,
        contaId,
        itens: {
          create: [
            {
              id: idNovo(),
              descricao,
              quantidade: qtd,
              valorUnitario,
              ncm: input.ncm || '',
            },
          ],
        },
      },
    })

    const dataVencimento = dataCalendarioOuAgora(input.dataVencimento || input.data)
    await tx.lancamentoFinanceiro.create({
      data: {
        id: idNovo(),
        descricao: `Avulso fazenda — ${descricao}`,
        tipo: 'PAGAR',
        categoria: CAT_FIN_FAZENDA,
        valor: valorTotal,
        dataVencimento,
        dataPagamento: fin.status === 'PAGO' ? dataVencimento : null,
        status: fin.status,
        origemTipo: ORIGEM_AVULSO_FAZENDA,
        origemId: pedidoId,
        centroCustoId,
        contaId,
      },
    })

    return { pedidoId, itemEstoqueId: itemId, valorTotal, statusPagamento: fin.statusPagamento }
  })
}

/** Lançamento avulso sem NF-e → DespesaTransporte (+ sync) + título frota. */
export async function processarAvulsoTransporte(input: {
  contaId: string
  data?: string
  detalheDespesa: string
  veiculoPlaca: string
  categoria: string
  tipoManutencao?: string | null
  quantidade?: number
  valor: number
  valorLitro?: number | null
  hodometroKm?: number | null
  codigoViagem?: string | null
  tanqueCheio?: boolean
  statusPagamento?: string | null
  comprovante?: string | string[] | null
  reciboArquivo?: string | string[] | null
  ordemServicoArquivo?: string | string[] | null
  reciboNf?: string | null
}) {
  const contaId = String(input.contaId || '').trim()
  if (!contaId) throw new Error('contaId é obrigatório para lançamento avulso.')
  const detalhe = String(input.detalheDespesa || '').trim()
  if (!detalhe) throw new Error('Informe o detalhe da despesa.')
  if (!input.veiculoPlaca?.trim()) throw new Error('Informe a placa.')
  if (!(Number(input.valor) > 0)) throw new Error('Informe o valor.')
  const fin = statusFinanceiroDaDecisao(input.statusPagamento)
  const dataVencimento = dataCalendarioOuAgora(input.data)

  const despesa = await upsertDespesaTransporte({
    contaId,
    data: input.data || hojeInputDate(),
    detalheDespesa: detalhe,
    qtd: input.quantidade ?? 1,
    valor: Number(input.valor),
    valorLitro: input.valorLitro ?? null,
    hodometroKm: input.hodometroKm ?? null,
    veiculoPlaca: input.veiculoPlaca,
    categoria: input.categoria,
    tipoManutencao: input.tipoManutencao || null,
    codigoViagem: input.codigoViagem || null,
    comprovante: input.comprovante || null,
    reciboArquivo: input.reciboArquivo || null,
    ordemServicoArquivo: input.ordemServicoArquivo || null,
    reciboNf: input.reciboNf?.trim() || MARCA_AVULSO,
    fechado: fin.fechado,
    tanqueCheio: input.tanqueCheio !== false,
    omitirFinanceiro: false,
  })

  // Padroniza categoria financeira do sync combustível (ou cria se não houve)
  const centroCustoId = await idCentroPorCodigo(contaId, 'FROTA')
  const existente = await prisma.lancamentoFinanceiro.findUnique({
    where: {
      contaId_origemTipo_origemId: {
        contaId,
        origemTipo: 'DESPESA_TRANSPORTE',
        origemId: despesa.id,
      },
    },
  })
  if (existente) {
    await prisma.lancamentoFinanceiro.update({
      where: { id: existente.id },
      data: {
        categoria: 'CUSTO_FROTA',
        status: fin.status,
        dataPagamento: fin.status === 'PAGO' ? dataVencimento : null,
        centroCustoId,
        contaId,
      },
    })
  } else {
    await prisma.lancamentoFinanceiro.create({
      data: {
        id: idNovo(),
        descricao: `Avulso frota — ${detalhe}`,
        tipo: 'PAGAR',
        categoria: 'CUSTO_FROTA',
        valor: Number(input.valor),
        dataVencimento,
        dataPagamento: fin.status === 'PAGO' ? dataVencimento : null,
        status: fin.status,
        origemTipo: 'DESPESA_TRANSPORTE',
        origemId: despesa.id,
        centroCustoId,
        contaId,
      },
    })
  }

  return { despesaId: despesa.id, valor: Number(input.valor), statusPagamento: fin.statusPagamento }
}

export async function listarNfeRecebidasPrisma(contaId: string) {
  const rows = await prisma.nfeRecebida.findMany({
    where: {
      contaId,
      NOT: { statusProcessamento: 'IGNORADA_PESSOAL' },
    },
    orderBy: { dataEmissao: 'desc' },
    select: {
      id: true,
      chaveAcesso: true,
      numeroNota: true,
      serie: true,
      dataEmissao: true,
      valorTotal: true,
      statusProcessamento: true,
      produtorId: true,
      updatedAt: true,
      nomeEmitente: true,
      payloadXml: true,
    },
  })
  return rows.map((r) => ({
    id: r.id,
    chaveAcesso: r.chaveAcesso,
    numeroNota: r.numeroNota,
    serie: r.serie,
    dataEmissao: r.dataEmissao,
    total: r.valorTotal,
    statusProcessamento: r.statusProcessamento,
    produtorId: r.produtorId,
    updatedAt: r.updatedAt,
    nomeEmitente: r.nomeEmitente,
    temXml: Boolean(r.payloadXml?.trim()),
  }))
}

export async function listarPedidosAvulsos(contaId: string) {
  return prisma.pedidoCompra.findMany({
    where: {
      contaId,
      OR: [{ chaveAcessoNfe: null }, { chaveAcessoNfe: '' }],
    },
    orderBy: { dataPedido: 'desc' },
    include: { itens: true },
    take: 50,
  })
}
