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
  createdAt?: Date
  updatedAt?: Date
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
    createdAt: row.createdAt?.toISOString(),
    updatedAt: row.updatedAt?.toISOString(),
  }
}

export async function obterConfiguracaoEmissor(contaId?: string | null): Promise<ConfiguracaoEmissorDto> {
  const id = idDaConta(contaId)
  const existente = await prisma.configuracaoEmissor.findUnique({ where: { id } })
  if (existente) return paraDto(existente)
  // Conta isolada: herda ambiente/série da conta principal, mas numeração começa do zero.
  const base = id === CONTA_PADRAO
    ? null
    : await prisma.configuracaoEmissor.findUnique({ where: { id: CONTA_PADRAO } })
  const criado = await prisma.configuracaoEmissor.create({
    data: {
      id,
      serieAtual: base?.serieAtual ?? 920,
      ultimoNumeroNfe: 0,
      serieMdfe: (base as { serieMdfe?: number } | null)?.serieMdfe ?? base?.serieAtual ?? 920,
      ultimoNumeroMdfe: 0,
      ambienteSefaz: base?.ambienteSefaz ?? 1,
      aliquotaFunrural: base?.aliquotaFunrural ?? 1.5,
      contadorNome: '',
      contadorCnpj: '',
      contadorEmail: '',
    },
  })
  return paraDto(criado)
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
  await obterConfiguracaoEmissor(id)
  const data: Record<string, unknown> = {}
  const serieNfe = patch.serieNfe ?? patch.serieAtual
  if (serieNfe != null) data.serieAtual = limitarSerie(Number(serieNfe))
  if (patch.ultimoNumeroNfe != null) data.ultimoNumeroNfe = limitarNumero(Number(patch.ultimoNumeroNfe), 0)
  if (patch.serieMdfe != null) data.serieMdfe = limitarSerie(Number(patch.serieMdfe))
  if (patch.ultimoNumeroMdfe != null) data.ultimoNumeroMdfe = limitarNumero(Number(patch.ultimoNumeroMdfe), 0)
  if (patch.ambienteSefaz != null) data.ambienteSefaz = Number(patch.ambienteSefaz) === 2 ? 2 : 1
  if (patch.aliquotaFunrural != null) {
    const aliq = Number(patch.aliquotaFunrural)
    data.aliquotaFunrural = Number.isFinite(aliq) && aliq >= 0 ? aliq : 0
  }
  if (patch.contadorNome != null) data.contadorNome = String(patch.contadorNome)
  if (patch.contadorCnpj != null) data.contadorCnpj = String(patch.contadorCnpj).replace(/\D/g, '')
  if (patch.contadorEmail != null) data.contadorEmail = String(patch.contadorEmail).trim()

  const atualizado = await prisma.configuracaoEmissor.update({
    where: { id },
    data,
  })
  return paraDto(atualizado)
}

/** Reserva o próximo número livre na série desta conta (`max(último, banco) + 1`). */
export async function reservarNumeroNfeEmissor(opcoes?: {
  contaId?: string | null
  seriePreferida?: number
  numerosUsados?: Set<number> | number[]
}): Promise<{ serie: number; numero: number }> {
  const id = idDaConta(opcoes?.contaId)
  return prisma.$transaction(async (tx) => {
    let row = await tx.configuracaoEmissor.findUnique({ where: { id } })
    if (!row) {
      row = await tx.configuracaoEmissor.create({ data: { id } })
    }

    const serie =
      opcoes?.seriePreferida && Number.isInteger(opcoes.seriePreferida) && opcoes.seriePreferida >= 1
        ? limitarSerie(opcoes.seriePreferida)
        : limitarSerie(row.serieAtual)

    const usados = normalizarUsados(opcoes?.numerosUsados)
    const numero = proximoNumeroLivre(limitarNumero(row.ultimoNumeroNfe, 0), usados)

    await tx.configuracaoEmissor.update({
      where: { id },
      data: {
        serieAtual: serie,
        ultimoNumeroNfe: Math.min(999_999_999, numero),
      },
    })

    return { serie, numero }
  })
}

export async function reservarNumeroMdfeEmissor(opcoes?: {
  contaId?: string | null
  seriePreferida?: number
  numerosUsados?: Set<number> | number[]
}): Promise<{ serie: number; numero: number }> {
  const id = idDaConta(opcoes?.contaId)
  return prisma.$transaction(async (tx) => {
    let row = await tx.configuracaoEmissor.findUnique({ where: { id } })
    if (!row) {
      row = await tx.configuracaoEmissor.create({ data: { id } })
    }

    const serieCfg = (row as RowConfig).serieMdfe ?? row.serieAtual
    const ultimoCfg = (row as RowConfig).ultimoNumeroMdfe ?? 0
    const serie =
      opcoes?.seriePreferida && Number.isInteger(opcoes.seriePreferida) && opcoes.seriePreferida >= 1
        ? limitarSerie(opcoes.seriePreferida)
        : limitarSerie(serieCfg)

    const usados = normalizarUsados(opcoes?.numerosUsados)
    const numero = proximoNumeroLivre(limitarNumero(ultimoCfg, 0), usados)

    await tx.configuracaoEmissor.update({
      where: { id },
      data: {
        serieMdfe: serie,
        ultimoNumeroMdfe: Math.min(999_999_999, numero),
      },
    })

    return { serie, numero }
  })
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
