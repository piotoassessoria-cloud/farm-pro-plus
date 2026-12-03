import { mkdir, readFile, stat, writeFile } from 'fs/promises'
import path from 'path'
import { randomUUID } from 'crypto'
import { prisma } from '@/lib/db'
import { parseAetsEstaduais, type AetEstadualDto } from '@/lib/conjunto-aet'
import { dataCalendarioOuAgora } from '@/lib/plantio'

const PASTA_UPLOAD = path.join(process.cwd(), 'public', 'uploads', 'documentos')

function nomeSeguro(nome: string) {
  return nome
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .slice(0, 80)
}

function mimePorExtensao(ext: string) {
  const e = ext.toLowerCase()
  if (e === '.pdf') return 'application/pdf'
  if (e === '.png') return 'image/png'
  if (e === '.jpg' || e === '.jpeg') return 'image/jpeg'
  if (e === '.webp') return 'image/webp'
  return 'application/octet-stream'
}

async function resolverCaminhoPublico(origem: string) {
  const src = String(origem || '').trim().replace(/\\/g, '/')
  if (!src) return null
  if (src.startsWith('/uploads/documentos/')) {
    let tamanhoBytes = 0
    try {
      tamanhoBytes = (await stat(path.join(process.cwd(), 'public', src.replace(/^\//, '')))).size
    } catch {
      tamanhoBytes = 0
    }
    return {
      caminhoArquivo: src,
      nomeArquivo: path.basename(src),
      mimeType: mimePorExtensao(path.extname(src)),
      tamanhoBytes,
    }
  }
  if (src.startsWith('data/transportes/')) {
    // Segmentos explícitos evitam file-tracing amplo do Turbopack (path.resolve(cwd, src dinâmico)).
    const relativo = src.slice('data/transportes/'.length).replace(/^[/\\]+/, '')
    const partes = relativo.split(/[/\\]+/).filter(Boolean)
    if (!partes.length || partes.some((p) => p === '..')) return null
    const absOrigem = path.join(process.cwd(), 'data', 'transportes', ...partes)
    const raiz = path.join(process.cwd(), 'data', 'transportes')
    if (!absOrigem.startsWith(raiz + path.sep) && absOrigem !== raiz) return null
    const buf = await readFile(absOrigem)
    await mkdir(PASTA_UPLOAD, { recursive: true })
    const nomeArquivo = path.basename(src)
    const ext = path.extname(nomeArquivo) || '.pdf'
    const nome = `${Date.now()}-${randomUUID().slice(0, 8)}-${nomeSeguro(
      nomeArquivo.replace(/\.[^.]+$/, ''),
    )}${ext}`
    await writeFile(path.join(PASTA_UPLOAD, nome), buf)
    return {
      caminhoArquivo: `/uploads/documentos/${nome}`,
      nomeArquivo,
      mimeType: mimePorExtensao(ext),
      tamanhoBytes: buf.length,
    }
  }
  return null
}

async function upsertPorOrigem(opcoes: {
  contaId: string
  origemKey: string
  titulo: string
  categoria: 'VEICULOS' | 'FUNCIONARIOS'
  subcategoria: string
  caminhoOrigem: string | null | undefined
  dataValidade?: string | Date | null
  veiculoId?: string | null
  funcionarioId?: string | null
}) {
  const key = opcoes.origemKey
  if (!opcoes.caminhoOrigem) {
    // remove espelho se arquivo foi limpo
    await prisma.documento.deleteMany({
      where: { contaId: opcoes.contaId, origemConjuntoKey: key },
    })
    return null
  }
  const arquivo = await resolverCaminhoPublico(opcoes.caminhoOrigem)
  if (!arquivo) return null

  const dataValidade = opcoes.dataValidade
    ? typeof opcoes.dataValidade === 'string'
      ? dataCalendarioOuAgora(opcoes.dataValidade)
      : opcoes.dataValidade
    : null

  const existente = await prisma.documento.findFirst({
    where: { contaId: opcoes.contaId, origemConjuntoKey: key },
  })
  if (existente) {
    return prisma.documento.update({
      where: { id: existente.id },
      data: {
        titulo: opcoes.titulo.slice(0, 180),
        categoria: opcoes.categoria,
        subcategoria: opcoes.subcategoria,
        caminhoArquivo: arquivo.caminhoArquivo,
        nomeArquivo: arquivo.nomeArquivo,
        mimeType: arquivo.mimeType,
        tamanhoBytes: arquivo.tamanhoBytes,
        dataValidade,
        veiculoId: opcoes.veiculoId || null,
        funcionarioId: opcoes.funcionarioId || null,
      },
    })
  }
  return prisma.documento.create({
    data: {
      id: randomUUID(),
      titulo: opcoes.titulo.slice(0, 180),
      categoria: opcoes.categoria,
      subcategoria: opcoes.subcategoria,
      caminhoArquivo: arquivo.caminhoArquivo,
      nomeArquivo: arquivo.nomeArquivo,
      mimeType: arquivo.mimeType,
      tamanhoBytes: arquivo.tamanhoBytes,
      dataValidade,
      veiculoId: opcoes.veiculoId || null,
      funcionarioId: opcoes.funcionarioId || null,
      origemConjuntoKey: key,
      contaId: opcoes.contaId,
    },
  })
}

async function idVeiculoPorPlaca(contaId: string, placa: string | null | undefined) {
  if (!placa) return null
  const p = placa.replace(/[^A-Za-z0-9]/g, '').toUpperCase()
  const v = await prisma.veiculo.findFirst({
    where: { contaId, OR: [{ placa: p }, { placa }] },
    select: { id: true },
  })
  return v?.id || null
}

/** Espelha anexos do conjunto rodoviário em Documentos (VEICULOS / FUNCIONARIOS). */
export async function sincronizarConjuntoComDocumentos(conjuntoId: string, contaId: string) {
  const cid = contaId || 'default'
  const conjunto = await prisma.documentoFrota.findUnique({ where: { id: conjuntoId } })
  if (!conjunto) return { sincronizados: 0 }

  const placa = conjunto.cavaloPlaca
  const veiculoCavaloId = await idVeiculoPorPlaca(cid, placa)
  const veiculoC1 = await idVeiculoPorPlaca(cid, conjunto.carreta1Placa)
  const veiculoDolly = await idVeiculoPorPlaca(cid, conjunto.dollyPlaca)
  const veiculoC2 = await idVeiculoPorPlaca(cid, conjunto.carreta2Placa)

  let funcionarioId: string | null = null
  if (conjunto.motoristaId) {
    const mot = await prisma.motorista.findFirst({
      where: { id: conjunto.motoristaId, contaId: cid },
      select: { funcionarioId: true },
    })
    funcionarioId = mot?.funcionarioId || null
  }

  const aets: AetEstadualDto[] = parseAetsEstaduais(
    conjunto.aetsEstaduaisJson,
    conjunto.vencimentoAetEst,
  )

  const jobs: Array<Promise<unknown>> = []

  jobs.push(
    upsertPorOrigem({
      contaId: cid,
      origemKey: `conjunto_${conjuntoId}_cnh`,
      titulo: `CNH · ${conjunto.motoristaNome}`,
      categoria: 'FUNCIONARIOS',
      subcategoria: 'CNH',
      caminhoOrigem: conjunto.cnhArquivo,
      funcionarioId,
    }),
  )
  jobs.push(
    upsertPorOrigem({
      contaId: cid,
      origemKey: `conjunto_${conjuntoId}_crlv_cavalo`,
      titulo: `CRLV Cavalo · ${placa}`,
      categoria: 'VEICULOS',
      subcategoria: 'CRLV',
      caminhoOrigem: conjunto.crlvCavalo,
      veiculoId: veiculoCavaloId,
    }),
  )
  jobs.push(
    upsertPorOrigem({
      contaId: cid,
      origemKey: `conjunto_${conjuntoId}_crlv_carreta1`,
      titulo: `CRLV Carreta 1 · ${conjunto.carreta1Placa || placa}`,
      categoria: 'VEICULOS',
      subcategoria: 'CRLV',
      caminhoOrigem: conjunto.crlvCarreta1,
      veiculoId: veiculoC1 || veiculoCavaloId,
    }),
  )
  jobs.push(
    upsertPorOrigem({
      contaId: cid,
      origemKey: `conjunto_${conjuntoId}_crlv_dolly`,
      titulo: `CRLV Dolly · ${conjunto.dollyPlaca || placa}`,
      categoria: 'VEICULOS',
      subcategoria: 'CRLV',
      caminhoOrigem: conjunto.crlvDolly,
      veiculoId: veiculoDolly || veiculoCavaloId,
    }),
  )
  jobs.push(
    upsertPorOrigem({
      contaId: cid,
      origemKey: `conjunto_${conjuntoId}_crlv_carreta2`,
      titulo: `CRLV Carreta 2 · ${conjunto.carreta2Placa || placa}`,
      categoria: 'VEICULOS',
      subcategoria: 'CRLV',
      caminhoOrigem: conjunto.crlvCarreta2,
      veiculoId: veiculoC2 || veiculoCavaloId,
    }),
  )
  jobs.push(
    upsertPorOrigem({
      contaId: cid,
      origemKey: `conjunto_${conjuntoId}_aet_federal`,
      titulo: `AET Federal · ${placa}`,
      categoria: 'VEICULOS',
      subcategoria: 'AET',
      caminhoOrigem: conjunto.aetFederalArquivo,
      dataValidade: conjunto.vencimentoAetFed,
      veiculoId: veiculoCavaloId,
    }),
  )
  for (const aet of aets) {
    jobs.push(
      upsertPorOrigem({
        contaId: cid,
        origemKey: `conjunto_${conjuntoId}_aet_${aet.uf}`,
        titulo: `AET Estadual (${aet.uf}) · ${placa}`,
        categoria: 'VEICULOS',
        subcategoria: 'AET',
        caminhoOrigem: aet.arquivo,
        dataValidade: aet.vencimento,
        veiculoId: veiculoCavaloId,
      }),
    )
  }
  jobs.push(
    upsertPorOrigem({
      contaId: cid,
      origemKey: `conjunto_${conjuntoId}_apolice`,
      titulo: `Apólice de Seguro · ${placa}${conjunto.apoliceSeguro ? ` · ${conjunto.apoliceSeguro}` : ''}`,
      categoria: 'VEICULOS',
      subcategoria: 'Seguro',
      caminhoOrigem: conjunto.apoliceSeguroArquivo,
      dataValidade: conjunto.apoliceSeguroVencimento,
      veiculoId: veiculoCavaloId,
    }),
  )
  jobs.push(
    upsertPorOrigem({
      contaId: cid,
      origemKey: `conjunto_${conjuntoId}_contrato`,
      titulo: `Contrato de serviço · ${placa}`,
      categoria: 'VEICULOS',
      subcategoria: 'Contrato',
      caminhoOrigem: conjunto.contratoServicoArquivo,
      veiculoId: veiculoCavaloId,
    }),
  )

  const resultados = await Promise.all(jobs)
  return { sincronizados: resultados.filter(Boolean).length }
}
