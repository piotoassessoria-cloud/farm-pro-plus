import { prisma } from '@/lib/db'
import { idCentroPorCodigo } from '@/lib/centros-custo'
import { ORIGEM, deletePorOrigem, upsertPorOrigem } from '@/lib/lancamentos-sync'
import { dataCalendarioLocal, dataCalendarioOuAgora } from '@/lib/plantio'

function idNovo() {
  return crypto.randomUUID()
}

// ——— Plantio / Safras ———

export async function listarSafras(contaId = 'default') {
  return prisma.safra.findMany({
    where: { contaId },
    orderBy: { dataInicio: 'desc' },
    include: { talhoes: true, operacoes: true },
  })
}

export async function upsertSafra(dado: {
  id?: string
  contaId?: string
  nome: string
  cultura: string
  dataInicio: string | Date
  dataFim?: string | Date | null
  status?: string
}) {
  const id = dado.id || idNovo()
  const contaId = dado.contaId || 'default'
  if (dado.id) {
    const existente = await prisma.safra.findFirst({
      where: { id: dado.id, contaId },
      select: { id: true },
    })
    if (!existente) throw new Error('Safra não encontrada nesta conta.')
  }
  const data = {
    nome: dado.nome,
    cultura: dado.cultura,
    dataInicio: dataCalendarioOuAgora(dado.dataInicio),
    dataFim: dado.dataFim ? dataCalendarioLocal(dado.dataFim) : null,
    status: dado.status || 'EM_ANDAMENTO',
    contaId,
  }
  return prisma.safra.upsert({
    where: { id },
    create: { id, ...data },
    update: {
      nome: data.nome,
      cultura: data.cultura,
      dataInicio: data.dataInicio,
      dataFim: data.dataFim,
      status: data.status,
      // não reescreve contaId no update (evita hijack entre contas)
    },
  })
}

export async function listarTalhoes(contaId = 'default') {
  return prisma.talhao.findMany({
    where: { safra: { contaId } },
    orderBy: { nome: 'asc' },
    include: { propriedade: true, safra: true },
  })
}

export async function upsertTalhao(dado: {
  id?: string
  nome: string
  areaHectares: number
  propriedadeId: string
  safraId: string
}) {
  const id = dado.id || idNovo()
  const data = {
    nome: dado.nome,
    areaHectares: Number(dado.areaHectares) || 0,
    propriedadeId: dado.propriedadeId,
    safraId: dado.safraId,
  }
  return prisma.talhao.upsert({
    where: { id },
    create: { id, ...data },
    update: data,
  })
}

export async function listarOperacoes(filtros?: {
  contaId?: string
  safraId?: string
  talhaoId?: string
  tipoOperacao?: string
}) {
  const contaId = filtros?.contaId || 'default'
  return prisma.registroOperacao.findMany({
    where: {
      safra: { contaId },
      ...(filtros?.safraId ? { safraId: filtros.safraId } : {}),
      ...(filtros?.talhaoId ? { talhaoId: filtros.talhaoId } : {}),
      ...(filtros?.tipoOperacao ? { tipoOperacao: filtros.tipoOperacao } : {}),
    },
    orderBy: { dataOperacao: 'desc' },
    include: {
      safra: true,
      talhao: { include: { propriedade: true } },
      insumosUsados: { include: { item: true } },
    },
  })
}

export async function upsertOperacao(dado: {
  id?: string
  safraId: string
  talhaoId: string
  tipoOperacao: string
  dataOperacao: string | Date
  observacao?: string | null
}) {
  const id = dado.id || idNovo()
  const data = {
    safraId: dado.safraId,
    talhaoId: dado.talhaoId,
    tipoOperacao: dado.tipoOperacao,
    dataOperacao: dataCalendarioOuAgora(dado.dataOperacao),
    observacao: dado.observacao || null,
  }
  return prisma.registroOperacao.upsert({
    where: { id },
    create: { id, ...data },
    update: data,
  })
}

export async function excluirTalhao(id: string) {
  const ops = await prisma.registroOperacao.findMany({ where: { talhaoId: id }, select: { id: true } })
  const { excluirOperacoesComEstorno } = await import('@/lib/plantio-estoque')
  await excluirOperacoesComEstorno(ops.map((item) => item.id))
  await prisma.talhao.delete({ where: { id } })
}

export {
  registrarOperacaoComBaixa,
  atualizarOperacaoComBaixa,
  registrarColheita,
  excluirOperacao,
  apurarSafra,
  apurarSafrasConta,
  SaldoInsuficienteError,
} from '@/lib/plantio-estoque'
export type {
  InsumoOperacaoInput,
  ApuracaoSafraDto,
  ApuracaoTalhaoDto,
} from '@/lib/plantio-estoque'

export async function metricasPlantio(contaId = 'default') {
  const [safras, talhoes, operacoes, saidas] = await Promise.all([
    prisma.safra.findMany({
      where: { contaId },
      include: { talhoes: true, operacoes: true },
    }),
    prisma.talhao.findMany({ where: { safra: { contaId } } }),
    prisma.registroOperacao.findMany({ where: { safra: { contaId } } }),
    prisma.movimentacaoEstoque.findMany({
      where: {
        tipo: 'SAIDA',
        origem: 'APLICACAO_CAMPO',
        item: { contaId },
      },
    }),
  ])
  const agora = new Date()
  const inicioMes = new Date(agora.getFullYear(), agora.getMonth(), 1)
  const fimMes = new Date(agora.getFullYear(), agora.getMonth() + 1, 0, 23, 59, 59, 999)
  return {
    safrasAtivas: safras.filter((item) => item.status !== 'CONCLUIDA').length,
    areaTotalHa: talhoes.reduce((soma, item) => soma + (item.areaHectares || 0), 0),
    operacoesNoMes: operacoes.filter((item) => {
      const data = new Date(item.dataOperacao)
      return data >= inicioMes && data <= fimMes
    }).length,
    custoInsumos: saidas.reduce((soma, item) => soma + item.quantidade * item.valorUnitario, 0),
  }
}

// ——— Estoque ———

export async function listarItensEstoque(contaId = 'default') {
  return prisma.itemEstoque.findMany({ where: { contaId }, orderBy: { nome: 'asc' } })
}

export async function upsertItemEstoque(dado: {
  id?: string
  contaId?: string
  nome: string
  categoria: string
  ncm?: string | null
  unidadeMedida?: string
  quantidade?: number
  custoMedio?: number
}) {
  const id = dado.id || idNovo()
  const contaId = dado.contaId || 'default'
  const data = {
    nome: dado.nome,
    categoria: dado.categoria,
    ncm: dado.ncm || '',
    unidadeMedida: dado.unidadeMedida || 'KG',
    quantidade: Number(dado.quantidade) || 0,
    custoMedio: Number(dado.custoMedio) || 0,
    contaId,
  }
  return prisma.itemEstoque.upsert({
    where: { id },
    create: { id, ...data },
    update: data,
  })
}

export async function excluirItemEstoque(id: string, contaId?: string) {
  const conta = String(contaId || '').trim()
  const existente = await prisma.itemEstoque.findFirst({
    where: conta ? { id, contaId: conta } : { id },
    select: { id: true },
  })
  if (!existente) throw new Error('Item de estoque não encontrado nesta conta.')
  await prisma.$transaction(async (tx) => {
    await tx.movimentacaoEstoque.deleteMany({ where: { itemId: id } })
    await tx.itemEstoque.delete({ where: { id } })
  })
}

export async function excluirSafra(id: string) {
  const ops = await prisma.registroOperacao.findMany({ where: { safraId: id }, select: { id: true } })
  const { excluirOperacoesComEstorno } = await import('@/lib/plantio-estoque')
  await excluirOperacoesComEstorno(ops.map((item) => item.id))
  await prisma.talhao.deleteMany({ where: { safraId: id } })
  await prisma.safra.delete({ where: { id } })
}

export async function listarMovimentacoesEstoque(contaId?: string) {
  return prisma.movimentacaoEstoque.findMany({
    where: contaId
      ? {
          OR: [{ contaId }, { item: { contaId } }],
        }
      : undefined,
    orderBy: { createdAt: 'desc' },
    include: { item: true },
  })
}

export async function criarMovimentacaoEstoque(dado: {
  id?: string
  itemId: string
  tipo: string
  quantidade: number
  valorUnitario?: number
  origem: string
  registroOperacaoId?: string | null
  contaId?: string | null
  safraId?: string | null
  talhaoId?: string | null
}) {
  const id = dado.id || idNovo()
  const qtd = Number(dado.quantidade) || 0
  const tipo = dado.tipo
  return prisma.$transaction(async (tx) => {
    const itemPre = await tx.itemEstoque.findUnique({ where: { id: dado.itemId } })
    if (!itemPre) throw new Error('Item de estoque não encontrado.')
    if (dado.contaId && itemPre.contaId !== dado.contaId) {
      throw new Error('Item não pertence à fazenda ativa.')
    }
    const mov = await tx.movimentacaoEstoque.create({
      data: {
        id,
        itemId: dado.itemId,
        tipo,
        quantidade: qtd,
        valorUnitario: Number(dado.valorUnitario) || 0,
        origem: dado.origem,
        registroOperacaoId: dado.registroOperacaoId || null,
        contaId: dado.contaId || itemPre.contaId,
        safraId: dado.safraId || null,
        talhaoId: dado.talhaoId || null,
      },
    })
    const item = itemPre
    if (item) {
      const valorUnitario = Number(dado.valorUnitario) || 0
      if (tipo === 'ENTRADA') {
        const novoSaldo = item.quantidade + qtd
        const custoMedio =
          valorUnitario > 0 && novoSaldo > 0
            ? (item.quantidade * item.custoMedio + qtd * valorUnitario) / novoSaldo
            : item.custoMedio
        await tx.itemEstoque.update({
          where: { id: dado.itemId },
          data: { quantidade: novoSaldo, custoMedio },
        })
      } else if (tipo === 'SAIDA') {
        if (item.quantidade + 1e-9 < qtd) {
          throw new Error(
            `Saldo insuficiente de ${item.nome}: ${item.quantidade} disponível, ${qtd} solicitado.`,
          )
        }
        await tx.itemEstoque.update({
          where: { id: dado.itemId },
          data: { quantidade: Math.max(0, item.quantidade - qtd) },
        })
      }
    }
    return mov
  })
}

// ——— Financeiro ———

export async function listarLancamentos(contaId = 'default') {
  return prisma.lancamentoFinanceiro.findMany({
    where: { contaId },
    orderBy: { dataVencimento: 'desc' },
    include: {
      cliente: true,
      produtor: true,
      centroCusto: { select: { id: true, nome: true, codigo: true, tipo: true } },
    },
  })
}

export async function upsertLancamento(dado: {
  id?: string
  descricao: string
  tipo: string
  categoria: string
  valor: number
  dataVencimento: string | Date
  dataPagamento?: string | Date | null
  status?: string
  clienteId?: string | null
  produtorId?: string | null
  centroCustoId?: string | null
  contaId?: string
}) {
  const id = dado.id || idNovo()
  const contaId = dado.contaId || 'default'
  if (dado.id) {
    const existente = await prisma.lancamentoFinanceiro.findFirst({
      where: { id: dado.id, contaId },
      select: { id: true },
    })
    if (!existente) throw new Error('Lançamento não encontrado nesta conta.')
  }
  const statusRaw = String(dado.status || 'PENDENTE').toUpperCase()
  // RECEBIDO (UI de contas a receber) grava como PAGO
  const status =
    statusRaw === 'RECEBIDO' || statusRaw === 'PAGO'
      ? 'PAGO'
      : statusRaw === 'CANCELADO'
        ? 'CANCELADO'
        : 'PENDENTE'
  const data = {
    descricao: dado.descricao,
    tipo: dado.tipo,
    categoria: dado.categoria,
    valor: Number(dado.valor) || 0,
    dataVencimento: dataCalendarioOuAgora(dado.dataVencimento),
    dataPagamento:
      status === 'PAGO'
        ? dado.dataPagamento
          ? dataCalendarioOuAgora(dado.dataPagamento)
          : new Date()
        : null,
    status,
    clienteId: dado.clienteId || null,
    produtorId: dado.produtorId || null,
    centroCustoId: dado.centroCustoId || null,
    contaId,
  }
  return prisma.lancamentoFinanceiro.upsert({
    where: { id },
    create: { id, ...data },
    update: data,
  })
}

export async function excluirLancamento(id: string, contaId: string) {
  const conta = String(contaId || '').trim()
  if (!conta) throw new Error('contaId obrigatório.')
  const existente = await prisma.lancamentoFinanceiro.findFirst({
    where: { id, contaId: conta },
    select: { id: true },
  })
  if (!existente) throw new Error('Lançamento não encontrado nesta conta.')
  await prisma.lancamentoFinanceiro.delete({ where: { id } })
}

export async function metricasFinanceiro(contaId = 'default') {
  const lancamentos = await prisma.lancamentoFinanceiro.findMany({ where: { contaId } })
  const hoje = new Date()
  hoje.setHours(0, 0, 0, 0)
  let aPagar = 0
  let aReceber = 0
  let pagos = 0
  let recebidos = 0
  let vencidos = 0
  let pagosMes = 0
  const inicioMes = new Date(hoje.getFullYear(), hoje.getMonth(), 1)
  for (const item of lancamentos) {
    if (item.status === 'CANCELADO') continue
    if (item.status === 'PENDENTE') {
      if (item.tipo === 'PAGAR') aPagar += item.valor
      if (item.tipo === 'RECEBER') aReceber += item.valor
      if (new Date(item.dataVencimento) < hoje) vencidos += item.valor
    }
    if (item.status === 'PAGO') {
      if (item.tipo === 'PAGAR') pagos += item.valor
      if (item.tipo === 'RECEBER') recebidos += item.valor
      if (item.dataPagamento && new Date(item.dataPagamento) >= inicioMes) {
        pagosMes += item.tipo === 'RECEBER' ? item.valor : -item.valor
      }
    }
  }
  return {
    aPagar,
    aReceber,
    pagos,
    recebidos,
    vencidos,
    saldoProjetado: aReceber - aPagar,
    fluxoMes: pagosMes,
  }
}

// ——— RH ———

export async function listarFuncionarios(contaId = 'default') {
  return prisma.funcionario.findMany({
    where: { contaId },
    orderBy: { nome: 'asc' },
  })
}

export async function upsertFuncionario(dado: {
  id?: string
  contaId?: string
  nome: string
  cpf?: string
  cargo: string
  tipoContrato: string
  valorDiaria?: number | null
  salarioFixo?: number | null
  tipoRemuneracao?: string | null
  percentualComissao?: number | null
  baseComissao?: string | null
  centroCustoId?: string | null
  safraId?: string | null
}) {
  const nome = String(dado.nome || '').trim()
  if (!nome) throw new Error('Informe o nome do funcionário.')
  if (!dado.cargo?.trim()) throw new Error('Informe o cargo.')
  if (!dado.tipoContrato?.trim()) throw new Error('Informe o tipo de contrato.')
  const id = dado.id || idNovo()
  const contaId = dado.contaId || 'default'
  const cargo = String(dado.cargo).trim().toUpperCase()
  let centroCustoId = dado.centroCustoId || null
  if (!centroCustoId) {
    const codigo = cargo === 'MOTORISTA' ? 'FROTA' : 'MAO_OBRA_ADMIN'
    centroCustoId = await idCentroPorCodigo(contaId, codigo)
  }
  const cpf = String(dado.cpf || '').replace(/\D/g, '')
  const tipoRemuneracao = String(
    dado.tipoRemuneracao ||
      (cargo === 'MOTORISTA' ? 'COMISSAO_FRETE' : dado.tipoContrato === 'DIARISTA' ? 'DIARISTA' : 'FIXO_CLT'),
  ).toUpperCase()
  const percentualComissao = Number(dado.percentualComissao) || 0
  const baseComissao =
    String(dado.baseComissao || 'FRETE_BRUTO').toUpperCase() === 'FRETE_LIQUIDO'
      ? 'FRETE_LIQUIDO'
      : 'FRETE_BRUTO'
  const remun = {
    tipoRemuneracao,
    percentualComissao,
    baseComissao,
  }
  if (dado.id) {
    const existente = await prisma.funcionario.findFirst({
      where: { id: dado.id, contaId },
      select: { id: true },
    })
    if (!existente) throw new Error('Funcionário não encontrado nesta conta.')
  } else if (cpf) {
    const porCpf = await prisma.funcionario.findUnique({
      where: { contaId_cpf: { contaId, cpf } },
    })
    if (porCpf) {
      const atualizado = await prisma.funcionario.update({
        where: { id: porCpf.id },
        data: {
          nome,
          cargo,
          tipoContrato: String(dado.tipoContrato).trim(),
          valorDiaria: Number(dado.valorDiaria) || 0,
          salarioFixo: Number(dado.salarioFixo) || 0,
          ...remun,
          centroCustoId,
          safraId: dado.safraId || null,
        },
      })
      const { sincronizarFuncionarioMotorista } = await import('@/lib/rh-folha-motorista')
      await sincronizarFuncionarioMotorista({
        contaId,
        funcionarioId: atualizado.id,
        nome: atualizado.nome,
        cpf: atualizado.cpf,
        cargo: atualizado.cargo,
        tipoRemuneracao: atualizado.tipoRemuneracao,
        salarioFixo: atualizado.salarioFixo,
        percentualComissao: atualizado.percentualComissao,
        baseComissao: atualizado.baseComissao,
      })
      return atualizado
    }
  }
  const data = {
    nome,
    cpf,
    cargo,
    tipoContrato: String(dado.tipoContrato).trim(),
    valorDiaria: Number(dado.valorDiaria) || 0,
    salarioFixo: Number(dado.salarioFixo) || 0,
    ...remun,
    centroCustoId,
    safraId: dado.safraId || null,
    contaId,
  }
  const funcionario = await prisma.funcionario.upsert({
    where: { id },
    create: { id, ...data },
    update: {
      nome: data.nome,
      cpf: data.cpf,
      cargo: data.cargo,
      tipoContrato: data.tipoContrato,
      valorDiaria: data.valorDiaria,
      salarioFixo: data.salarioFixo,
      tipoRemuneracao: data.tipoRemuneracao,
      percentualComissao: data.percentualComissao,
      baseComissao: data.baseComissao,
      centroCustoId: data.centroCustoId,
      safraId: data.safraId,
    },
  })
  const { sincronizarFuncionarioMotorista } = await import('@/lib/rh-folha-motorista')
  await sincronizarFuncionarioMotorista({
    contaId,
    funcionarioId: funcionario.id,
    nome: funcionario.nome,
    cpf: funcionario.cpf,
    cargo: funcionario.cargo,
    tipoRemuneracao: funcionario.tipoRemuneracao,
    salarioFixo: funcionario.salarioFixo,
    percentualComissao: funcionario.percentualComissao,
    baseComissao: funcionario.baseComissao,
  })
  return funcionario
}

export async function excluirFuncionario(id: string, contaId?: string) {
  const where = contaId ? { id, contaId } : { id }
  const existente = await prisma.funcionario.findFirst({
    where,
    select: { id: true, contaId: true },
  })
  if (!existente) throw new Error('Funcionário não encontrado nesta conta.')
  const conta = contaId || existente.contaId || 'default'
  const apontamentos = await prisma.apontamentoDiaria.findMany({
    where: { funcionarioId: id },
    select: { id: true },
  })
  return prisma.$transaction(async (tx) => {
    if (apontamentos.length) {
      for (const a of apontamentos) {
        await deletePorOrigem(
          {
            contaId: conta,
            origemTipo: ORIGEM.APONTAMENTO_RH,
            origemId: a.id,
          },
          tx,
        )
      }
    }
    return tx.funcionario.delete({ where: { id } })
  })
}

export async function listarApontamentos(contaId?: string) {
  return prisma.apontamentoDiaria.findMany({
    where: contaId ? { funcionario: { contaId } } : undefined,
    orderBy: { data: 'desc' },
    include: { funcionario: { select: { id: true, nome: true, cargo: true } } },
  })
}

export async function upsertApontamento(dado: {
  id?: string
  contaId?: string
  funcionarioId: string
  data: string | Date
  descricaoTarefa: string
  valorPago: number
  statusPagamento?: string
  centroCustoId?: string | null
  safraId?: string | null
}) {
  if (!dado.funcionarioId) throw new Error('Selecione o funcionário.')
  const descricaoTarefa = String(dado.descricaoTarefa || '').trim()
  if (!descricaoTarefa) throw new Error('Informe a tarefa / descrição.')
  const valorPago = Number(dado.valorPago)
  if (!Number.isFinite(valorPago) || valorPago <= 0) {
    throw new Error('Informe o valor da diária / pagamento.')
  }
  const statusPagamento = dado.statusPagamento === 'PAGO' ? 'PAGO' : 'PENDENTE'
  const id = dado.id || idNovo()
  const dataApont = dataCalendarioOuAgora(dado.data)

  const contaEsperada = String(dado.contaId || '').trim()
  const funcionario = await prisma.funcionario.findFirst({
    where: {
      id: dado.funcionarioId,
      ...(contaEsperada ? { contaId: contaEsperada } : {}),
    },
  })
  if (!funcionario) throw new Error('Funcionário não encontrado nesta conta.')
  const contaId = funcionario.contaId || contaEsperada
  if (!contaId) throw new Error('contaId obrigatório para apontamento.')
  const centroPadrao =
    funcionario.cargo === 'MOTORISTA'
      ? await idCentroPorCodigo(contaId, 'FROTA')
      : await idCentroPorCodigo(contaId, 'MAO_OBRA_ADMIN')
  const centroCustoId =
    dado.centroCustoId || funcionario.centroCustoId || centroPadrao
  const safraId = dado.safraId || funcionario.safraId || null

  return prisma.$transaction(async (tx) => {
    const item = await tx.apontamentoDiaria.upsert({
      where: { id },
      create: {
        id,
        funcionarioId: dado.funcionarioId,
        data: dataApont,
        descricaoTarefa,
        valorPago,
        statusPagamento,
        centroCustoId,
        safraId,
      },
      update: {
        funcionarioId: dado.funcionarioId,
        data: dataApont,
        descricaoTarefa,
        valorPago,
        statusPagamento,
        centroCustoId,
        safraId,
      },
      include: { funcionario: { select: { id: true, nome: true, cargo: true } } },
    })

    const descricaoFin = `RH — ${funcionario.nome}: ${descricaoTarefa}`
    await upsertPorOrigem(
      {
        contaId,
        origemTipo: ORIGEM.APONTAMENTO_RH,
        origemId: id,
        descricao: descricaoFin,
        tipo: 'PAGAR',
        categoria: 'MAO_DE_OBRA',
        valor: valorPago,
        dataVencimento: dataApont,
        dataPagamento: statusPagamento === 'PAGO' ? dataApont : null,
        status: statusPagamento === 'PAGO' ? 'PAGO' : 'PENDENTE',
        centroCustoId,
      },
      tx,
    )

    return item
  })
}

export async function excluirApontamento(id: string, contaId?: string) {
  return prisma.$transaction(async (tx) => {
    const existente = await tx.apontamentoDiaria.findFirst({
      where: { id, ...(contaId ? { funcionario: { contaId } } : {}) },
      select: { id: true, funcionario: { select: { contaId: true } } },
    })
    if (!existente) throw new Error('Apontamento não encontrado nesta conta.')
    const conta = contaId || existente.funcionario?.contaId || 'default'
    await deletePorOrigem(
      { contaId: conta, origemTipo: ORIGEM.APONTAMENTO_RH, origemId: id },
      tx,
    )
    return tx.apontamentoDiaria.delete({ where: { id } })
  })
}

// ——— Compras ———

export async function listarPedidosCompra(contaId = 'default') {
  return prisma.pedidoCompra.findMany({
    where: { contaId },
    orderBy: { dataPedido: 'desc' },
    include: { fornecedor: true, itens: true },
  })
}

export async function upsertPedidoCompra(dado: {
  id?: string
  contaId?: string
  fornecedorId?: string | null
  dataPedido?: string | Date
  valorTotal?: number
  status?: string
  chaveAcessoNfe?: string | null
  notaFiscalId?: string | null
  itens?: Array<{
    id?: string
    descricao: string
    quantidade: number
    valorUnitario: number
    ncm?: string | null
  }>
}) {
  const contaId = String(dado.contaId || '').trim() || 'default'
  const id = dado.id || idNovo()
  const itens = Array.isArray(dado.itens) ? dado.itens : []
  const valorTotal =
    dado.valorTotal ??
    itens.reduce((soma, item) => soma + Number(item.quantidade) * Number(item.valorUnitario), 0)
  const chaveAcessoNfe = dado.chaveAcessoNfe
    ? String(dado.chaveAcessoNfe).replace(/\D/g, '')
    : null
  const notaFiscalId = dado.notaFiscalId ? String(dado.notaFiscalId) : null

  return prisma.$transaction(async (tx) => {
    if (dado.id) {
      const existente = await tx.pedidoCompra.findFirst({ where: { id, contaId } })
      if (!existente) throw new Error('Pedido não encontrado nesta conta/fazenda.')
    }
    await tx.pedidoCompra.upsert({
      where: { id },
      create: {
        id,
        fornecedorId: dado.fornecedorId || null,
        dataPedido: dado.dataPedido ? dataCalendarioOuAgora(dado.dataPedido) : dataCalendarioOuAgora(),
        valorTotal,
        status: dado.status || 'PENDENTE',
        chaveAcessoNfe,
        notaFiscalId,
        contaId,
      },
      update: {
        fornecedorId: dado.fornecedorId || null,
        dataPedido: dado.dataPedido ? dataCalendarioOuAgora(dado.dataPedido) : undefined,
        valorTotal,
        status: dado.status || undefined,
        chaveAcessoNfe: dado.chaveAcessoNfe !== undefined ? chaveAcessoNfe : undefined,
        notaFiscalId: dado.notaFiscalId !== undefined ? notaFiscalId : undefined,
        contaId,
      },
    })
    if (itens.length) {
      await tx.itemPedido.deleteMany({ where: { pedidoId: id } })
      await tx.itemPedido.createMany({
        data: itens.map((item) => ({
          id: item.id || idNovo(),
          pedidoId: id,
          descricao: item.descricao,
          quantidade: Number(item.quantidade) || 0,
          valorUnitario: Number(item.valorUnitario) || 0,
          ncm: item.ncm || '',
        })),
      })
    }
    return tx.pedidoCompra.findUnique({
      where: { id },
      include: { fornecedor: true, itens: true },
    })
  })
}
