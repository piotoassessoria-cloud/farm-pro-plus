import type {
  ClienteCadastro,
  NotaFiscalEmitida,
  Produto as ProdutoCadastro,
  ProdutorCadastro,
  PropriedadeCadastro,
} from '@/components/nota-fiscal/types'
import { prisma } from '@/lib/db'
import {
  clienteDeApi,
  listarClientes,
  listarProdutores,
  listarProdutos,
  listarPropriedades,
  notaDeApi,
  notaParaApi,
  produtoDeApi,
  produtorDeApi,
  propriedadeDeApi,
} from '@/lib/persistencia-sqlite'

export type BackupSqlite = {
  versao: 4
  app: 'farmpro-sqlite' | 'agronota-sqlite'
  em: string
  produtores: ProdutorCadastro[]
  propriedades: PropriedadeCadastro[]
  clientes: ClienteCadastro[]
  produtos: ProdutoCadastro[]
  notas: NotaFiscalEmitida[]
  nfeRecebidas: Array<Record<string, unknown>>
  dfeNsuCursores: Array<Record<string, unknown>>
  naturezasOperacao: Array<Record<string, unknown>>
  configuracaoEmissor: Record<string, unknown> | null
  safras: Array<Record<string, unknown>>
  talhoes: Array<Record<string, unknown>>
  operacoes: Array<Record<string, unknown>>
  itensEstoque: Array<Record<string, unknown>>
  movimentacoesEstoque: Array<Record<string, unknown>>
  lancamentos: Array<Record<string, unknown>>
  funcionarios: Array<Record<string, unknown>>
  apontamentos: Array<Record<string, unknown>>
  pedidosCompra: Array<Record<string, unknown>>
  itensPedido: Array<Record<string, unknown>>
  veiculos: Array<Record<string, unknown>>
  motoristas: Array<Record<string, unknown>>
  viagens: Array<Record<string, unknown>>
  abastecimentos: Array<Record<string, unknown>>
  manutencoes: Array<Record<string, unknown>>
  viagensFrete: Array<Record<string, unknown>>
  despesasTransporte: Array<Record<string, unknown>>
  manutencoesPreventivas: Array<Record<string, unknown>>
  documentosFrota: Array<Record<string, unknown>>
}

function asDate(valor: unknown, fallback = new Date()): Date {
  if (valor instanceof Date) return valor
  if (valor == null || valor === '') return fallback
  const d = new Date(String(valor))
  return Number.isNaN(d.getTime()) ? fallback : d
}

function asDateOrNull(valor: unknown): Date | null {
  if (valor == null || valor === '') return null
  const d = new Date(String(valor))
  return Number.isNaN(d.getTime()) ? null : d
}

function asArr(valor: unknown): Array<Record<string, unknown>> {
  return Array.isArray(valor) ? (valor as Array<Record<string, unknown>>) : []
}

function jsonRow(row: Record<string, unknown>): Record<string, unknown> {
  return JSON.parse(JSON.stringify(row)) as Record<string, unknown>
}

/** Caminho único ou lista JSON de anexos do frete. */
function caminhoArquivoBackup(valor: unknown): string | null {
  if (valor == null || valor === '') return null
  if (Array.isArray(valor)) {
    const limpa = valor.map((p) => String(p || '').trim()).filter(Boolean)
    return limpa.length ? JSON.stringify(limpa) : null
  }
  const texto = String(valor).trim()
  return texto || null
}

export async function exportarBackupSqlite(): Promise<BackupSqlite> {
  const [
    produtores,
    propriedades,
    clientes,
    produtos,
    notasRows,
    nfeRecebidas,
    dfeNsuCursores,
    naturezasOperacao,
    configuracaoEmissor,
    safras,
    talhoes,
    operacoes,
    itensEstoque,
    movimentacoesEstoque,
    lancamentos,
    funcionarios,
    apontamentos,
    pedidosCompra,
    itensPedido,
    veiculos,
    motoristas,
    viagens,
    abastecimentos,
    manutencoes,
    viagensFrete,
    despesasTransporte,
    manutencoesPreventivas,
    documentosFrota,
  ] = await Promise.all([
    listarProdutores(),
    listarPropriedades(),
    listarClientes(),
    listarProdutos(),
    prisma.notaFiscal.findMany({ orderBy: { dataEmissao: 'desc' } }),
    prisma.nfeRecebida.findMany(),
    prisma.dfeNsuCursor.findMany(),
    prisma.naturezaOperacao.findMany(),
    prisma.configuracaoEmissor.findUnique({ where: { id: 'default' } }),
    prisma.safra.findMany(),
    prisma.talhao.findMany(),
    prisma.registroOperacao.findMany(),
    prisma.itemEstoque.findMany(),
    prisma.movimentacaoEstoque.findMany(),
    prisma.lancamentoFinanceiro.findMany(),
    prisma.funcionario.findMany(),
    prisma.apontamentoDiaria.findMany(),
    prisma.pedidoCompra.findMany(),
    prisma.itemPedido.findMany(),
    prisma.veiculo.findMany(),
    prisma.motorista.findMany(),
    prisma.viagemOperacional.findMany(),
    prisma.abastecimento.findMany(),
    prisma.manutencaoVeiculo.findMany(),
    prisma.viagemFrete.findMany(),
    prisma.despesaTransporte.findMany(),
    prisma.manutencaoPreventiva.findMany(),
    prisma.documentoFrota.findMany(),
  ])

  return {
    versao: 4,
    app: 'farmpro-sqlite' as const,
    em: new Date().toISOString(),
    produtores,
    propriedades,
    clientes,
    produtos,
    notas: notasRows.map((row) => {
      const api = notaParaApi(row)
      return { ...api, origemNota: row.origemNota, statusProcessamento: row.statusProcessamento } as NotaFiscalEmitida & {
        origemNota?: string
        statusProcessamento?: string
      }
    }),
    nfeRecebidas: nfeRecebidas.map((r) => jsonRow(r as unknown as Record<string, unknown>)),
    dfeNsuCursores: dfeNsuCursores.map((r) => jsonRow(r as unknown as Record<string, unknown>)),
    naturezasOperacao: naturezasOperacao.map((r) => jsonRow(r as unknown as Record<string, unknown>)),
    configuracaoEmissor: configuracaoEmissor
      ? jsonRow(configuracaoEmissor as unknown as Record<string, unknown>)
      : null,
    safras: safras.map((r) => jsonRow(r as unknown as Record<string, unknown>)),
    talhoes: talhoes.map((r) => jsonRow(r as unknown as Record<string, unknown>)),
    operacoes: operacoes.map((r) => jsonRow(r as unknown as Record<string, unknown>)),
    itensEstoque: itensEstoque.map((r) => jsonRow(r as unknown as Record<string, unknown>)),
    movimentacoesEstoque: movimentacoesEstoque.map((r) => jsonRow(r as unknown as Record<string, unknown>)),
    lancamentos: lancamentos.map((r) => jsonRow(r as unknown as Record<string, unknown>)),
    funcionarios: funcionarios.map((r) => jsonRow(r as unknown as Record<string, unknown>)),
    apontamentos: apontamentos.map((r) => jsonRow(r as unknown as Record<string, unknown>)),
    pedidosCompra: pedidosCompra.map((r) => jsonRow(r as unknown as Record<string, unknown>)),
    itensPedido: itensPedido.map((r) => jsonRow(r as unknown as Record<string, unknown>)),
    veiculos: veiculos.map((r) => jsonRow(r as unknown as Record<string, unknown>)),
    motoristas: motoristas.map((r) => jsonRow(r as unknown as Record<string, unknown>)),
    viagens: viagens.map((r) => jsonRow(r as unknown as Record<string, unknown>)),
    abastecimentos: abastecimentos.map((r) => jsonRow(r as unknown as Record<string, unknown>)),
    manutencoes: manutencoes.map((r) => jsonRow(r as unknown as Record<string, unknown>)),
    viagensFrete: viagensFrete.map((r) => jsonRow(r as unknown as Record<string, unknown>)),
    despesasTransporte: despesasTransporte.map((r) => jsonRow(r as unknown as Record<string, unknown>)),
    manutencoesPreventivas: manutencoesPreventivas.map((r) => jsonRow(r as unknown as Record<string, unknown>)),
    documentosFrota: documentosFrota.map((r) => jsonRow(r as unknown as Record<string, unknown>)),
  }
}

export async function restaurarBackupSqlite(backup: Partial<BackupSqlite> & Record<string, unknown>) {
  const produtores = Array.isArray(backup.produtores) ? backup.produtores : []
  const propriedades = Array.isArray(backup.propriedades) ? backup.propriedades : []
  const clientes = Array.isArray(backup.clientes) ? backup.clientes : []
  const produtos = Array.isArray(backup.produtos) ? backup.produtos : []
  const notas = Array.isArray(backup.notas) ? backup.notas : []

  const nfeRecebidas = asArr(backup.nfeRecebidas)
  const dfeNsuCursores = asArr(backup.dfeNsuCursores)
  const naturezasOperacao = asArr(backup.naturezasOperacao)
  const configuracaoEmissor =
    backup.configuracaoEmissor && typeof backup.configuracaoEmissor === 'object'
      ? (backup.configuracaoEmissor as Record<string, unknown>)
      : null
  const safras = asArr(backup.safras)
  const talhoes = asArr(backup.talhoes)
  const operacoes = asArr(backup.operacoes)
  const itensEstoque = asArr(backup.itensEstoque)
  const movimentacoesEstoque = asArr(backup.movimentacoesEstoque)
  const lancamentos = asArr(backup.lancamentos)
  const funcionarios = asArr(backup.funcionarios)
  const apontamentos = asArr(backup.apontamentos)
  const pedidosCompra = asArr(backup.pedidosCompra)
  const itensPedido = asArr(backup.itensPedido)
  const veiculos = asArr(backup.veiculos)
  const motoristas = asArr(backup.motoristas)
  const viagens = asArr(backup.viagens)
  const abastecimentos = asArr(backup.abastecimentos)
  const manutencoes = asArr(backup.manutencoes)
  const viagensFrete = asArr(backup.viagensFrete)
  const despesasTransporte = asArr(backup.despesasTransporte)
  const manutencoesPreventivas = asArr(backup.manutencoesPreventivas)
  const documentosFrota = asArr(backup.documentosFrota)

  await prisma.$transaction(
    async (tx) => {
      // Filhos primeiro
      await tx.movimentacaoEstoque.deleteMany()
      await tx.itemPedido.deleteMany()
      await tx.apontamentoDiaria.deleteMany()
      await tx.registroOperacao.deleteMany()
      await tx.abastecimento.deleteMany()
      await tx.manutencaoVeiculo.deleteMany()
      await tx.manutencaoPreventiva.deleteMany()
      await tx.despesaTransporte.deleteMany()
      await tx.documentoFrota.deleteMany()
      await tx.viagemFrete.deleteMany()
      await tx.viagemOperacional.deleteMany()
      await tx.pedidoCompra.deleteMany()
      await tx.talhao.deleteMany()
      await tx.safra.deleteMany()
      await tx.itemEstoque.deleteMany()
      await tx.lancamentoFinanceiro.deleteMany()
      await tx.funcionario.deleteMany()
      await tx.nfeRecebida.deleteMany()
      await tx.dfeNsuCursor.deleteMany()
      await tx.naturezaOperacao.deleteMany()
      await tx.configuracaoEmissor.deleteMany()
      await tx.notaFiscal.deleteMany()
      await tx.veiculo.deleteMany()
      await tx.motorista.deleteMany()
      await tx.produto.deleteMany()
      await tx.cliente.deleteMany()
      await tx.propriedade.deleteMany()
      await tx.produtor.deleteMany()

      for (const item of produtores) {
        await tx.produtor.create({ data: produtorDeApi(item) })
      }
      for (const item of propriedades) {
        const matriculas = Array.isArray(item.matriculas) ? item.matriculas : []
        await tx.propriedade.create({
          data: {
            ...propriedadeDeApi(item),
            matriculas: {
              create: matriculas
                .map((m) => {
                  const id = String(m.id || '').trim()
                  const numero = String(m.numero || '').trim()
                  const row = {
                    numero,
                    cartorio: String(m.cartorio || ''),
                    comarca: String(m.comarca || ''),
                    areaHa: m.areaHa == null ? null : Number(m.areaHa) || null,
                  }
                  return id ? { id, ...row } : row
                })
                .filter((m) => m.numero),
            },
          },
        })
      }
      for (const item of clientes) {
        await tx.cliente.create({ data: clienteDeApi(item) })
      }
      for (const item of produtos) {
        await tx.produto.create({ data: produtoDeApi(item) })
      }

      const idsProdutor = new Set(produtores.map((p) => p.id))
      for (const item of notas) {
        if (!idsProdutor.has(item.produtorId)) continue
        const bruto = item as NotaFiscalEmitida & {
          origemNota?: string
          statusProcessamento?: string
        }
        const data = notaDeApi(item)
        if (bruto.origemNota) data.origemNota = String(bruto.origemNota)
        if (bruto.statusProcessamento) data.statusProcessamento = String(bruto.statusProcessamento)
        await tx.notaFiscal.create({ data })
      }

      for (const item of naturezasOperacao) {
        if (!item.id) continue
        await tx.naturezaOperacao.create({
          data: {
            id: String(item.id),
            descricao: String(item.descricao || ''),
            cfopPadrao: String(item.cfopPadrao || ''),
            ativo: item.ativo !== false,
            origemUf: String(item.origemUf || ''),
            destinoUf: String(item.destinoUf || ''),
            quandoProduto: String(item.quandoProduto || ''),
          },
        })
      }

      if (configuracaoEmissor) {
        await tx.configuracaoEmissor.create({
          data: {
            id: 'default',
            serieAtual: Number(configuracaoEmissor.serieAtual) || 920,
            ultimoNumeroNfe: Number(configuracaoEmissor.ultimoNumeroNfe) || 0,
            serieMdfe: Number(configuracaoEmissor.serieMdfe) || Number(configuracaoEmissor.serieAtual) || 920,
            ultimoNumeroMdfe: Number(configuracaoEmissor.ultimoNumeroMdfe) || 0,
            ambienteSefaz: Number(configuracaoEmissor.ambienteSefaz) === 2 ? 2 : 1,
            aliquotaFunrural: Number(configuracaoEmissor.aliquotaFunrural) || 0,
            contadorNome: String(configuracaoEmissor.contadorNome || ''),
            contadorCnpj: String(configuracaoEmissor.contadorCnpj || ''),
            contadorEmail: String(configuracaoEmissor.contadorEmail || ''),
            ultNsuDfe: String(configuracaoEmissor.ultNsuDfe || '000000000000000'),
            maxNsuDfe: String(configuracaoEmissor.maxNsuDfe || '000000000000000'),
            dfeBloqueadoAte: configuracaoEmissor.dfeBloqueadoAte
              ? asDate(configuracaoEmissor.dfeBloqueadoAte)
              : null,
          },
        })
      }

      for (const item of nfeRecebidas) {
        const chave = String(item.chaveAcesso || '').replace(/\D/g, '')
        if (chave.length !== 44) continue
        await tx.nfeRecebida.create({
          data: {
            ...(item.id ? { id: String(item.id) } : {}),
            chaveAcesso: chave,
            numeroNota: Number(item.numeroNota) || 0,
            serie: Number(item.serie) || 0,
            cnpjEmitente: String(item.cnpjEmitente || ''),
            nomeEmitente: String(item.nomeEmitente || ''),
            ieEmitente: String(item.ieEmitente || ''),
            ieDestinatario: String(item.ieDestinatario || ''),
            dataEmissao: asDate(item.dataEmissao),
            valorTotal: Number(item.valorTotal) || 0,
            statusProcessamento: String(item.statusProcessamento || 'PENDENTE'),
            payloadXml: String(item.payloadXml || ''),
            nsu: String(item.nsu || ''),
            protocolo: String(item.protocolo || ''),
            cSitNFe: String(item.cSitNFe || '1'),
            resumo: item.resumo !== false,
            cancelada: Boolean(item.cancelada),
            conferencia: String(item.conferencia || 'pendente'),
            manifestoJson: item.manifestoJson == null ? null : String(item.manifestoJson),
            manifestacaoJson: item.manifestacaoJson == null ? null : String(item.manifestacaoJson),
            produtorId: item.produtorId ? String(item.produtorId) : null,
          },
        })
      }

      for (const item of dfeNsuCursores) {
        await tx.dfeNsuCursor.create({
          data: {
            ...(item.id ? { id: String(item.id) } : {}),
            contaId: String(item.contaId || 'default'),
            documento: String(item.documento || ''),
            ambiente: String(item.ambiente || '1'),
            ultNSU: String(item.ultNSU || '000000000000000'),
            maxNSU: String(item.maxNSU || '000000000000000'),
            consultadoEm: asDate(item.consultadoEm),
            cStat: String(item.cStat || ''),
          },
        })
      }

      for (const item of safras) {
        if (!item.id) continue
        await tx.safra.create({
          data: {
            id: String(item.id),
            nome: String(item.nome || ''),
            cultura: String(item.cultura || ''),
            dataInicio: asDate(item.dataInicio),
            dataFim: asDateOrNull(item.dataFim),
            status: String(item.status || 'EM_ANDAMENTO'),
          },
        })
      }

      for (const item of talhoes) {
        if (!item.id) continue
        await tx.talhao.create({
          data: {
            id: String(item.id),
            nome: String(item.nome || ''),
            areaHectares: Number(item.areaHectares) || 0,
            propriedadeId: String(item.propriedadeId),
            safraId: String(item.safraId),
          },
        })
      }

      for (const item of itensEstoque) {
        if (!item.id) continue
        await tx.itemEstoque.create({
          data: {
            id: String(item.id),
            nome: String(item.nome || ''),
            categoria: String(item.categoria || ''),
            ncm: item.ncm ? String(item.ncm) : '',
            unidadeMedida: String(item.unidadeMedida || 'KG'),
            quantidade: Number(item.quantidade) || 0,
            custoMedio: Number(item.custoMedio) || 0,
          },
        })
      }

      for (const item of operacoes) {
        if (!item.id) continue
        await tx.registroOperacao.create({
          data: {
            id: String(item.id),
            safraId: String(item.safraId),
            talhaoId: String(item.talhaoId),
            tipoOperacao: String(item.tipoOperacao || ''),
            dataOperacao: asDate(item.dataOperacao),
            observacao: item.observacao ? String(item.observacao) : null,
          },
        })
      }

      for (const item of movimentacoesEstoque) {
        if (!item.id) continue
        await tx.movimentacaoEstoque.create({
          data: {
            id: String(item.id),
            itemId: String(item.itemId),
            tipo: String(item.tipo || ''),
            quantidade: Number(item.quantidade) || 0,
            valorUnitario: Number(item.valorUnitario) || 0,
            origem: String(item.origem || ''),
            registroOperacaoId: item.registroOperacaoId ? String(item.registroOperacaoId) : null,
          },
        })
      }

      for (const item of funcionarios) {
        if (!item.id) continue
        await tx.funcionario.create({
          data: {
            id: String(item.id),
            nome: String(item.nome || ''),
            cpf: String(item.cpf || ''),
            cargo: String(item.cargo || ''),
            tipoContrato: String(item.tipoContrato || ''),
            valorDiaria: item.valorDiaria == null ? 0 : Number(item.valorDiaria),
            salarioFixo: item.salarioFixo == null ? 0 : Number(item.salarioFixo),
          },
        })
      }

      for (const item of apontamentos) {
        if (!item.id) continue
        await tx.apontamentoDiaria.create({
          data: {
            id: String(item.id),
            funcionarioId: String(item.funcionarioId),
            data: asDate(item.data),
            descricaoTarefa: String(item.descricaoTarefa || ''),
            valorPago: Number(item.valorPago) || 0,
            statusPagamento: String(item.statusPagamento || 'PENDENTE'),
          },
        })
      }

      for (const item of pedidosCompra) {
        if (!item.id) continue
        await tx.pedidoCompra.create({
          data: {
            id: String(item.id),
            fornecedorId: item.fornecedorId ? String(item.fornecedorId) : null,
            dataPedido: asDate(item.dataPedido),
            valorTotal: Number(item.valorTotal) || 0,
            status: String(item.status || 'PENDENTE'),
            chaveAcessoNfe: item.chaveAcessoNfe ? String(item.chaveAcessoNfe) : null,
            notaFiscalId: item.notaFiscalId ? String(item.notaFiscalId) : null,
            contaId: String(item.contaId || 'default'),
          },
        })
      }

      for (const item of itensPedido) {
        if (!item.id) continue
        await tx.itemPedido.create({
          data: {
            id: String(item.id),
            pedidoId: String(item.pedidoId),
            descricao: String(item.descricao || ''),
            quantidade: Number(item.quantidade) || 0,
            valorUnitario: Number(item.valorUnitario) || 0,
            ncm: item.ncm ? String(item.ncm) : '',
          },
        })
      }

      for (const item of lancamentos) {
        if (!item.id) continue
        await tx.lancamentoFinanceiro.create({
          data: {
            id: String(item.id),
            descricao: String(item.descricao || ''),
            tipo: String(item.tipo || ''),
            categoria: String(item.categoria || ''),
            valor: Number(item.valor) || 0,
            dataVencimento: asDate(item.dataVencimento),
            dataPagamento: asDateOrNull(item.dataPagamento),
            status: String(item.status || 'PENDENTE'),
            clienteId: item.clienteId ? String(item.clienteId) : null,
            produtorId: item.produtorId ? String(item.produtorId) : null,
            origemTipo: item.origemTipo ? String(item.origemTipo) : null,
            origemId: item.origemId ? String(item.origemId) : null,
          },
        })
      }

      for (const item of veiculos) {
        if (!item.id) continue
        await tx.veiculo.create({
          data: {
            id: String(item.id),
            placa: String(item.placa || ''),
            modelo: String(item.modelo || ''),
            marca: String(item.marca || ''),
            ano: item.ano == null ? null : Number(item.ano),
            tipo: String(item.tipo || ''),
            renavam: item.renavam ? String(item.renavam) : '',
            chassi: item.chassi ? String(item.chassi) : '',
            antt: item.antt ? String(item.antt) : '',
            hodometroAtual: Number(item.hodometroAtual) || 0,
            capacidadeCarga: Number(item.capacidadeCarga) || 0,
            mdfeJson: item.mdfeJson == null ? null : String(item.mdfeJson),
            ativo: item.ativo !== false,
          },
        })
      }

      for (const item of motoristas) {
        if (!item.id) continue
        await tx.motorista.create({
          data: {
            id: String(item.id),
            nome: String(item.nome || ''),
            cpf: String(item.cpf || ''),
            cnh: item.cnh ? String(item.cnh) : '',
            categoriaCnh: String(item.categoriaCnh || 'E'),
            vencimentoCnh: asDateOrNull(item.vencimentoCnh),
            telefone: item.telefone ? String(item.telefone) : '',
            ativo: item.ativo !== false,
          },
        })
      }

      for (const item of viagens) {
        if (!item.id) continue
        await tx.viagemOperacional.create({
          data: {
            id: String(item.id),
            codigoViagem: Number(item.codigoViagem) || 0,
            veiculoId: String(item.veiculoId),
            motoristaId: item.motoristaId ? String(item.motoristaId) : null,
            origem: String(item.origem || ''),
            destino: String(item.destino || ''),
            tipoCarga: String(item.tipoCarga || ''),
            pesoKg: Number(item.pesoKg) || 0,
            valorFrete: Number(item.valorFrete) || 0,
            valorPedagio: Number(item.valorPedagio) || 0,
            dataSaida: asDate(item.dataSaida),
            dataChegada: asDateOrNull(item.dataChegada),
            kmInicial: Number(item.kmInicial) || 0,
            kmFinal: item.kmFinal == null ? null : Number(item.kmFinal),
            status: String(item.status || 'PLANEJADA'),
            observacao: item.observacao ? String(item.observacao) : null,
          },
        })
      }

      for (const item of abastecimentos) {
        if (!item.id) continue
        await tx.abastecimento.create({
          data: {
            id: String(item.id),
            veiculoId: String(item.veiculoId),
            data: asDate(item.data),
            litros: Number(item.litros) || 0,
            valorLitro: Number(item.valorLitro) || 0,
            valorTotal: Number(item.valorTotal) || 0,
            hodometro: Number(item.hodometro) || 0,
            posto: item.posto ? String(item.posto) : '',
            tipoCombustivel: String(item.tipoCombustivel || 'DIESEL'),
            tanqueCheio: item.tanqueCheio !== false,
            despesaId: item.despesaId ? String(item.despesaId) : null,
          },
        })
      }

      for (const item of manutencoes) {
        if (!item.id) continue
        await tx.manutencaoVeiculo.create({
          data: {
            id: String(item.id),
            veiculoId: String(item.veiculoId),
            tipo: String(item.tipo || ''),
            descricao: String(item.descricao || ''),
            data: asDate(item.data),
            hodometro: Number(item.hodometro) || 0,
            valor: Number(item.valor) || 0,
            oficina: item.oficina ? String(item.oficina) : '',
            proximaRevisaoKm: item.proximaRevisaoKm == null ? null : Number(item.proximaRevisaoKm),
            status: String(item.status || 'CONCLUIDA'),
            despesaId: item.despesaId ? String(item.despesaId) : null,
          },
        })
      }

      for (const item of viagensFrete) {
        if (!item.id) continue
        await tx.viagemFrete.create({
          data: {
            id: String(item.id),
            codigoViagem: String(item.codigoViagem || ''),
            data: asDate(item.data),
            veiculoPlaca: String(item.veiculoPlaca || ''),
            motoristaId: item.motoristaId ? String(item.motoristaId) : null,
            motoristaNome: String(item.motoristaNome || ''),
            origem: String(item.origem || ''),
            destino: String(item.destino || ''),
            produto: String(item.produto || ''),
            nf: item.nf ? String(item.nf) : null,
            nfComplementar: item.nfComplementar ? String(item.nfComplementar) : null,
            danfeArquivo: caminhoArquivoBackup(item.danfeArquivo),
            comprovanteCfArquivo: caminhoArquivoBackup(item.comprovanteCfArquivo),
            cteArquivo: caminhoArquivoBackup(item.cteArquivo),
            romaneioArquivo: caminhoArquivoBackup(item.romaneioArquivo),
            reciboArquivo: caminhoArquivoBackup(item.reciboArquivo),
            qtdKg: Number(item.qtdKg) || 0,
            sacas: Number(item.sacas) || 0,
            valorSaca: Number(item.valorSaca) || 0,
            valorTonelada: Number(item.valorTonelada) || 0,
            freteTotal: Number(item.freteTotal) || 0,
            valorPedagio: Number(item.valorPedagio) || 0,
            kmInicial: Number(item.kmInicial) || 0,
            kmFinal: item.kmFinal == null ? null : Number(item.kmFinal),
            status: String(item.status || 'PLANEJADA'),
            fechado: item.fechado !== false,
            contaId: String(item.contaId || 'default'),
          },
        })
      }

      for (const item of despesasTransporte) {
        if (!item.id) continue
        await tx.despesaTransporte.create({
          data: {
            id: String(item.id),
            data: asDate(item.data),
            detalheDespesa: String(item.detalheDespesa || ''),
            qtd: Number(item.qtd) || 1,
            valor: Number(item.valor) || 0,
            hodometroKm: item.hodometroKm == null ? 0 : Number(item.hodometroKm),
            veiculoPlaca: String(item.veiculoPlaca || ''),
            motoristaId: item.motoristaId ? String(item.motoristaId) : null,
            motoristaNome: item.motoristaNome ? String(item.motoristaNome) : null,
            comprovante: item.comprovante ? String(item.comprovante) : null,
            reciboArquivo: item.reciboArquivo ? String(item.reciboArquivo) : null,
            ordemServicoArquivo: item.ordemServicoArquivo
              ? String(item.ordemServicoArquivo)
              : null,
            reciboNf: item.reciboNf ? String(item.reciboNf) : null,
            categoria: String(item.categoria || ''),
            tipoManutencao: item.tipoManutencao ? String(item.tipoManutencao) : null,
            fechado: item.fechado !== false,
            codigoViagem: item.codigoViagem ? String(item.codigoViagem) : null,
            chaveAcessoNfe: item.chaveAcessoNfe ? String(item.chaveAcessoNfe) : null,
            notaFiscalId: item.notaFiscalId ? String(item.notaFiscalId) : null,
            contaId: String(item.contaId || 'default'),
          },
        })
      }

      for (const item of manutencoesPreventivas) {
        if (!item.id) continue
        await tx.manutencaoPreventiva.create({
          data: {
            id: String(item.id),
            data: asDate(item.data),
            hodometro: Number(item.hodometro) || 0,
            oficina: item.oficina ? String(item.oficina) : '',
            doc: item.doc ? String(item.doc) : '',
            placa: String(item.placa || ''),
            sistema: String(item.sistema || ''),
            itemServico: String(item.itemServico || ''),
            qtd: Number(item.qtd) || 1,
            kmTroca: item.kmTroca == null ? null : Number(item.kmTroca),
            fechado: item.fechado !== false,
            despesaId: item.despesaId ? String(item.despesaId) : null,
            contaId: String(item.contaId || 'default'),
          },
        })
      }

      for (const item of documentosFrota) {
        if (!item.id) continue
        await tx.documentoFrota.create({
          data: {
            id: String(item.id),
            motoristaId: item.motoristaId ? String(item.motoristaId) : null,
            motoristaNome: String(item.motoristaNome || ''),
            cavaloPlaca: String(item.cavaloPlaca || ''),
            carreta1Placa: item.carreta1Placa ? String(item.carreta1Placa) : null,
            dollyPlaca: item.dollyPlaca ? String(item.dollyPlaca) : null,
            carreta2Placa: item.carreta2Placa ? String(item.carreta2Placa) : null,
            cnhArquivo: item.cnhArquivo ? String(item.cnhArquivo) : null,
            crlvCavalo: item.crlvCavalo ? String(item.crlvCavalo) : null,
            crlvCarreta1: item.crlvCarreta1 ? String(item.crlvCarreta1) : null,
            crlvDolly: item.crlvDolly ? String(item.crlvDolly) : null,
            crlvCarreta2: item.crlvCarreta2 ? String(item.crlvCarreta2) : null,
            vencimentoAetFed: asDateOrNull(item.vencimentoAetFed),
            vencimentoAetEst: asDateOrNull(item.vencimentoAetEst),
            apoliceSeguro: item.apoliceSeguro ? String(item.apoliceSeguro) : null,
            contratoServico: item.contratoServico ? String(item.contratoServico) : null,
          },
        })
      }
    },
    { timeout: 120_000 },
  )
}
