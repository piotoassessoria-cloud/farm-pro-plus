import { randomUUID } from 'node:crypto'
import type { Cliente, NotaFiscal, Produto, Produtor, Propriedade } from '@prisma/client'
import type {
  ClienteCadastro,
  NotaFiscalEmitida,
  Produto as ProdutoCadastro,
  ProdutorCadastro,
  PropriedadeCadastro,
} from '@/components/nota-fiscal/types'
import { CONTA_PADRAO } from '@/lib/conta'
import { prisma } from '@/lib/db'
import { corrigirTotaisFiscaisNota } from '@/lib/nfe/totais-fiscais'

function parseJson<T>(valor: string, fallback: T): T {
  try {
    return JSON.parse(valor) as T
  } catch {
    return fallback
  }
}

export function produtorParaApi(row: Produtor): ProdutorCadastro {
  const inscricoes = parseJson<unknown>(row.inscricoesEstaduais, [])
  return {
    id: row.id,
    nome: row.nome,
    documento: row.documento,
    inscricaoEstadual: row.inscricaoEstadual,
    inscricoesEstaduais: Array.isArray(inscricoes) ? (inscricoes as string[]) : [],
    telefone: row.telefone,
    endereco: row.endereco,
    cep: row.cep || undefined,
    bairro: row.bairro || undefined,
    municipio: row.municipio || undefined,
    numero: row.numero || undefined,
    complemento: row.complemento || undefined,
    uf: row.uf || undefined,
    certificado: (row.certificado as ProdutorCadastro['certificado']) || undefined,
    certificadoPfx: row.certificadoPfx || undefined,
    certificadoSenha: row.certificadoSenha || undefined,
    certificadoArquivo: row.certificadoArquivo || undefined,
    certificadoTitular: row.certificadoTitular || undefined,
    certificadoDocumento: row.certificadoDocumento || undefined,
    certificadoValidadeIso: row.certificadoValidade
      ? row.certificadoValidade.toISOString()
      : undefined,
    certificadoDocDiverge: Boolean(row.certificadoDocDiverge),
    diasVencimento: row.diasVencimento ?? undefined,
    vencimento: row.vencimento || undefined,
    ativo: row.ativo,
    envioAutomatico: row.envioAutomatico,
  }
}

export function produtorDeApi(
  item: ProdutorCadastro,
  contaId = CONTA_PADRAO,
): Omit<Produtor, 'createdAt' | 'updatedAt'> {
  return {
    id: item.id,
    nome: item.nome,
    documento: item.documento,
    inscricaoEstadual: item.inscricaoEstadual || '',
    inscricoesEstaduais: JSON.stringify(Array.isArray(item.inscricoesEstaduais) ? item.inscricoesEstaduais : []),
    telefone: item.telefone || '',
    endereco: item.endereco || '',
    cep: item.cep || '',
    bairro: item.bairro || '',
    municipio: item.municipio || '',
    numero: item.numero || '',
    complemento: item.complemento || '',
    uf: item.uf || null,
    certificado: item.certificado || null,
    certificadoPfx: item.certificadoPfx || null,
    certificadoSenha: item.certificadoSenha || null,
    certificadoArquivo: item.certificadoArquivo || null,
    certificadoTitular: item.certificadoTitular || null,
    certificadoDocumento: item.certificadoDocumento || null,
    certificadoValidade: item.certificadoValidadeIso
      ? new Date(item.certificadoValidadeIso)
      : null,
    certificadoDocDiverge: Boolean(item.certificadoDocDiverge),
    diasVencimento: item.diasVencimento ?? null,
    vencimento: item.vencimento || null,
    ativo: item.ativo !== false,
    envioAutomatico: Boolean(item.envioAutomatico),
    contaId,
  }
}

export function propriedadeParaApi(
  row: Propriedade & {
    matriculas?: Array<{
      id: string
      numero: string
      cartorio: string
      comarca: string
      areaHa: number | null
    }>
  },
): PropriedadeCadastro {
  return {
    id: row.id,
    nome: row.nome,
    inscricaoEstadual: row.inscricaoEstadual,
    municipioUf: row.municipioUf,
    areaHa: row.areaHa,
    ativo: row.ativo,
    matriculas: [...(row.matriculas || [])]
      .sort((a, b) => {
        const na = Number(String(a.numero).replace(/\D/g, ''))
        const nb = Number(String(b.numero).replace(/\D/g, ''))
        const va = Number.isFinite(na) && /\d/.test(a.numero) ? na : Number.POSITIVE_INFINITY
        const vb = Number.isFinite(nb) && /\d/.test(b.numero) ? nb : Number.POSITIVE_INFINITY
        if (va !== vb) return va - vb
        return a.numero.localeCompare(b.numero, 'pt-BR', { numeric: true })
      })
      .map((m) => ({
        id: m.id,
        numero: m.numero,
        cartorio: m.cartorio || '',
        comarca: m.comarca || '',
        areaHa: m.areaHa,
      })),
  }
}

export function propriedadeDeApi(
  item: PropriedadeCadastro,
  contaId = CONTA_PADRAO,
): Omit<Propriedade, 'createdAt' | 'updatedAt'> {
  return {
    id: item.id,
    nome: item.nome,
    inscricaoEstadual: item.inscricaoEstadual || '',
    municipioUf: item.municipioUf || '',
    areaHa: Number(item.areaHa) || 0,
    ativo: item.ativo !== false,
    contaId,
  }
}

export function clienteParaApi(row: Cliente): ClienteCadastro {
  return {
    id: row.id,
    nome: row.nome,
    documento: row.documento,
    inscricaoEstadual: row.inscricaoEstadual,
    municipioUf: row.municipioUf,
    endereco: row.endereco,
    cep: row.cep || undefined,
    bairro: row.bairro || undefined,
    municipio: row.municipio || undefined,
    numero: row.numero || undefined,
    complemento: row.complemento || undefined,
    uf: row.uf || undefined,
    telefone: row.telefone || undefined,
    email: row.email,
    indicadorIe: row.indicadorIe || undefined,
    ativo: row.ativo,
    envioAutomatico: row.envioAutomatico,
  }
}

export function clienteDeApi(
  item: ClienteCadastro,
  contaId = CONTA_PADRAO,
): Omit<Cliente, 'createdAt' | 'updatedAt'> {
  const municipio = item.municipio || ''
  const uf = item.uf || ''
  const municipioUf = item.municipioUf || (municipio && uf ? `${municipio} - ${uf}` : municipio || uf || '')
  return {
    id: item.id,
    nome: item.nome,
    documento: item.documento,
    inscricaoEstadual: item.inscricaoEstadual || '',
    municipioUf,
    endereco: item.endereco || '',
    cep: item.cep || '',
    bairro: item.bairro || '',
    municipio,
    numero: item.numero || '',
    complemento: item.complemento || '',
    uf,
    telefone: item.telefone || '',
    email: item.email || '',
    indicadorIe: item.indicadorIe || null,
    ativo: item.ativo !== false,
    envioAutomatico: Boolean(item.envioAutomatico),
    contaId,
  }
}

export function produtoParaApi(row: Produto): ProdutoCadastro {
  return {
    id: row.id,
    descricao: row.descricao,
    ncm: row.ncm,
    unidade: row.unidade,
    quantidade: row.quantidade,
    valorUnitario: row.valorUnitario,
    ativo: row.ativo,
    cfop: row.cfop || undefined,
    cst: row.cst || undefined,
    aliquotaIcms: row.aliquotaIcms ?? undefined,
    reducaoIcms: row.reducaoIcms ?? undefined,
    diferimentoIcms: row.diferimentoIcms ?? undefined,
    aliquotaFcp: row.aliquotaFcp ?? undefined,
    baseStRetido: row.baseStRetido ?? undefined,
    aliquotaSt: row.aliquotaSt ?? undefined,
    icmsStRetido: row.icmsStRetido ?? undefined,
    icmsSubstituto: row.icmsSubstituto ?? undefined,
    ibsCbs: row.ibsCbs || undefined,
    icmsDesonerado: row.icmsDesonerado,
    incluirDescricao: row.incluirDescricao,
  }
}

export function produtoDeApi(
  item: ProdutoCadastro,
  contaId = CONTA_PADRAO,
): Omit<Produto, 'createdAt' | 'updatedAt'> {
  return {
    id: item.id,
    descricao: item.descricao,
    ncm: item.ncm || '',
    unidade: item.unidade || 'KG',
    quantidade: Number(item.quantidade) || 1,
    valorUnitario: Number(item.valorUnitario) || 0,
    ativo: item.ativo !== false,
    cfop: item.cfop || null,
    cst: item.cst || null,
    aliquotaIcms: item.aliquotaIcms ?? null,
    reducaoIcms: item.reducaoIcms ?? null,
    diferimentoIcms: item.diferimentoIcms ?? null,
    aliquotaFcp: item.aliquotaFcp ?? null,
    baseStRetido: item.baseStRetido ?? null,
    aliquotaSt: item.aliquotaSt ?? null,
    icmsStRetido: item.icmsStRetido ?? null,
    icmsSubstituto: item.icmsSubstituto ?? null,
    ibsCbs: item.ibsCbs || null,
    icmsDesonerado: Boolean(item.icmsDesonerado),
    incluirDescricao: Boolean(item.incluirDescricao),
    contaId,
  }
}

export function notaParaApi(row: NotaFiscal): NotaFiscalEmitida {
  const payload = parseJson<NotaFiscalEmitida>(row.payload, {
    id: row.id,
    numeroNota: row.numeroNota,
    serie: row.serie,
    chaveAcesso: row.chaveAcesso,
    dataEmissao: row.dataEmissao,
    propriedadeId: row.propriedadeId,
    produtorId: row.produtorId,
    tipo: 'saida',
    naturezaId: '',
    clienteId: row.clienteId,
    produtos: [],
    subtotal: row.total,
    desconto: 0,
    total: row.total,
    status: (row.status as NotaFiscalEmitida['status']) || 'RASCUNHO',
  })
  const base: NotaFiscalEmitida = {
    ...payload,
    id: row.id,
    numeroNota: row.numeroNota ?? payload.numeroNota,
    serie: row.serie ?? payload.serie,
    chaveAcesso: row.chaveAcesso || payload.chaveAcesso,
    dataEmissao: row.dataEmissao || payload.dataEmissao,
    produtorId: row.produtorId || payload.produtorId,
    propriedadeId: row.propriedadeId || payload.propriedadeId,
    clienteId: row.clienteId || payload.clienteId,
    total: row.total ?? payload.total,
    // Coluna status do SQLite manda — evita rascunho “fantasma” no payload antigo.
    status: (row.status as NotaFiscalEmitida['status']) || payload.status || 'RASCUNHO',
  }
  // Preferir vNF do XML autorizado (DANFE) em vez do total float antigo.
  return corrigirTotaisFiscaisNota(base)
}

export function notaDeApi(
  item: NotaFiscalEmitida,
  contaId = CONTA_PADRAO,
): Omit<NotaFiscal, 'createdAt' | 'updatedAt'> {
  return {
    id: item.id,
    numeroNota: item.numeroNota,
    serie: item.serie,
    chaveAcesso: item.chaveAcesso,
    dataEmissao: item.dataEmissao,
    produtorId: item.produtorId,
    propriedadeId: item.propriedadeId,
    clienteId: item.clienteId,
    status: item.status,
    statusProcessamento: 'PENDENTE',
    origemNota: 'EMITIDA',
    total: item.total,
    payload: JSON.stringify(item),
    contaId,
  }
}

function dadosNotaEmitida(
  item: NotaFiscalEmitida,
  existente: Pick<NotaFiscal, 'statusProcessamento' | 'origemNota'> | null | undefined,
  contaId: string,
): Omit<NotaFiscal, 'createdAt' | 'updatedAt'> {
  const data = notaDeApi(item, contaId)
  if (existente?.origemNota === 'EMITIDA' && existente.statusProcessamento) {
    data.statusProcessamento = existente.statusProcessamento
  }
  data.origemNota = 'EMITIDA'
  return data
}

export async function listarProdutores(contaId = CONTA_PADRAO) {
  const rows = await prisma.produtor.findMany({
    where: { contaId },
    orderBy: { nome: 'asc' },
  })
  return rows.map(produtorParaApi)
}

export async function salvarProdutores(itens: ProdutorCadastro[], contaId = CONTA_PADRAO) {
  const { inspecionarCertificado } = await import('@/lib/nfe/certificado')
  const { infoParaPersistencia } = await import('@/lib/certificado-status')

  const normalizados: ProdutorCadastro[] = []
  for (const item of itens) {
    const pfx = item.certificadoPfx?.trim()
    const senha = item.certificadoSenha?.trim()
    if (pfx && senha) {
      try {
        const info = inspecionarCertificado(pfx, senha, item.documento)
        if (info.status === 'vencido') {
          throw new Error(
            `Certificado A1 de ${item.nome} venceu em ${info.validadeFim}. Atualize o arquivo .pfx.`,
          )
        }
        normalizados.push({
          ...item,
          ...infoParaPersistencia(info, item.documento),
        })
      } catch (erro) {
        const msg = erro instanceof Error ? erro.message : String(erro)
        if (/Senha do certificado incorreta|\.pfx inválido/i.test(msg)) {
          throw new Error(
            `Senha do certificado incorreta ou arquivo .pfx inválido (${item.nome}).`,
          )
        }
        throw erro
      }
    } else {
      normalizados.push({
        ...item,
        certificado: item.certificadoPfx ? item.certificado : 'sem',
        certificadoTitular: item.certificadoPfx ? item.certificadoTitular : undefined,
        certificadoDocumento: item.certificadoPfx ? item.certificadoDocumento : undefined,
        certificadoValidadeIso: item.certificadoPfx ? item.certificadoValidadeIso : undefined,
        certificadoDocDiverge: item.certificadoPfx ? item.certificadoDocDiverge : false,
      })
    }
  }

  await prisma.$transaction([
    prisma.produtor.deleteMany({ where: { contaId } }),
    ...normalizados.map((item) => prisma.produtor.create({ data: produtorDeApi(item, contaId) })),
  ])
}

export async function listarPropriedades(contaId = CONTA_PADRAO) {
  const rows = await prisma.propriedade.findMany({
    where: { contaId },
    include: { matriculas: { orderBy: { numero: 'asc' } } },
    orderBy: { nome: 'asc' },
  })
  return rows.map(propriedadeParaApi)
}

function matriculasDeApi(item: PropriedadeCadastro) {
  return (item.matriculas || [])
    .map((m) => ({
      id: String(m.id || '').trim() || undefined,
      numero: String(m.numero || '').trim(),
      cartorio: String(m.cartorio || '').trim(),
      comarca: String(m.comarca || '').trim(),
      areaHa:
        m.areaHa == null || Number.isNaN(Number(m.areaHa)) || Number(m.areaHa) <= 0
          ? null
          : Number(m.areaHa),
    }))
    .filter((m) => m.numero)
}

export async function salvarPropriedades(itens: PropriedadeCadastro[], contaId = CONTA_PADRAO) {
  if (!Array.isArray(itens) || itens.length === 0) return
  const ids = itens.map((item) => item.id).filter(Boolean)
  await prisma.$transaction(async (tx) => {
    await tx.propriedade.deleteMany({
      where: { contaId, id: { notIn: ids } },
    })
    for (const item of itens) {
      const data = propriedadeDeApi(item, contaId)
      await tx.propriedade.upsert({
        where: { id: data.id },
        create: data,
        update: {
          nome: data.nome,
          inscricaoEstadual: data.inscricaoEstadual,
          municipioUf: data.municipioUf,
          areaHa: data.areaHa,
          ativo: data.ativo,
          contaId: data.contaId,
        },
      })
      if (!item.matriculas) continue
      const matriculas = matriculasDeApi(item)
      const keepIds = matriculas.map((m) => m.id).filter(Boolean) as string[]
      await tx.matriculaImovel.deleteMany({
        where: keepIds.length
          ? { propriedadeId: data.id, id: { notIn: keepIds } }
          : { propriedadeId: data.id },
      })
      for (const m of matriculas) {
        const payload = {
          numero: m.numero,
          cartorio: m.cartorio,
          comarca: m.comarca,
          areaHa: m.areaHa,
          propriedadeId: data.id,
        }
        if (m.id) {
          await tx.matriculaImovel.upsert({
            where: { id: m.id },
            create: { id: m.id, ...payload },
            update: payload,
          })
        } else {
          await tx.matriculaImovel.create({ data: payload })
        }
      }
    }
  })
}

export async function criarPropriedade(
  item: { nome: string; inscricaoEstadual?: string; municipioUf?: string; areaHa?: number },
  contaId = CONTA_PADRAO,
): Promise<PropriedadeCadastro> {
  const ie = String(item.inscricaoEstadual || '').trim()
  const digitosIe = ie.replace(/\D/g, '')
  const nome = String(item.nome || '').trim() || (ie ? `Estabelecimento IE ${ie}` : '')
  if (!ie && !nome) throw new Error('Informe a inscrição estadual da propriedade.')
  if (digitosIe.length >= 2) {
    const daConta = await prisma.propriedade.findMany({
      where: { contaId },
      include: { matriculas: { orderBy: { numero: 'asc' } } },
    })
    const porIe = daConta.find((row) => row.inscricaoEstadual.replace(/\D/g, '') === digitosIe)
    if (porIe) return propriedadeParaApi(porIe)
  }
  const existente = nome
    ? await prisma.propriedade.findFirst({
        where: { contaId, nome },
        include: { matriculas: { orderBy: { numero: 'asc' } } },
      })
    : null
  if (existente) return propriedadeParaApi(existente)
  const row = await prisma.propriedade.create({
    data: {
      id: randomUUID(),
      nome,
      inscricaoEstadual: String(item.inscricaoEstadual || '').trim(),
      municipioUf: String(item.municipioUf || '').trim(),
      areaHa: Number(item.areaHa) || 0,
      ativo: true,
      contaId,
    },
    include: { matriculas: true },
  })
  return propriedadeParaApi(row)
}

export async function criarMatriculaImovel(
  dado: {
    propriedadeId: string
    numero: string
    cartorio?: string
    comarca?: string
    areaHa?: number | null
  },
  contaId = CONTA_PADRAO,
) {
  const numero = String(dado.numero || '').trim()
  const propriedadeId = String(dado.propriedadeId || '').trim()
  if (!numero) throw new Error('Informe o número da matrícula.')
  if (!propriedadeId) throw new Error('Vincule uma propriedade antes de adicionar a matrícula.')
  const prop = await prisma.propriedade.findFirst({ where: { id: propriedadeId, contaId } })
  if (!prop) throw new Error('Propriedade não encontrada nesta fazenda.')
  const existente = await prisma.matriculaImovel.findFirst({
    where: { propriedadeId: prop.id, numero },
  })
  const row =
    existente ||
    (await prisma.matriculaImovel.create({
      data: {
        numero,
        cartorio: String(dado.cartorio || '').trim(),
        comarca: String(dado.comarca || '').trim(),
        areaHa:
          dado.areaHa == null || Number.isNaN(Number(dado.areaHa)) || Number(dado.areaHa) <= 0
            ? null
            : Number(dado.areaHa),
        propriedadeId: prop.id,
      },
    }))
  return {
    id: row.id,
    numero: row.numero,
    cartorio: row.cartorio,
    comarca: row.comarca,
    areaHa: row.areaHa,
    propriedadeId: prop.id,
    propriedadeNome: prop.nome,
  }
}

export async function listarClientes(contaId = CONTA_PADRAO) {
  const rows = await prisma.cliente.findMany({
    where: { contaId },
    orderBy: { nome: 'asc' },
  })
  return rows.map(clienteParaApi)
}

export async function salvarClientes(itens: ClienteCadastro[], contaId = CONTA_PADRAO) {
  await prisma.$transaction([
    prisma.cliente.deleteMany({ where: { contaId } }),
    ...itens.map((item) => prisma.cliente.create({ data: clienteDeApi(item, contaId) })),
  ])
}

export async function listarProdutos(contaId = CONTA_PADRAO) {
  const rows = await prisma.produto.findMany({
    where: { contaId },
    orderBy: { descricao: 'asc' },
  })
  return rows.map(produtoParaApi)
}

export async function salvarProdutos(itens: ProdutoCadastro[], contaId = CONTA_PADRAO) {
  await prisma.$transaction([
    prisma.produto.deleteMany({ where: { contaId } }),
    ...itens.map((item) => prisma.produto.create({ data: produtoDeApi(item, contaId) })),
  ])
}

export async function listarNotas(contaId = CONTA_PADRAO) {
  const rows = await prisma.notaFiscal.findMany({
    where: { origemNota: 'EMITIDA', contaId },
    orderBy: { dataEmissao: 'desc' },
  })
  return rows.map(notaParaApi)
}

/** Upsert individual de notas EMITIDA — nunca apaga RECEBIDA_CONTRA nem NfeRecebida. */
export async function salvarNotas(itens: NotaFiscalEmitida[], contaId = CONTA_PADRAO) {
  const produtores = await prisma.produtor.findMany({
    where: { contaId },
    select: { id: true },
  })
  const ids = new Set(produtores.map((item) => item.id))
  const validas = itens.filter((item) => ids.has(item.produtorId))

  await prisma.$transaction(async (tx) => {
    for (const item of validas) {
      const existente = await tx.notaFiscal.findUnique({ where: { id: item.id } })
      if (existente?.origemNota === 'RECEBIDA_CONTRA') continue

      let alvoId = item.id
      const chave = String(item.chaveAcesso || '').replace(/\D/g, '')
      if (chave.length === 44) {
        const porChave = await tx.notaFiscal.findFirst({
          where: {
            chaveAcesso: chave,
            origemNota: 'EMITIDA',
            contaId,
            NOT: { id: item.id },
          },
        })
        if (porChave) alvoId = porChave.id
      }

      const row =
        alvoId === item.id
          ? existente
          : await tx.notaFiscal.findUnique({ where: { id: alvoId } })
      const data = dadosNotaEmitida({ ...item, id: alvoId }, row, contaId)
      await tx.notaFiscal.upsert({
        where: { id: alvoId },
        create: data,
        update: data,
      })
    }
  })
}

export async function upsertNota(item: NotaFiscalEmitida, contaId = CONTA_PADRAO) {
  const existente = await prisma.notaFiscal.findUnique({ where: { id: item.id } })
  if (existente?.origemNota === 'RECEBIDA_CONTRA') {
    throw new Error('Não é permitido alterar NF-e de Compras (RECEBIDA_CONTRA) por esta rota.')
  }

  let alvoId = item.id
  const chave = String(item.chaveAcesso || '').replace(/\D/g, '')
  if (chave.length === 44) {
    const porChave = await prisma.notaFiscal.findFirst({
      where: {
        chaveAcesso: chave,
        origemNota: 'EMITIDA',
        contaId,
        NOT: { id: item.id },
      },
    })
    if (porChave) alvoId = porChave.id
  }

  const row =
    alvoId === item.id
      ? existente
      : await prisma.notaFiscal.findUnique({ where: { id: alvoId } })
  if (row?.origemNota === 'RECEBIDA_CONTRA') {
    throw new Error('Não é permitido alterar NF-e de Compras (RECEBIDA_CONTRA) por esta rota.')
  }

  const data = dadosNotaEmitida({ ...item, id: alvoId }, row, contaId)
  const statusAnterior = row?.status
  await prisma.notaFiscal.upsert({
    where: { id: alvoId },
    create: data,
    update: data,
  })

  // Colheita → Estoque → NF-e venda: baixa automática ao autorizar saída
  const tipo = String(item.tipo || item.tipoDocumento || '').toLowerCase()
  if (
    item.status === 'AUTORIZADA' &&
    statusAnterior !== 'AUTORIZADA' &&
    (tipo === 'saida' || tipo === 'saída') &&
    Array.isArray(item.produtos)
  ) {
    const itensBaixa = item.produtos
      .filter((p) => p.itemEstoqueId && Number(p.quantidade) > 0)
      .map((p) => ({
        itemEstoqueId: String(p.itemEstoqueId),
        quantidade: Number(p.quantidade),
        valorUnitario: Number(p.valorUnitario) || 0,
      }))
    if (itensBaixa.length) {
      try {
        const { baixarEstoqueVendaNfe } = await import('@/lib/estoque-venda-nfe')
        await baixarEstoqueVendaNfe({
          contaId,
          notaFiscalId: alvoId,
          itens: itensBaixa,
        })
      } catch (erro) {
        console.error('[estoque-venda-nfe]', erro)
        throw erro instanceof Error
          ? erro
          : new Error('Falha ao baixar estoque da NF-e autorizada.')
      }
    }
  }

  // Cancelamento: devolve estoque baixado na autorização
  if (
    item.status === 'CANCELADA' &&
    statusAnterior !== 'CANCELADA' &&
    (tipo === 'saida' || tipo === 'saída')
  ) {
    try {
      const { estornarEstoqueVendaNfe } = await import('@/lib/estoque-venda-nfe')
      await estornarEstoqueVendaNfe({ contaId, notaFiscalId: alvoId })
    } catch (erro) {
      console.error('[estorno-estoque-venda-nfe]', erro)
    }
  }
}

/** Exclusão cirúrgica — só remove notas EMITIDA. */
export async function excluirNotaEmitida(id: string, contaId?: string) {
  const nota = await prisma.notaFiscal.findUnique({ where: { id } })
  if (!nota) return { ok: false as const, motivo: 'nao_encontrada' as const }
  if (nota.origemNota === 'RECEBIDA_CONTRA') {
    return { ok: false as const, motivo: 'protegida' as const }
  }
  if (contaId && nota.contaId && nota.contaId !== contaId) {
    return { ok: false as const, motivo: 'outra_conta' as const }
  }
  try {
    const { estornarEstoqueVendaNfe } = await import('@/lib/estoque-venda-nfe')
    await estornarEstoqueVendaNfe({
      contaId: contaId || nota.contaId || undefined,
      notaFiscalId: id,
    })
  } catch (erro) {
    console.error('[estorno-estoque-venda-nfe]', erro)
  }
  await prisma.notaFiscal.delete({ where: { id } })
  return { ok: true as const }
}
