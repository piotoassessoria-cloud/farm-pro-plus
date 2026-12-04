import { mkdir, readFile, stat, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/db'
import {
  categoriaPermiteSubcategoriaCadastro,
  categoriaValida,
  ordenarVinculosDocumento,
  type DocumentoDto,
  type DocumentoSubcategoriaDto,
  type DocumentoVinculoDto,
  type TipoVinculoDocumento,
} from '@/lib/documentos-constantes'

export {
  CATEGORIAS_DOCUMENTO,
  SUBCATEGORIAS_POR_CATEGORIA,
  categoriaPermiteSubcategoriaCadastro,
  categoriaValida,
  rotuloCategoria,
  type CategoriaDocumento,
  type DocumentoDto,
  type DocumentoSubcategoriaDto,
  type DocumentoVinculoDto,
  type TipoVinculoDocumento,
} from '@/lib/documentos-constantes'

const TIPOS_VINCULO: TipoVinculoDocumento[] = ['PROPRIEDADE', 'VEICULO', 'FUNCIONARIO', 'MATRICULA']

export type VinculoDocumentoInput = { tipo: TipoVinculoDocumento; alvoId: string }

export function vinculosDeFormData(form: FormData): VinculoDocumentoInput[] {
  const pares: Array<[TipoVinculoDocumento, string]> = [
    ['PROPRIEDADE', 'vinculoPropriedadeIds'],
    ['VEICULO', 'vinculoVeiculoIds'],
    ['FUNCIONARIO', 'vinculoFuncionarioIds'],
    ['MATRICULA', 'vinculoMatriculaIds'],
  ]
  const lista: VinculoDocumentoInput[] = []
  for (const [tipo, chave] of pares) {
    for (const bruto of form.getAll(chave)) {
      const alvoId = String(bruto || '').trim()
      if (alvoId) lista.push({ tipo, alvoId })
    }
  }
  return lista
}

function normalizarVinculos(lista?: VinculoDocumentoInput[] | null): VinculoDocumentoInput[] {
  const vistos = new Set<string>()
  const saida: VinculoDocumentoInput[] = []
  for (const item of lista || []) {
    const tipo = String(item.tipo || '').toUpperCase() as TipoVinculoDocumento
    const alvoId = String(item.alvoId || '').trim()
    if (!TIPOS_VINCULO.includes(tipo) || !alvoId) continue
    const chave = `${tipo}:${alvoId}`
    if (vistos.has(chave)) continue
    vistos.add(chave)
    saida.push({ tipo, alvoId })
  }
  return saida
}

export const MIME_PERMITIDOS = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
])

const EXT_POR_MIME: Record<string, string> = {
  'application/pdf': '.pdf',
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/webp': '.webp',
}

const PASTA_UPLOAD = path.join(process.cwd(), 'public', 'uploads', 'documentos')
const LIMITE_BYTES = 20 * 1024 * 1024

const includeDocumento = {
  propriedade: { select: { id: true, nome: true } },
  veiculo: { select: { id: true, placa: true, modelo: true, marca: true } },
  funcionario: { select: { id: true, nome: true } },
  vinculos: true,
} as const

function nomeSeguro(original: string) {
  const base = path
    .basename(original || 'arquivo')
    .replace(/[^\w.\-]+/g, '_')
    .slice(0, 80)
  return base || 'arquivo'
}

export async function salvarArquivoDocumento(file: File) {
  const mime = (file.type || '').toLowerCase()
  if (!MIME_PERMITIDOS.has(mime)) {
    throw new Error('Formato não permitido. Use PDF, PNG, JPG ou WebP.')
  }
  const buf = Buffer.from(await file.arrayBuffer())
  if (buf.length === 0) throw new Error('Arquivo vazio.')
  if (buf.length > LIMITE_BYTES) throw new Error('Arquivo acima de 20 MB.')

  await mkdir(PASTA_UPLOAD, { recursive: true })
  const ext = EXT_POR_MIME[mime] || path.extname(file.name) || ''
  const nome = `${Date.now()}-${randomUUID().slice(0, 8)}-${nomeSeguro(file.name.replace(/\.[^.]+$/, ''))}${ext}`
  const destino = path.join(PASTA_UPLOAD, nome)
  await writeFile(destino, buf)

  const caminhoPublico = `/uploads/documentos/${nome}`
  return {
    caminhoArquivo: caminhoPublico,
    nomeArquivo: file.name || nome,
    mimeType: mime,
    tamanhoBytes: buf.length,
    caminhoAbsoluto: destino,
  }
}

export function caminhoAbsolutoPublico(caminhoArquivo: string) {
  const relativo = caminhoArquivo.replace(/^\/+/, '').replace(/\//g, path.sep)
  const abs = path.resolve(process.cwd(), 'public', relativo)
  const raiz = path.resolve(process.cwd(), 'public', 'uploads', 'documentos')
  if (!abs.startsWith(raiz)) throw new Error('Caminho de arquivo inválido.')
  return abs
}

export async function removerArquivoDocumento(caminhoArquivo: string) {
  try {
    const abs = caminhoAbsolutoPublico(caminhoArquivo)
    await unlink(abs)
  } catch {
    // arquivo já ausente — segue exclusão do registro
  }
}

function statusVencimento(dataValidade: Date | null): {
  statusVencimento: DocumentoDto['statusVencimento']
  diasParaVencer: number | null
} {
  if (!dataValidade) return { statusVencimento: 'sem_validade', diasParaVencer: null }
  const hoje = new Date()
  hoje.setHours(0, 0, 0, 0)
  const alvo = new Date(dataValidade)
  alvo.setHours(0, 0, 0, 0)
  const dias = Math.round((alvo.getTime() - hoje.getTime()) / 86_400_000)
  if (dias < 0) return { statusVencimento: 'vencido', diasParaVencer: dias }
  if (dias <= 30) return { statusVencimento: 'proximo', diasParaVencer: dias }
  return { statusVencimento: 'ok', diasParaVencer: dias }
}

type DocumentoComRelacoes = Prisma.DocumentoGetPayload<{
  include: {
    propriedade: { select: { id: true; nome: true } }
    veiculo: { select: { id: true; placa: true; modelo: true; marca: true } }
    funcionario: { select: { id: true; nome: true } }
    vinculos: true
  }
}>

export function documentoParaDto(
  row: DocumentoComRelacoes,
  meta?: { nomeConta?: string | null; vinculos?: DocumentoVinculoDto[] },
): DocumentoDto {
  const venc = statusVencimento(row.dataValidade)
  const vinculos =
    meta?.vinculos ||
    (row.vinculos || []).map((v) => ({
      tipo: v.tipo as TipoVinculoDocumento,
      alvoId: v.alvoId,
      label: v.alvoId,
    }))
  return {
    id: row.id,
    titulo: row.titulo,
    categoria: row.categoria,
    subcategoria: row.subcategoria,
    caminhoArquivo: row.caminhoArquivo,
    nomeArquivo: row.nomeArquivo,
    mimeType: row.mimeType,
    tamanhoBytes: row.tamanhoBytes,
    dataValidade: row.dataValidade ? row.dataValidade.toISOString().slice(0, 10) : null,
    areaDeclaradaHa: row.areaDeclaradaHa == null ? null : Number(row.areaDeclaradaHa),
    dataEmissao: row.dataEmissao ? row.dataEmissao.toISOString().slice(0, 10) : null,
    propriedadeId: row.propriedadeId,
    veiculoId: row.veiculoId,
    funcionarioId: row.funcionarioId,
    vinculos,
    contaId: row.contaId,
    nomeConta: meta?.nomeConta ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    propriedade: row.propriedade,
    veiculo: row.veiculo,
    funcionario: row.funcionario,
    ...venc,
  }
}

async function rotulosVinculos(
  vinculos: Array<{ tipo: string; alvoId: string }>,
): Promise<DocumentoVinculoDto[]> {
  const propIds = [...new Set(vinculos.filter((v) => v.tipo === 'PROPRIEDADE').map((v) => v.alvoId))]
  const veicIds = [...new Set(vinculos.filter((v) => v.tipo === 'VEICULO').map((v) => v.alvoId))]
  const funcIds = [...new Set(vinculos.filter((v) => v.tipo === 'FUNCIONARIO').map((v) => v.alvoId))]
  const matIds = [...new Set(vinculos.filter((v) => v.tipo === 'MATRICULA').map((v) => v.alvoId))]
  const [props, veics, funcs, mats] = await Promise.all([
    propIds.length
      ? prisma.propriedade.findMany({ where: { id: { in: propIds } }, select: { id: true, nome: true } })
      : Promise.resolve([]),
    veicIds.length
      ? prisma.veiculo.findMany({
          where: { id: { in: veicIds } },
          select: { id: true, placa: true, modelo: true },
        })
      : Promise.resolve([]),
    funcIds.length
      ? prisma.funcionario.findMany({ where: { id: { in: funcIds } }, select: { id: true, nome: true } })
      : Promise.resolve([]),
    matIds.length
      ? prisma.matriculaImovel.findMany({
          where: { id: { in: matIds } },
          select: { id: true, numero: true, propriedade: { select: { nome: true } } },
        })
      : Promise.resolve([]),
  ])
  const nomeProp = new Map(props.map((p) => [p.id, p.nome]))
  const nomeVeic = new Map(veics.map((v) => [v.id, `${v.placa}${v.modelo ? ` · ${v.modelo}` : ''}`]))
  const nomeFunc = new Map(funcs.map((f) => [f.id, f.nome]))
  const nomeMat = new Map(
    mats.map((m) => [
      m.id,
      m.propriedade?.nome ? `Matrícula ${m.numero} · ${m.propriedade.nome}` : `Matrícula ${m.numero}`,
    ]),
  )
  return vinculos.map((v) => {
    const tipo = v.tipo as TipoVinculoDocumento
    const label =
      tipo === 'PROPRIEDADE'
        ? nomeProp.get(v.alvoId) || ''
        : tipo === 'VEICULO'
          ? nomeVeic.get(v.alvoId) || ''
          : tipo === 'FUNCIONARIO'
            ? nomeFunc.get(v.alvoId) || ''
            : nomeMat.get(v.alvoId) || ''
    return { tipo, alvoId: v.alvoId, label }
  })
}

async function gravarVinculos(documentoId: string, vinculos: VinculoDocumentoInput[]) {
  await prisma.documentoVinculo.deleteMany({ where: { documentoId } })
  if (!vinculos.length) return
  await prisma.documentoVinculo.createMany({
    data: normalizarVinculos(vinculos).map((v) => ({
      id: randomUUID(),
      documentoId,
      tipo: v.tipo,
      alvoId: v.alvoId,
    })),
  })
}

function legadoDosVinculos(vinculos: VinculoDocumentoInput[]) {
  return {
    propriedadeId: vinculos.find((v) => v.tipo === 'PROPRIEDADE')?.alvoId || null,
    veiculoId: vinculos.find((v) => v.tipo === 'VEICULO')?.alvoId || null,
    funcionarioId: vinculos.find((v) => v.tipo === 'FUNCIONARIO')?.alvoId || null,
  }
}

async function propriedadeIdDasMatriculas(vinculos: VinculoDocumentoInput[]) {
  const ids = vinculos.filter((v) => v.tipo === 'MATRICULA').map((v) => v.alvoId)
  if (!ids.length) return null
  const row = await prisma.matriculaImovel.findFirst({
    where: { id: { in: ids } },
    select: { propriedadeId: true },
  })
  return row?.propriedadeId || null
}

function vinculosEfetivos(dado: {
  categoria?: string
  vinculos?: VinculoDocumentoInput[] | null
  propriedadeId?: string | null
  veiculoId?: string | null
  funcionarioId?: string | null
}) {
  if (dado.categoria === 'CONTRATOS') {
    return normalizarVinculos((dado.vinculos || []).filter((v) => v.tipo !== 'PROPRIEDADE'))
  }
  if (dado.categoria === 'PROPRIEDADES') {
    return normalizarVinculos((dado.vinculos || []).filter((v) => v.tipo === 'MATRICULA'))
  }
  return normalizarVinculos([
    dado.propriedadeId ? { tipo: 'PROPRIEDADE', alvoId: dado.propriedadeId } : null,
    dado.veiculoId ? { tipo: 'VEICULO', alvoId: dado.veiculoId } : null,
    dado.funcionarioId ? { tipo: 'FUNCIONARIO', alvoId: dado.funcionarioId } : null,
  ].filter(Boolean) as VinculoDocumentoInput[])
}

async function carregarDocumentoDto(id: string, nomeConta?: string | null): Promise<DocumentoDto> {
  const row = await prisma.documento.findUnique({ where: { id }, include: includeDocumento })
  if (!row) throw new Error('Documento não encontrado.')
  const vinculos = ordenarVinculosDocumento(await rotulosVinculos(row.vinculos))
  return documentoParaDto(row, { nomeConta, vinculos })
}

export async function listarDocumentos(filtro?: {
  contaId?: string
  categoria?: string | null
  busca?: string | null
  /** Admin da conta principal enxerga anexos de todas as contas isoladas. */
  todasContas?: boolean
}) {
  const where: Prisma.DocumentoWhereInput = {}
  if (!filtro?.todasContas) {
    where.contaId = filtro?.contaId || 'default'
  }
  if (filtro?.categoria && categoriaValida(filtro.categoria)) {
    where.categoria = filtro.categoria
  }
  const busca = String(filtro?.busca || '').trim()
  if (busca) {
    where.OR = [
      { titulo: { contains: busca } },
      { subcategoria: { contains: busca } },
      { nomeArquivo: { contains: busca } },
    ]
  }

  const rows = await prisma.documento.findMany({
    where,
    include: includeDocumento,
    orderBy: [{ createdAt: 'desc' }, { dataValidade: 'asc' }],
  })
  const contaIds = [...new Set(rows.map((r) => r.contaId).filter(Boolean))]
  const contas =
    contaIds.length > 0
      ? await prisma.conta.findMany({
          where: { id: { in: contaIds } },
          select: { id: true, nome: true },
        })
      : []
  const nomePorConta = new Map(contas.map((c) => [c.id, c.nome]))
  const rotulados = await rotulosVinculos(rows.flatMap((row) => row.vinculos))
  let cursor = 0

  return rows.map((row) => {
    const vinculos = ordenarVinculosDocumento(rotulados.slice(cursor, cursor + row.vinculos.length))
    cursor += row.vinculos.length
    return documentoParaDto(row, {
      nomeConta:
        nomePorConta.get(row.contaId) ||
        (row.contaId === 'default' ? 'Conta principal' : row.contaId),
      vinculos,
    })
  })
}

function mimePorExtensao(ext: string) {
  const e = ext.toLowerCase()
  if (e === '.png') return 'image/png'
  if (e === '.jpg' || e === '.jpeg') return 'image/jpeg'
  if (e === '.webp') return 'image/webp'
  return 'application/pdf'
}

/**
 * Garante registro em Documentos → Financeiro (COMPROVANTES).
 * Aceita caminho já em /uploads/documentos ou arquivo antigo em data/transportes/comprovantes.
 */
export async function garantirDocumentoComprovante(opcoes: {
  caminhoOrigem: string
  titulo: string
  dataEmissao?: string | null
  veiculoId?: string | null
  veiculoPlaca?: string | null
  /** Conta do produtor — sem isso o anexo cai em `default` e some na listagem. */
  contaId?: string | null
  /** Padrão: Recibos. Use "Ordens de serviço" para OS. */
  subcategoria?: string | null
}) {
  const origem = String(opcoes.caminhoOrigem || '').trim().replace(/\\/g, '/')
  if (!origem) return null
  const subcategoria = String(opcoes.subcategoria || 'Recibos').trim() || 'Recibos'
  const contaId = String(opcoes.contaId || '').trim() || 'default'

  const includeDoc = includeDocumento

  async function alinharContaSePreciso(
    row: Prisma.DocumentoGetPayload<{ include: typeof includeDoc }>,
  ) {
    const precisaSub = row.subcategoria !== subcategoria
    const precisaConta = contaId !== 'default' && row.contaId !== contaId
    if (!precisaSub && !precisaConta) return documentoParaDto(row)
    const atualizado = await prisma.documento.update({
      where: { id: row.id },
      data: {
        ...(precisaSub ? { subcategoria } : {}),
        ...(precisaConta ? { contaId } : {}),
      },
      include: includeDoc,
    })
    return documentoParaDto(atualizado)
  }

  const ja = await prisma.documento.findFirst({
    where: { caminhoArquivo: origem, categoria: 'COMPROVANTES' },
    include: includeDoc,
  })
  if (ja) return alinharContaSePreciso(ja)

  let caminhoPublico = origem
  let nomeArquivo = path.basename(origem)
  let mimeType = mimePorExtensao(path.extname(origem))
  let tamanhoBytes = 0

  if (origem.startsWith('data/transportes/')) {
    const absOrigem = path.resolve(/* turbopackIgnore: true */ process.cwd(), origem)
    const raiz = path.resolve(/* turbopackIgnore: true */ process.cwd(), 'data', 'transportes')
    if (!absOrigem.startsWith(raiz)) throw new Error('Caminho de comprovante inválido.')
    const buf = await readFile(absOrigem)
    await mkdir(PASTA_UPLOAD, { recursive: true })
    const ext = path.extname(nomeArquivo) || '.pdf'
    const nome = `${Date.now()}-${randomUUID().slice(0, 8)}-${nomeSeguro(
      nomeArquivo.replace(/\.[^.]+$/, ''),
    )}${ext}`
    await writeFile(path.join(PASTA_UPLOAD, nome), buf)
    caminhoPublico = `/uploads/documentos/${nome}`
    tamanhoBytes = buf.length
    mimeType = mimePorExtensao(ext)
    nomeArquivo = path.basename(origem)
  } else if (origem.startsWith('/uploads/documentos/')) {
    const porCaminho = await prisma.documento.findFirst({
      where: { caminhoArquivo: origem },
      include: includeDoc,
    })
    if (porCaminho) return alinharContaSePreciso(porCaminho)
    try {
      const abs = caminhoAbsolutoPublico(origem)
      tamanhoBytes = (await stat(abs)).size
    } catch {
      tamanhoBytes = 0
    }
  } else {
    return null
  }

  let veiculoId = opcoes.veiculoId || null
  if (!veiculoId && opcoes.veiculoPlaca) {
    const placa = String(opcoes.veiculoPlaca).replace(/[^A-Za-z0-9]/g, '').toUpperCase()
    const veiculo = await prisma.veiculo.findFirst({
      where: {
        OR: [{ placa }, { placa: opcoes.veiculoPlaca }],
        ...(contaId !== 'default' ? { contaId } : {}),
      },
      select: { id: true, contaId: true },
    })
    veiculoId = veiculo?.id || null
  }

  return criarDocumento({
    titulo: opcoes.titulo.trim() || nomeArquivo,
    categoria: 'COMPROVANTES',
    subcategoria,
    caminhoArquivo: caminhoPublico,
    nomeArquivo,
    mimeType,
    tamanhoBytes,
    dataEmissao: opcoes.dataEmissao || null,
    veiculoId,
    contaId,
  })
}

/** Migra comprovantes/recibos/OS de despesas para Documentos/Financeiro. */
export async function sincronizarComprovantesDespesasParaDocumentos() {
  const despesas = await prisma.despesaTransporte.findMany({
    where: {
      OR: [
        { NOT: { comprovante: null } },
        { NOT: { reciboArquivo: null } },
        { NOT: { ordemServicoArquivo: null } },
      ],
    },
    select: {
      id: true,
      comprovante: true,
      reciboArquivo: true,
      ordemServicoArquivo: true,
      detalheDespesa: true,
      veiculoPlaca: true,
      data: true,
      reciboNf: true,
      contaId: true,
    },
  })
  let criados = 0
  let atualizados = 0
  let processados = 0
  function parseCaminhosAnexo(raw: string | null | undefined): string[] {
    if (!raw?.trim()) return []
    try {
      const parsed = JSON.parse(raw) as unknown
      if (Array.isArray(parsed)) {
        return parsed.map((p) => String(p || '').trim()).filter(Boolean)
      }
    } catch {
      /* legado */
    }
    const unico = String(raw).trim()
    return unico ? [unico] : []
  }

  for (const d of despesas) {
    const dataIso = d.data.toISOString().slice(0, 10)
    const baseTitulo = `${dataIso} · ${d.veiculoPlaca || 'SEM-PLACA'} · ${d.detalheDespesa || d.reciboNf || 'Comprovante'}`
    const anexos: {
      campo: 'comprovante' | 'reciboArquivo' | 'ordemServicoArquivo'
      caminhos: string[]
      sub: string
      prefixo: string
    }[] = [
      { campo: 'comprovante', caminhos: parseCaminhosAnexo(d.comprovante), sub: 'Comprovantes', prefixo: '' },
      { campo: 'reciboArquivo', caminhos: parseCaminhosAnexo(d.reciboArquivo), sub: 'Recibos', prefixo: '' },
      {
        campo: 'ordemServicoArquivo',
        caminhos: parseCaminhosAnexo(d.ordemServicoArquivo),
        sub: 'Ordens de serviço',
        prefixo: 'OS · ',
      },
    ]
    for (const anexo of anexos) {
      if (!anexo.caminhos.length) continue
      const novos: string[] = []
      let mudou = false
      for (const caminho of anexo.caminhos) {
        processados += 1
        try {
          const doc = await garantirDocumentoComprovante({
            caminhoOrigem: caminho,
            titulo: `${anexo.prefixo}${baseTitulo}`.slice(0, 180),
            dataEmissao: dataIso,
            veiculoPlaca: d.veiculoPlaca,
            contaId: d.contaId,
            subcategoria: anexo.sub,
          })
          if (!doc) {
            novos.push(caminho)
            continue
          }
          if (doc.caminhoArquivo !== caminho) mudou = true
          novos.push(doc.caminhoArquivo)
          criados += 1
        } catch {
          novos.push(caminho)
        }
      }
      if (mudou) {
        await prisma.despesaTransporte.update({
          where: { id: d.id },
          data: {
            [anexo.campo]: novos.length === 1 ? novos[0] : JSON.stringify(novos),
          },
        })
        atualizados += 1
      }
    }
  }
  return { processados, sincronizados: criados, caminhosAtualizados: atualizados }
}

function metadadosDocumento(dado: {
  titulo: string
  categoria: string
  subcategoria?: string
  dataValidade?: string | null
  areaDeclaradaHa?: number | null
  dataEmissao?: string | null
  propriedadeId?: string | null
  veiculoId?: string | null
  funcionarioId?: string | null
}) {
  if (!categoriaValida(dado.categoria)) throw new Error('Categoria inválida.')
  const titulo = dado.titulo.trim()
  if (!titulo) throw new Error('Informe o título do documento.')

  const ehPropriedade = dado.categoria === 'PROPRIEDADES'
  const ehComprovante = dado.categoria === 'COMPROVANTES'
  const ehMaquinario = dado.categoria === 'MAQUINARIOS'
  const area =
    ehPropriedade && dado.areaDeclaradaHa != null && Number.isFinite(Number(dado.areaDeclaradaHa))
      ? Number(dado.areaDeclaradaHa)
      : null
  const emissao =
    (ehPropriedade || ehComprovante) && dado.dataEmissao
      ? new Date(`${dado.dataEmissao}T12:00:00`)
      : null

  const propriedadeId = ehPropriedade || ehMaquinario ? dado.propriedadeId || null : null
  const veiculoId = dado.categoria === 'VEICULOS' || ehComprovante ? dado.veiculoId || null : null
  const funcionarioId = dado.categoria === 'FUNCIONARIOS' ? dado.funcionarioId || null : null

  return {
    titulo,
    categoria: dado.categoria,
    subcategoria: String(dado.subcategoria || (ehComprovante ? 'Comprovantes' : '')).trim(),
    dataValidade: dado.dataValidade ? new Date(`${dado.dataValidade}T12:00:00`) : null,
    areaDeclaradaHa: area,
    dataEmissao: emissao,
    propriedadeId,
    veiculoId,
    funcionarioId,
  }
}

export async function criarDocumento(dado: {
  titulo: string
  categoria: string
  subcategoria?: string
  caminhoArquivo: string
  nomeArquivo: string
  mimeType: string
  tamanhoBytes: number
  dataValidade?: string | null
  areaDeclaradaHa?: number | null
  dataEmissao?: string | null
  propriedadeId?: string | null
  veiculoId?: string | null
  funcionarioId?: string | null
  vinculos?: VinculoDocumentoInput[] | null
  contaId?: string | null
}) {
  const meta = metadadosDocumento(dado)
  const vinculos = vinculosEfetivos(dado)
  const legado = legadoDosVinculos(vinculos)
  const propriedadeDaMatricula = await propriedadeIdDasMatriculas(vinculos)

  let contaId = String(dado.contaId || '').trim() || 'default'
  if (contaId === 'default' && (legado.veiculoId || meta.veiculoId)) {
    const veiculo = await prisma.veiculo.findUnique({
      where: { id: legado.veiculoId || meta.veiculoId || '' },
      select: { contaId: true },
    })
    if (veiculo?.contaId) contaId = veiculo.contaId
  }

  const row = await prisma.documento.create({
    data: {
      ...meta,
      ...legado,
      propriedadeId: propriedadeDaMatricula || legado.propriedadeId || meta.propriedadeId,
      caminhoArquivo: dado.caminhoArquivo,
      nomeArquivo: dado.nomeArquivo,
      mimeType: dado.mimeType,
      tamanhoBytes: dado.tamanhoBytes,
      contaId,
    },
    include: includeDocumento,
  })
  await gravarVinculos(row.id, vinculos)
  return carregarDocumentoDto(row.id)
}

export async function atualizarDocumento(
  id: string,
  dado: {
    titulo: string
    categoria: string
    subcategoria?: string
    dataValidade?: string | null
    areaDeclaradaHa?: number | null
    dataEmissao?: string | null
    propriedadeId?: string | null
    veiculoId?: string | null
    funcionarioId?: string | null
    vinculos?: VinculoDocumentoInput[] | null
    arquivo?: {
      caminhoArquivo: string
      nomeArquivo: string
      mimeType: string
      tamanhoBytes: number
    } | null
  },
  opcoes: { contaId: string; admin?: boolean },
) {
  const existente = await prisma.documento.findFirst({
    where: opcoes.admin ? { id } : { id, contaId: opcoes.contaId },
  })
  if (!existente) throw new Error('Documento não encontrado nesta conta.')

  const meta = metadadosDocumento(dado)
  const vinculos = vinculosEfetivos(dado)
  const legado = legadoDosVinculos(vinculos)
  const propriedadeDaMatricula = await propriedadeIdDasMatriculas(vinculos)
  const arquivo = dado.arquivo
    ? {
        caminhoArquivo: dado.arquivo.caminhoArquivo,
        nomeArquivo: dado.arquivo.nomeArquivo,
        mimeType: dado.arquivo.mimeType,
        tamanhoBytes: dado.arquivo.tamanhoBytes,
      }
    : {}

  await prisma.documento.update({
    where: { id },
    data: {
      ...meta,
      ...legado,
      propriedadeId: propriedadeDaMatricula || legado.propriedadeId || meta.propriedadeId,
      ...arquivo,
    },
  })
  await gravarVinculos(id, vinculos)

  if (dado.arquivo && existente.caminhoArquivo && existente.caminhoArquivo !== dado.arquivo.caminhoArquivo) {
    await removerArquivoDocumento(existente.caminhoArquivo)
  }

  return carregarDocumentoDto(id)
}

export async function excluirDocumento(id: string, opcoes?: { contaId?: string; admin?: boolean }) {
  const where =
    opcoes?.admin || !opcoes?.contaId ? { id } : { id, contaId: opcoes.contaId }
  const row = await prisma.documento.findFirst({ where })
  if (!row) return null
  await removerArquivoDocumento(row.caminhoArquivo)
  await prisma.documento.delete({ where: { id } })
  return row
}

export async function listarSubcategoriasDocumento(categoria?: string | null) {
  const where =
    categoria && categoriaValida(categoria) ? { categoria } : undefined
  const rows = await prisma.documentoSubcategoria.findMany({
    where,
    orderBy: [{ categoria: 'asc' }, { nome: 'asc' }],
  })
  return rows.map(
    (row): DocumentoSubcategoriaDto => ({
      id: row.id,
      categoria: row.categoria,
      nome: row.nome,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }),
  )
}

export async function criarSubcategoriaDocumento(dado: { categoria: string; nome: string }) {
  if (!categoriaValida(dado.categoria)) throw new Error('Categoria inválida.')
  if (!categoriaPermiteSubcategoriaCadastro(dado.categoria)) {
    throw new Error('Esta categoria não permite cadastrar subcategorias.')
  }
  const nome = dado.nome.trim()
  if (!nome) throw new Error('Informe o nome da subcategoria.')

  try {
    const row = await prisma.documentoSubcategoria.create({
      data: { categoria: dado.categoria, nome },
    })
    return {
      id: row.id,
      categoria: row.categoria,
      nome: row.nome,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    } satisfies DocumentoSubcategoriaDto
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && (error as { code: string }).code === 'P2002') {
      throw new Error('Essa subcategoria já existe nesta categoria.')
    }
    throw error
  }
}

export async function excluirSubcategoriaDocumento(id: string) {
  const row = await prisma.documentoSubcategoria.findUnique({ where: { id } })
  if (!row) return null
  await prisma.documentoSubcategoria.delete({ where: { id } })
  return row
}
