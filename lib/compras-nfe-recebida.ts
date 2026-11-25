import { prisma } from '@/lib/db'
import { idCentroPorCodigo } from '@/lib/centros-custo'
import { lerDadosXmlNfe } from '@/lib/nfe/xml-nfe-leitura'
import { dataCalendarioOuAgora, hojeInputDate } from '@/lib/plantio'
import { excluirDespesaTransporte, upsertDespesaTransporte } from '@/lib/persistencia-transportes'
import {
  fechadoDeStatusPagamento,
  type StatusPagamentoCusto,
} from '@/lib/transportes'

/** Refino Compras → Financeiro: A pagar (PENDENTE) ou Pago. */
export function statusFinanceiroDaDecisao(statusPagamento?: string | null) {
  const pago = fechadoDeStatusPagamento(statusPagamento || 'A_PAGAR')
  return {
    status: pago ? 'PAGO' : 'PENDENTE',
    fechado: pago,
    statusPagamento: (pago ? 'PAGO' : 'A_PAGAR') as StatusPagamentoCusto,
  }
}

export const STATUS_PROC = {
  PENDENTE: 'PENDENTE',
  /** Resumo (resNFe) recebido — ciência enviada / aguardando procNFe. */
  AGUARDANDO_XML: 'AGUARDANDO_XML',
  /** XML completo disponível — pronto para triagem (Estoque/Pedido). */
  XML_COMPLETO: 'XML_COMPLETO',
  EM_REVISAO: 'EM_REVISAO',
  PROCESSADA_FAZENDA: 'PROCESSADA_FAZENDA',
  PROCESSADA_TRANSPORTE: 'PROCESSADA_TRANSPORTE',
  IGNORADA_PESSOAL: 'IGNORADA_PESSOAL',
} as const

export type StatusProcessamento = (typeof STATUS_PROC)[keyof typeof STATUS_PROC]

export function statusProcessamentoFinal(status: string | null | undefined) {
  return (
    status === STATUS_PROC.PROCESSADA_FAZENDA ||
    status === STATUS_PROC.PROCESSADA_TRANSPORTE ||
    status === STATUS_PROC.IGNORADA_PESSOAL
  )
}

/** Nota pronta para decidir fazenda/frota (XML completo). */
export function statusProntoParaTriagem(status: string | null | undefined, temXml: boolean) {
  if (!temXml) return false
  if (statusProcessamentoFinal(status)) return false
  return (
    status === STATUS_PROC.XML_COMPLETO ||
    status === STATUS_PROC.EM_REVISAO ||
    status === STATUS_PROC.PENDENTE
  )
}

export function statusAguardandoXml(status: string | null | undefined, temXml: boolean) {
  if (temXml) return false
  if (statusProcessamentoFinal(status)) return false
  return (
    status === STATUS_PROC.AGUARDANDO_XML ||
    status === STATUS_PROC.PENDENTE ||
    status === STATUS_PROC.EM_REVISAO ||
    !status
  )
}

export const CAT_FIN_FAZENDA = 'CUSTO_FAZENDA'
export const CAT_FIN_FROTA = 'CUSTO_FROTA'
/** Despesa direta da fazenda (não passa pelo estoque) — entra no painel de custos. */
export const ORIGEM_NFE_FAZENDA_DIRETA = 'NFE_RECEBIDA_FAZENDA_DIRETA'
export const ORIGEM_NFE_FAZENDA = 'NFE_RECEBIDA_FAZENDA'
export const ORIGEM_NFE_TRANSPORTE = 'NFE_RECEBIDA_TRANSPORTE'

function idNovo() {
  return crypto.randomUUID()
}

function soDigitos(valor: string) {
  return String(valor || '').replace(/\D/g, '')
}

function documentosBatem(a: string, b: string) {
  const da = soDigitos(a)
  const db = soDigitos(b)
  if (!da || !db) return false
  if (da === db) return true
  const ca = da.slice(-11)
  const cb = db.slice(-11)
  return Boolean(ca && cb && (da.endsWith(cb) || db.endsWith(ca)))
}

function iesDoProdutor(produtor: { inscricaoEstadual: string; inscricoesEstaduais: string }) {
  let extras: string[] = []
  try {
    const parsed = JSON.parse(produtor.inscricoesEstaduais || '[]') as unknown
    if (Array.isArray(parsed)) extras = parsed.map((item) => String(item || ''))
  } catch {
    extras = []
  }
  return [produtor.inscricaoEstadual, ...extras].map(soDigitos).filter(Boolean)
}

/** Resolve o produtor rural dono da NF-e recebida (id, CPF/CNPJ, IE ou único ativo) — só na conta. */
export async function resolverProdutorRecebido(dado: {
  contaId: string
  produtorId?: string | null
  documentoDestinatario?: string
  ieDestinatario?: string
  produtorNome?: string
  produtorDocumento?: string
}) {
  const contaId = dado.contaId
  const id = String(dado.produtorId || '').trim()
  if (id) {
    const porId = await prisma.produtor.findFirst({ where: { id, contaId } })
    if (porId) return porId
  }

  const ativos = await prisma.produtor.findMany({ where: { ativo: true, contaId } })
  const docDest = soDigitos(dado.documentoDestinatario || dado.produtorDocumento || '')
  if (docDest.length >= 11) {
    const porDoc = ativos.find((p) => documentosBatem(p.documento, docDest))
    if (porDoc) return porDoc
  }

  const ieDest = soDigitos(dado.ieDestinatario || '')
  if (ieDest) {
    const porIe = ativos.find((p) => iesDoProdutor(p).includes(ieDest))
    if (porIe) return porIe
  }

  if (ativos.length === 1) return ativos[0]!

  if (ativos.length === 0) {
    throw new Error('Cadastre o produtor rural antes de decidir a compra.')
  }
  throw new Error(
    'Não foi possível identificar o produtor desta NF-e. Vincule o destinatário do XML a um produtor cadastrado e tente de novo.',
  )
}

/**
 * Backfill em massa: vincula produtor nas NfeRecebida da conta sem produtorId.
 * Nunca cruza produtores de outras contas.
 */
export async function vincularProdutorEmNfeRecebidasSemVinculo(contaId: string) {
  const pendentes = await prisma.nfeRecebida.count({
    where: { contaId, produtorId: null },
  })
  if (!pendentes) return { atualizadas: 0, pendentes: 0 }

  const ativos = await prisma.produtor.findMany({ where: { ativo: true, contaId } })
  if (ativos.length === 1) {
    const r = await prisma.nfeRecebida.updateMany({
      where: { contaId, produtorId: null },
      data: { produtorId: ativos[0]!.id },
    })
    return { atualizadas: r.count, pendentes }
  }

  const rows = await prisma.nfeRecebida.findMany({
    where: { contaId, produtorId: null },
    select: { id: true, ieDestinatario: true, payloadXml: true },
  })
  let atualizadas = 0
  for (const row of rows) {
    try {
      const dados = row.payloadXml?.trim() ? lerDadosXmlNfe(row.payloadXml) : null
      const produtor = await resolverProdutorRecebido({
        contaId,
        ieDestinatario: row.ieDestinatario || dados?.destinatario.inscricaoEstadual,
        documentoDestinatario: dados?.destinatario.documento,
      })
      await prisma.nfeRecebida.update({
        where: { id: row.id },
        data: { produtorId: produtor.id },
      })
      atualizadas += 1
    } catch {
      // ambíguo / sem cadastro — deixa para o usuário vincular depois
    }
  }
  return { atualizadas, pendentes }
}

async function garantirProdutorId(dado: {
  contaId: string
  produtorId?: string
  produtorNome?: string
  produtorDocumento?: string
  /** Documento do destinatário no XML (fallback). */
  documentoXml?: string
  ieDestinatario?: string
}) {
  const resolvido = await resolverProdutorRecebido({
    contaId: dado.contaId,
    produtorId: dado.produtorId,
    documentoDestinatario: dado.documentoXml || dado.produtorDocumento,
    ieDestinatario: dado.ieDestinatario,
    produtorNome: dado.produtorNome,
    produtorDocumento: dado.produtorDocumento,
  })
  return resolvido.id
}

export async function garantirNotaRecebida(dado: {
  contaId: string
  chave: string
  xml: string
  produtorId?: string
  propriedadeId?: string
  produtorNome?: string
  produtorDocumento?: string
  ieDestinatario?: string
}) {
  const contaId = dado.contaId
  const chave = dado.chave.replace(/\D/g, '')
  if (chave.length !== 44) throw new Error('Chave de acesso inválida.')
  if (!dado.xml?.trim()) throw new Error('XML da NF-e é obrigatório.')
  const dados = lerDadosXmlNfe(dado.xml)
  if (!dados) throw new Error('XML da NF-e não reconhecido.')

  const recebida = await prisma.nfeRecebida.findUnique({
    where: { contaId_chaveAcesso: { contaId, chaveAcesso: chave } },
  })
  const produtorId = await garantirProdutorId({
    contaId,
    produtorId: dado.produtorId || recebida?.produtorId || undefined,
    produtorNome: dado.produtorNome,
    produtorDocumento: dado.produtorDocumento,
    documentoXml: dados.destinatario.documento,
    ieDestinatario: dado.ieDestinatario || recebida?.ieDestinatario || dados.destinatario.inscricaoEstadual,
  })

  if (recebida && recebida.produtorId !== produtorId) {
    await prisma.nfeRecebida.update({
      where: { id: recebida.id },
      data: { produtorId },
    })
  }

  const existente = await prisma.notaFiscal.findFirst({
    where: {
      contaId,
      OR: [{ id: chave }, { chaveAcesso: chave }],
    },
  })
  if (statusProcessamentoFinal(existente?.statusProcessamento)) {
    return { nota: existente!, dados }
  }
  const id = existente?.id || chave
  const statusAtual =
    existente?.statusProcessamento && existente.statusProcessamento !== STATUS_PROC.PENDENTE
      ? existente.statusProcessamento
      : STATUS_PROC.EM_REVISAO
  const data = {
    numeroNota: dados.numero,
    serie: dados.serie,
    chaveAcesso: chave,
    dataEmissao: (dados.dhEmi || '').slice(0, 10) || hojeInputDate(),
    produtorId,
    propriedadeId: dado.propriedadeId || existente?.propriedadeId || '',
    clienteId: existente?.clienteId || dados.emitente.documento.replace(/\D/g, '') || 'FORNECEDOR',
    status: existente?.status || 'RECEBIDA_CONTRA',
    origemNota: 'RECEBIDA_CONTRA',
    total: dados.totalNota,
    payload: dado.xml,
    statusProcessamento: statusAtual,
    contaId,
  }
  const nota = await prisma.notaFiscal.upsert({
    where: { id },
    create: { id, ...data },
    update: {
      numeroNota: data.numeroNota,
      serie: data.serie,
      chaveAcesso: data.chaveAcesso,
      dataEmissao: data.dataEmissao,
      produtorId: data.produtorId,
      propriedadeId: data.propriedadeId,
      clienteId: data.clienteId,
      status: data.status,
      origemNota: data.origemNota,
      total: data.total,
      payload: data.payload,
      statusProcessamento: statusAtual,
      contaId,
    },
  })
  await sincronizarNfeRecebidaStatus(chave, statusAtual, contaId)
  return { nota, dados }
}

async function sincronizarNfeRecebidaStatus(
  chave: string,
  statusProcessamento: string,
  contaId: string,
) {
  const c = chave.replace(/\D/g, '')
  if (c.length !== 44) return
  const row = await prisma.nfeRecebida.findUnique({
    where: { contaId_chaveAcesso: { contaId, chaveAcesso: c } },
  })
  if (!row) return
  if (statusProcessamentoFinal(row.statusProcessamento)) return
  await prisma.nfeRecebida.update({
    where: { id: row.id },
    data: {
      statusProcessamento,
      conferencia:
        statusProcessamentoFinal(statusProcessamento) || statusProcessamento === STATUS_PROC.EM_REVISAO
          ? 'conferida'
          : row.conferencia,
    },
  })
}

export async function obterNotaRecebida(idOuChave: string, contaId: string) {
  const chave = idOuChave.replace(/\D/g, '')
  const nota = await prisma.notaFiscal.findFirst({
    where: {
      contaId,
      OR: [{ id: idOuChave }, ...(chave.length === 44 ? [{ id: chave }, { chaveAcesso: chave }] : [])],
    },
  })
  if (nota) {
    const dados = nota.payload ? lerDadosXmlNfe(nota.payload) : null
    return { nota, dados }
  }

  const recebida = await prisma.nfeRecebida.findFirst({
    where: {
      contaId,
      OR: [
        { id: idOuChave },
        ...(chave.length === 44 ? [{ chaveAcesso: chave }] : []),
      ],
    },
  })
  if (!recebida?.payloadXml?.trim()) return null
  return garantirNotaRecebida({
    contaId,
    chave: recebida.chaveAcesso,
    xml: recebida.payloadXml,
    produtorId: recebida.produtorId || undefined,
    ieDestinatario: recebida.ieDestinatario || undefined,
  })
}

export type DestinoItemFazenda = 'ESTOQUE' | 'DESPESA_DIRETA'

export type ItemFazendaInput = {
  nItem: number
  descricao: string
  ncm?: string
  quantidade: number
  valorUnitario: number
  unidade?: string
  /** ESTOQUE (padrão) | DESPESA_DIRETA */
  destinoItem?: DestinoItemFazenda | string
  itemEstoqueId?: string | null
  criarItem?: boolean
  nomeItem?: string
  categoriaItem?: string
  centroCustoId?: string | null
  safraId?: string | null
  maquinaId?: string | null
}

export async function processarNfeFazenda(input: {
  notaFiscalId: string
  itens: ItemFazendaInput[]
  dataVencimento?: string
  /** Refino: A_PAGAR | PAGO — alimenta o Financeiro. */
  statusPagamento?: string | null
}) {
  const nota = await prisma.notaFiscal.findUnique({ where: { id: input.notaFiscalId } })
  if (!nota) throw new Error('Nota fiscal não encontrada.')
  if (statusProcessamentoFinal(nota.statusProcessamento)) {
    throw new Error('Esta nota já foi decidida no Compras (fazenda, frota ou pessoal).')
  }
  if (!input.itens.length) throw new Error('Informe ao menos um item.')
  const fin = statusFinanceiroDaDecisao(input.statusPagamento)
  const contaIdNota = nota.contaId || 'default'
  const centroFallback = await idCentroPorCodigo(contaIdNota, 'PLANTIO_SEMENTES')
  const centroMaquinario = await idCentroPorCodigo(contaIdNota, 'MAQUINARIO_AGRICOLA')

  const resultado = await prisma.$transaction(async (tx) => {
    const itensPedido: Array<{
      id: string
      descricao: string
      quantidade: number
      valorUnitario: number
      ncm: string
    }> = []
    let valorEstoque = 0
    let valorDireto = 0

    const pedidoExistente = await tx.pedidoCompra.findFirst({
      where: { notaFiscalId: nota.id, contaId: contaIdNota },
      select: { id: true },
    })
    if (pedidoExistente) {
      throw new Error('Esta NF-e já possui pedido de compra. Não é possível processar de novo.')
    }

    const dataVencimento = dataCalendarioOuAgora(input.dataVencimento || nota.dataEmissao)

    for (const item of input.itens) {
      const qtd = Number(item.quantidade) || 0
      const vu = Number(item.valorUnitario) || 0
      if (qtd <= 0) continue
      const valorLinha = qtd * vu
      const destinoItem =
        String(item.destinoItem || 'ESTOQUE').toUpperCase() === 'DESPESA_DIRETA'
          ? 'DESPESA_DIRETA'
          : 'ESTOQUE'

      if (destinoItem === 'DESPESA_DIRETA') {
        const centroId =
          item.centroCustoId ||
          (item.maquinaId ? centroMaquinario : null) ||
          centroFallback
        const origemId = `${nota.id}:${item.nItem}`
        const sufixoMaquina = item.maquinaId ? ` · máq. ${item.maquinaId.slice(0, 8)}` : ''
        await tx.lancamentoFinanceiro.upsert({
          where: {
            origemTipo_origemId: {
              origemTipo: ORIGEM_NFE_FAZENDA_DIRETA,
              origemId,
            },
          },
          create: {
            id: idNovo(),
            descricao: `NF-e ${nota.numeroNota} — ${item.descricao}${sufixoMaquina}`.slice(0, 180),
            tipo: 'PAGAR',
            categoria: CAT_FIN_FAZENDA,
            valor: valorLinha,
            dataVencimento,
            dataPagamento: fin.status === 'PAGO' ? dataVencimento : null,
            status: fin.status,
            produtorId: nota.produtorId || null,
            origemTipo: ORIGEM_NFE_FAZENDA_DIRETA,
            origemId,
            centroCustoId: centroId,
            contaId: contaIdNota,
          },
          update: {
            descricao: `NF-e ${nota.numeroNota} — ${item.descricao}${sufixoMaquina}`.slice(0, 180),
            valor: valorLinha,
            categoria: CAT_FIN_FAZENDA,
            dataVencimento,
            dataPagamento: fin.status === 'PAGO' ? dataVencimento : null,
            status: fin.status,
            centroCustoId: centroId,
            contaId: contaIdNota,
          },
        })
        valorDireto += valorLinha
        itensPedido.push({
          id: idNovo(),
          descricao: `[Direta] ${item.descricao}`,
          quantidade: qtd,
          valorUnitario: vu,
          ncm: item.ncm || '',
        })
        continue
      }

      let itemId = item.itemEstoqueId || null
      if (itemId) {
        const doConta = await tx.itemEstoque.findFirst({ where: { id: itemId, contaId: contaIdNota } })
        if (!doConta) throw new Error(`Item de estoque fora desta conta: ${item.descricao}`)
      }
      if (!itemId && item.criarItem !== false) {
        itemId = idNovo()
        await tx.itemEstoque.create({
          data: {
            id: itemId,
            nome: (item.nomeItem || item.descricao).trim(),
            categoria: item.categoriaItem || 'INSUMO',
            ncm: item.ncm || '',
            unidadeMedida: item.unidade || 'UN',
            quantidade: 0,
            custoMedio: 0,
            contaId: contaIdNota,
          },
        })
      }
      if (!itemId) throw new Error(`Vincule ou crie o item de estoque para: ${item.descricao}`)

      const estoque = await tx.itemEstoque.findFirst({ where: { id: itemId, contaId: contaIdNota } })
      if (!estoque) throw new Error(`Item de estoque não encontrado: ${item.descricao}`)

      const novoSaldo = estoque.quantidade + qtd
      const custoMedio =
        vu > 0 && novoSaldo > 0
          ? (estoque.quantidade * estoque.custoMedio + qtd * vu) / novoSaldo
          : estoque.custoMedio

      await tx.movimentacaoEstoque.create({
        data: {
          id: idNovo(),
          itemId,
          tipo: 'ENTRADA',
          quantidade: qtd,
          valorUnitario: vu,
          origem: 'COMPRA_XML',
          notaFiscalId: nota.id,
          contaId: contaIdNota,
          safraId: item.safraId || null,
        },
      })
      await tx.itemEstoque.update({
        where: { id: itemId },
        data: { quantidade: novoSaldo, custoMedio },
      })

      valorEstoque += valorLinha
      itensPedido.push({
        id: idNovo(),
        descricao: item.descricao,
        quantidade: qtd,
        valorUnitario: vu,
        ncm: item.ncm || '',
      })
    }

    if (!itensPedido.length) {
      throw new Error('Nenhum item com quantidade válida para processar.')
    }

    const valorTotal = valorEstoque + valorDireto || nota.total
    const dataPedido = dataCalendarioOuAgora(nota.dataEmissao)
    const pedidoId = idNovo()
    await tx.pedidoCompra.create({
      data: {
        id: pedidoId,
        dataPedido,
        valorTotal,
        status: 'RECEBIDO',
        chaveAcessoNfe: nota.chaveAcesso,
        notaFiscalId: nota.id,
        contaId: contaIdNota,
        itens: { create: itensPedido },
      },
    })

    // Compra p/ estoque — informativa no painel (não soma no custo operacional)
    if (valorEstoque > 0) {
      await tx.lancamentoFinanceiro.upsert({
        where: {
          origemTipo_origemId: { origemTipo: ORIGEM_NFE_FAZENDA, origemId: nota.id },
        },
        create: {
          id: idNovo(),
          descricao: `NF-e ${nota.numeroNota} — Compra estoque fazenda`,
          tipo: 'PAGAR',
          categoria: CAT_FIN_FAZENDA,
          valor: valorEstoque,
          dataVencimento,
          dataPagamento: fin.status === 'PAGO' ? dataVencimento : null,
          status: fin.status,
          produtorId: nota.produtorId || null,
          origemTipo: ORIGEM_NFE_FAZENDA,
          origemId: nota.id,
          centroCustoId: centroFallback,
          contaId: contaIdNota,
        },
        update: {
          descricao: `NF-e ${nota.numeroNota} — Compra estoque fazenda`,
          valor: valorEstoque,
          categoria: CAT_FIN_FAZENDA,
          tipo: 'PAGAR',
          dataVencimento,
          dataPagamento: fin.status === 'PAGO' ? dataVencimento : null,
          status: fin.status,
          centroCustoId: centroFallback,
          contaId: contaIdNota,
        },
      })
    }

    const atualizada = await tx.notaFiscal.update({
      where: { id: nota.id },
      data: { statusProcessamento: STATUS_PROC.PROCESSADA_FAZENDA },
    })

    return {
      nota: atualizada,
      pedidoId,
      valorTotal,
      valorEstoque,
      valorDireto,
      statusPagamento: fin.statusPagamento,
    }
  })
  await sincronizarNfeRecebidaStatus(
    resultado.nota.chaveAcesso,
    STATUS_PROC.PROCESSADA_FAZENDA,
    resultado.nota.contaId || 'default',
  )
  return resultado
}

export type ItemFrotaInput = {
  nItem: number
  descricao: string
  quantidade: number
  valor: number
  valorUnitario?: number
  categoria: string
  tipoManutencao?: string | null
  incluir?: boolean
  tanqueCheio?: boolean
}

/** Sugere categoria de frota a partir da descrição do item do XML (Diesel x ARLA etc.). */
export function sugerirCategoriaFrota(descricao: string): string {
  const d = String(descricao || '').toUpperCase()
  if (/\bARLA\b/.test(d)) return 'ARLA'
  if (/\bDIESEL\b|\bS-?10\b|COMBUST[IÍ]VEL/.test(d)) return 'DIESEL'
  if (/\bPNEU|\bBORRACH/.test(d)) return 'PNEUS'
  if (/\b[OÓ]LEO\b|LUBRIF|FILTRO|PE[CÇ]A|SERVI[CÇ]O|OFICINA|MANUTEN/.test(d)) return 'MANUTENCAO'
  if (/\bSEGURO|AP[OÓ]LICE/.test(d)) return 'SEGUROS'
  return 'RODAGEM'
}

export async function processarNfeTransporte(input: {
  notaFiscalId: string
  veiculoPlaca: string
  codigoViagem?: string | null
  hodometroKm?: number | null
  dataVencimento?: string
  /** Refino: A_PAGAR | PAGO — alimenta Custos + Financeiro. */
  statusPagamento?: string | null
  /** Lançamento por item do XML (Diesel + ARLA na mesma NF, etc.). */
  itens?: ItemFrotaInput[]
  /** Legado: um único lançamento com o total da nota. */
  categoria?: string
  tipoManutencao?: string | null
  detalheDespesa?: string
  qtd?: number
  valorLitro?: number | null
  tanqueCheio?: boolean
}) {
  const fin = statusFinanceiroDaDecisao(input.statusPagamento)
  const nota = await prisma.notaFiscal.findUnique({ where: { id: input.notaFiscalId } })
  if (!nota) throw new Error('Nota fiscal não encontrada.')
  if (statusProcessamentoFinal(nota.statusProcessamento)) {
    throw new Error('Esta nota já foi decidida no Compras (fazenda, frota ou pessoal).')
  }
  if (!input.veiculoPlaca?.trim()) throw new Error('Informe a placa do veículo.')

  const linhas: ItemFrotaInput[] =
    Array.isArray(input.itens) && input.itens.length > 0
      ? input.itens.filter((i) => i.incluir !== false && Number(i.valor) > 0)
      : [
          {
            nItem: 1,
            descricao:
              input.detalheDespesa?.trim() ||
              `NF-e ${nota.numeroNota}/${nota.serie} — compra frota`,
            quantidade: input.qtd ?? 1,
            valor: nota.total,
            valorUnitario: input.valorLitro ?? undefined,
            categoria: input.categoria || 'DIESEL',
            tipoManutencao: input.tipoManutencao || null,
            tanqueCheio: input.tanqueCheio !== false,
          },
        ]

  if (!linhas.length) throw new Error('Selecione ao menos um item da NF-e para lançar na frota.')

  const jaLancada = await prisma.despesaTransporte.count({
    where: { notaFiscalId: nota.id },
  })
  if (jaLancada > 0) {
    throw new Error('Esta NF-e já possui lançamento(s) na frota. Não é possível processar de novo.')
  }

  const despesaIds: string[] = []
  let valorLancado = 0
  const dataDespesa = nota.dataEmissao || undefined

  try {
    for (const linha of linhas) {
      const qtd = Number(linha.quantidade) || 1
      const valor = Number(linha.valor) || 0
      const valorLitro =
        linha.valorUnitario != null && Number(linha.valorUnitario) > 0
          ? Number(linha.valorUnitario)
          : qtd > 0
            ? valor / qtd
            : null
      const despesa = await upsertDespesaTransporte({
        contaId: nota.contaId || 'default',
        data: dataDespesa || dataCalendarioOuAgora(),
        detalheDespesa: `${linha.descricao} (item ${linha.nItem} · NF ${nota.numeroNota})`,
        qtd,
        valor,
        valorLitro,
        hodometroKm: input.hodometroKm ?? null,
        veiculoPlaca: input.veiculoPlaca,
        categoria: linha.categoria || sugerirCategoriaFrota(linha.descricao),
        tipoManutencao: linha.tipoManutencao || null,
        codigoViagem: input.codigoViagem || null,
        reciboNf: `NFe ${nota.numeroNota}#${linha.nItem}`,
        fechado: fin.fechado,
        tanqueCheio: linha.tanqueCheio !== false,
        chaveAcessoNfe: nota.chaveAcesso,
        notaFiscalId: nota.id,
        omitirFinanceiro: true,
      })
      despesaIds.push(despesa.id)
      valorLancado += valor
    }

    const totalTitulo = valorLancado > 0 ? valorLancado : nota.total
    const dataVencimento = dataCalendarioOuAgora(input.dataVencimento || nota.dataEmissao)
    const centroCustoId = await idCentroPorCodigo(nota.contaId || 'default', 'FROTA')
    await prisma.lancamentoFinanceiro.upsert({
      where: {
        origemTipo_origemId: { origemTipo: ORIGEM_NFE_TRANSPORTE, origemId: nota.id },
      },
      create: {
        id: idNovo(),
        descricao: `NF-e ${nota.numeroNota} — Custo frota (${input.veiculoPlaca}) · ${linhas.length} item(ns)`,
        tipo: 'PAGAR',
        categoria: CAT_FIN_FROTA,
        valor: totalTitulo,
        dataVencimento,
        dataPagamento: fin.status === 'PAGO' ? dataVencimento : null,
        status: fin.status,
        produtorId: nota.produtorId || null,
        origemTipo: ORIGEM_NFE_TRANSPORTE,
        origemId: nota.id,
        centroCustoId,
        contaId: nota.contaId || 'default',
      },
      update: {
        descricao: `NF-e ${nota.numeroNota} — Custo frota (${input.veiculoPlaca}) · ${linhas.length} item(ns)`,
        valor: totalTitulo,
        categoria: CAT_FIN_FROTA,
        tipo: 'PAGAR',
        dataVencimento,
        dataPagamento: fin.status === 'PAGO' ? dataVencimento : null,
        status: fin.status,
        centroCustoId,
        contaId: nota.contaId || 'default',
      },
    })

    const atualizada = await prisma.notaFiscal.update({
      where: { id: nota.id },
      data: { statusProcessamento: STATUS_PROC.PROCESSADA_TRANSPORTE },
    })

    await sincronizarNfeRecebidaStatus(
      atualizada.chaveAcesso,
      STATUS_PROC.PROCESSADA_TRANSPORTE,
      atualizada.contaId || 'default',
    )
    return {
      nota: atualizada,
      despesaIds,
      qtdItens: despesaIds.length,
      valorLancado: totalTitulo,
      statusPagamento: fin.statusPagamento,
    }
  } catch (erro) {
    // limpa parcial (com sync) para permitir nova tentativa limpa
    for (const id of despesaIds) {
      await excluirDespesaTransporte(id).catch(() => null)
    }
    throw erro
  }
}

/**
 * Não utilizar a NF-e no Compras (ex.: compra pessoal).
 * Marca IGNORADA_PESSOAL e some da fila — não gera estoque, frota nem a pagar.
 */
export async function processarNfePessoal(input: { notaFiscalId: string }) {
  const nota = await prisma.notaFiscal.findUnique({ where: { id: input.notaFiscalId } })
  if (!nota) throw new Error('Nota fiscal não encontrada.')
  if (
    nota.statusProcessamento === STATUS_PROC.PROCESSADA_FAZENDA ||
    nota.statusProcessamento === STATUS_PROC.PROCESSADA_TRANSPORTE
  ) {
    throw new Error('Esta nota já foi processada (fazenda ou frota) e não pode ser excluída daqui.')
  }
  if (nota.statusProcessamento === STATUS_PROC.IGNORADA_PESSOAL) {
    return {
      removida: true as const,
      chaveAcesso: nota.chaveAcesso,
      notaFiscalId: nota.id,
      nota,
    }
  }
  const atualizada = await prisma.notaFiscal.update({
    where: { id: nota.id },
    data: { statusProcessamento: STATUS_PROC.IGNORADA_PESSOAL },
  })
  await sincronizarNfeRecebidaStatus(
    atualizada.chaveAcesso,
    STATUS_PROC.IGNORADA_PESSOAL,
    atualizada.contaId || 'default',
  )
  return {
    removida: true as const,
    chaveAcesso: atualizada.chaveAcesso,
    notaFiscalId: atualizada.id,
    nota: atualizada,
  }
}
