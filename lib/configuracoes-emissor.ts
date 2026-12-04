import { CONTA_PADRAO } from '@/lib/conta'
import { prisma } from '@/lib/db'
import {
  CONFIG_EMISSOR_ID,
  CONFIG_EMISSOR_PADRAO,
  type ConfiguracaoEmissorDto,
} from '@/lib/configuracoes-tipos'

export { CONFIG_EMISSOR_ID, CONFIG_EMISSOR_PADRAO }
export type { ConfiguracaoEmissorDto }

function idDaConta(contaId?: string | null): string {
  const id = (contaId || '').trim()
  return id || CONTA_PADRAO
}

function limitarNumero(valor: number, min = 0, max = 999_999_999): number {
  if (!Number.isFinite(valor)) return min
  return Math.min(max, Math.max(min, Math.floor(valor)))
}

function limitarSerie(valor: number, padrao = 920): number {
  const n = limitarNumero(valor, 1, 969)
  return n >= 1 ? n : padrao
}

type RowConfig = {
  id: string
  serieAtual: number
  ultimoNumeroNfe: number
  serieMdfe?: number | null
  ultimoNumeroMdfe?: number | null
  ambienteSefaz: number
  aliquotaFunrural: number
  contadorNome: string | null
  contadorCnpj: string | null
  contadorEmail: string | null
  ultNsuDfe?: string | null
  maxNsuDfe?: string | null
  dfeBloqueadoAte?: Date | null
  createdAt?: Date
  updatedAt?: Date
}

function nsuPadDto(valor: string | null | undefined): string {
  return String(valor || '').replace(/\D/g, '').padStart(15, '0').slice(-15)
}

export function paraDto(row: RowConfig): ConfiguracaoEmissorDto {
  const serieNfe = limitarSerie(row.serieAtual, 920)
  const serieMdfe = limitarSerie(row.serieMdfe ?? row.serieAtual, 920)
  return {
    id: row.id,
    serieAtual: serieNfe,
    serieNfe,
    ultimoNumeroNfe: limitarNumero(row.ultimoNumeroNfe, 0),
    serieMdfe,
    ultimoNumeroMdfe: limitarNumero(row.ultimoNumeroMdfe ?? 0, 0),
    ambienteSefaz: row.ambienteSefaz === 2 ? 2 : 1,
    aliquotaFunrural: Number(row.aliquotaFunrural) || 0,
    contadorNome: row.contadorNome || '',
    contadorCnpj: row.contadorCnpj || '',
    contadorEmail: row.contadorEmail || '',
    ultNsuDfe: nsuPadDto(row.ultNsuDfe),
    maxNsuDfe: nsuPadDto(row.maxNsuDfe),
    dfeBloqueadoAte: row.dfeBloqueadoAte ? row.dfeBloqueadoAte.toISOString() : null,
    createdAt: row.createdAt?.toISOString(),
    updatedAt: row.updatedAt?.toISOString(),
  }
}

async function maiorNumeroNfeNoBanco(contaId: string, serie: number): Promise<number> {
  const agg = await prisma.notaFiscal.aggregate({
    where: { contaId, serie, origemNota: 'EMITIDA' },
    _max: { numeroNota: true },
  })
  return limitarNumero(Number(agg._max.numeroNota) || 0, 0)
}

async function maiorNumeroMdfeNoBanco(contaId: string, serie: number): Promise<number> {
  const rows = await prisma.notaFiscal.findMany({
    where: { contaId, origemNota: 'EMITIDA' },
    select: { payload: true },
  })
  let maior = 0
  for (const row of rows) {
    try {
      const payload = JSON.parse(row.payload) as {
        manifesto?: { serie?: number; numero?: number; status?: string }
      }
      const m = payload.manifesto
      if (!m || Number(m.serie) !== serie || !(Number(m.numero) >= 1)) continue
      const status = String(m.status || '').toUpperCase()
      if (status && !['AUTORIZADO', 'ENCERRADO', 'CANCELADO'].includes(status)) continue
      const n = Math.floor(Number(m.numero))
      if (n > maior) maior = n
    } catch {
      /* payload inválido */
    }
  }
  return maior
}

type DadosCreate = {
  id: string
  serieAtual: number
  ultimoNumeroNfe: number
  serieMdfe: number
  ultimoNumeroMdfe: number
  ambienteSefaz: number
  aliquotaFunrural: number
  contadorNome: string
  contadorCnpj: string
  contadorEmail: string
}

async function dadosIniciaisConta(id: string): Promise<DadosCreate> {
  const base =
    id === CONTA_PADRAO
      ? null
      : await prisma.configuracaoEmissor.findUnique({ where: { id: CONTA_PADRAO } })
  const serieAtual = limitarSerie(base?.serieAtual ?? 920)
  const serieMdfe = limitarSerie(
    (base as { serieMdfe?: number } | null)?.serieMdfe ?? base?.serieAtual ?? 920,
  )
  return {
    id,
    serieAtual,
    ultimoNumeroNfe: 0,
    serieMdfe,
    ultimoNumeroMdfe: 0,
    ambienteSefaz: base?.ambienteSefaz === 2 ? 2 : 1,
    aliquotaFunrural: Number(base?.aliquotaFunrural) >= 0 ? Number(base?.aliquotaFunrural) : 1.5,
    contadorNome: '',
    contadorCnpj: '',
    contadorEmail: '',
  }
}

/**
 * Garante a linha da conta (id = contaId) e sincroniza último nº com o maior
 * já emitido no banco quando a config ainda está em 0 / abaixo do banco.
 */
export async function obterConfiguracaoEmissor(contaId?: string | null): Promise<ConfiguracaoEmissorDto> {
  const id = idDaConta(contaId)
  const iniciais = await dadosIniciaisConta(id)
  let row = await prisma.configuracaoEmissor.upsert({
    where: { id },
    create: iniciais,
    update: {},
  })

  const serieNfe = limitarSerie(row.serieAtual)
  const serieMdfe = limitarSerie(row.serieMdfe ?? row.serieAtual)
  const [maxNfe, maxMdfe] = await Promise.all([
    maiorNumeroNfeNoBanco(id, serieNfe),
    maiorNumeroMdfeNoBanco(id, serieMdfe),
  ])

  const ultimoNfe = Math.max(limitarNumero(row.ultimoNumeroNfe, 0), maxNfe)
  const ultimoMdfe = Math.max(limitarNumero(row.ultimoNumeroMdfe ?? 0, 0), maxMdfe)

  if (ultimoNfe !== row.ultimoNumeroNfe || ultimoMdfe !== (row.ultimoNumeroMdfe ?? 0)) {
    row = await prisma.configuracaoEmissor.update({
      where: { id },
      data: {
        ultimoNumeroNfe: ultimoNfe,
        ultimoNumeroMdfe: ultimoMdfe,
        serieMdfe,
      },
    })
  }

  return paraDto(row)
}

export async function atualizarConfiguracaoEmissor(
  patch: Partial<{
    serieAtual: number
    serieNfe: number
    ultimoNumeroNfe: number
    serieMdfe: number
    ultimoNumeroMdfe: number
    ambienteSefaz: number
    aliquotaFunrural: number
    contadorNome: string
    contadorCnpj: string
    contadorEmail: string
  }>,
  contaId?: string | null,
): Promise<ConfiguracaoEmissorDto> {
  const id = idDaConta(contaId)
  const iniciais = await dadosIniciaisConta(id)

  const data: Record<string, unknown> = {}
  const serieNfePatch = patch.serieNfe ?? patch.serieAtual
  if (serieNfePatch != null && Number.isFinite(Number(serieNfePatch))) {
    data.serieAtual = limitarSerie(Number(serieNfePatch))
  }
  if (patch.ultimoNumeroNfe != null && Number.isFinite(Number(patch.ultimoNumeroNfe))) {
    data.ultimoNumeroNfe = limitarNumero(Number(patch.ultimoNumeroNfe), 0)
  }
  if (patch.serieMdfe != null && Number.isFinite(Number(patch.serieMdfe))) {
    data.serieMdfe = limitarSerie(Number(patch.serieMdfe))
  }
  if (patch.ultimoNumeroMdfe != null && Number.isFinite(Number(patch.ultimoNumeroMdfe))) {
    data.ultimoNumeroMdfe = limitarNumero(Number(patch.ultimoNumeroMdfe), 0)
  }
  if (patch.ambienteSefaz != null && Number.isFinite(Number(patch.ambienteSefaz))) {
    data.ambienteSefaz = Number(patch.ambienteSefaz) === 2 ? 2 : 1
  }
  if (patch.aliquotaFunrural != null) {
    const aliq = Number(patch.aliquotaFunrural)
    data.aliquotaFunrural = Number.isFinite(aliq) && aliq >= 0 ? aliq : 0
  }
  if (patch.contadorNome != null) data.contadorNome = String(patch.contadorNome)
  if (patch.contadorCnpj != null) data.contadorCnpj = String(patch.contadorCnpj).replace(/\D/g, '')
  if (patch.contadorEmail != null) data.contadorEmail = String(patch.contadorEmail).trim()

  const createData: DadosCreate = {
    ...iniciais,
    ...(data.serieAtual != null ? { serieAtual: Number(data.serieAtual) } : {}),
    ...(data.ultimoNumeroNfe != null ? { ultimoNumeroNfe: Number(data.ultimoNumeroNfe) } : {}),
    ...(data.serieMdfe != null ? { serieMdfe: Number(data.serieMdfe) } : {}),
    ...(data.ultimoNumeroMdfe != null ? { ultimoNumeroMdfe: Number(data.ultimoNumeroMdfe) } : {}),
    ...(data.ambienteSefaz != null ? { ambienteSefaz: Number(data.ambienteSefaz) } : {}),
    ...(data.aliquotaFunrural != null ? { aliquotaFunrural: Number(data.aliquotaFunrural) } : {}),
    ...(data.contadorNome != null ? { contadorNome: String(data.contadorNome) } : {}),
    ...(data.contadorCnpj != null ? { contadorCnpj: String(data.contadorCnpj) } : {}),
    ...(data.contadorEmail != null ? { contadorEmail: String(data.contadorEmail) } : {}),
  }

  await prisma.configuracaoEmissor.upsert({
    where: { id },
    create: createData,
    update: data,
  })

  // Após gravar, alinha com o máximo já emitido (não deixa cair abaixo do banco).
  return obterConfiguracaoEmissor(id)
}

/** Reserva o próximo número livre na série desta conta (`max(último, banco) + 1`). */
export async function reservarNumeroNfeEmissor(opcoes?: {
  contaId?: string | null
  seriePreferida?: number
  numerosUsados?: Set<number> | number[]
}): Promise<{ serie: number; numero: number }> {
  const id = idDaConta(opcoes?.contaId)
  const atuais = await obterConfiguracaoEmissor(id)
  const serie =
    opcoes?.seriePreferida && Number.isInteger(opcoes.seriePreferida) && opcoes.seriePreferida >= 1
      ? limitarSerie(opcoes.seriePreferida)
      : limitarSerie(atuais.serieNfe)
  const usados = normalizarUsados(opcoes?.numerosUsados)
  const maxBanco = await maiorNumeroNfeNoBanco(id, serie)
  const numero = proximoNumeroLivre(
    Math.max(limitarNumero(atuais.ultimoNumeroNfe, 0), maxBanco),
    usados,
  )
  await atualizarConfiguracaoEmissor(
    { serieNfe: serie, ultimoNumeroNfe: Math.min(999_999_999, numero) },
    id,
  )
  return { serie, numero }
}

export async function reservarNumeroMdfeEmissor(opcoes?: {
  contaId?: string | null
  seriePreferida?: number
  numerosUsados?: Set<number> | number[]
}): Promise<{ serie: number; numero: number }> {
  const id = idDaConta(opcoes?.contaId)
  const atuais = await obterConfiguracaoEmissor(id)
  const serie =
    opcoes?.seriePreferida && Number.isInteger(opcoes.seriePreferida) && opcoes.seriePreferida >= 1
      ? limitarSerie(opcoes.seriePreferida)
      : limitarSerie(atuais.serieMdfe)
  const usados = normalizarUsados(opcoes?.numerosUsados)
  const maxBanco = await maiorNumeroMdfeNoBanco(id, serie)
  const numero = proximoNumeroLivre(
    Math.max(limitarNumero(atuais.ultimoNumeroMdfe, 0), maxBanco),
    usados,
  )
  await atualizarConfiguracaoEmissor(
    { serieMdfe: serie, ultimoNumeroMdfe: Math.min(999_999_999, numero) },
    id,
  )
  return { serie, numero }
}

function normalizarUsados(valor?: Set<number> | number[]): Set<number> {
  if (valor instanceof Set) return valor
  if (Array.isArray(valor)) return new Set(valor.filter((n) => Number.isFinite(n) && n >= 1))
  return new Set()
}

/**
 * Próximo número = max(último configurado, maior no banco) + 1,
 * pulando qualquer número já presente em `usados`.
 * `ultimo` é o último nº consumido (UI / pós-autorização), não um teto de buracos a preencher.
 */
export function proximoNumeroLivre(ultimo: number, usados: Set<number>): number {
  const maxUsado = usados.size > 0 ? Math.max(0, ...usados) : 0
  const ultimoN = Math.max(0, Math.floor(ultimo) || 0)
  let numero = Math.max(ultimoN, maxUsado) + 1
  while (usados.has(numero) && numero < 999_999_999) numero += 1
  return Math.min(999_999_999, numero)
}

/** Após cStat 100: confirma o último número autorizado na configuração da conta. */
export async function confirmarNumeroAutorizado(
  tipo: 'nfe' | 'mdfe',
  serie: number,
  numero: number,
  contaId?: string | null,
) {
  if (!(numero >= 1) || !(serie >= 1)) return obterConfiguracaoEmissor(contaId)
  const atual = await obterConfiguracaoEmissor(contaId)
  if (tipo === 'nfe') {
    return atualizarConfiguracaoEmissor(
      {
        serieNfe: serie,
        ultimoNumeroNfe: Math.max(atual.ultimoNumeroNfe, numero),
      },
      contaId,
    )
  }
  return atualizarConfiguracaoEmissor(
    {
      serieMdfe: serie,
      ultimoNumeroMdfe: Math.max(atual.ultimoNumeroMdfe, numero),
    },
    contaId,
  )
}

/** Avança o último número da série após rejeição por duplicidade (204/539). */
export async function avancarNumeroAposDuplicidade(
  tipo: 'nfe' | 'mdfe',
  serie: number,
  numeroUsado: number,
  contaId?: string | null,
) {
  return confirmarNumeroAutorizado(tipo, serie, numeroUsado, contaId)
}
