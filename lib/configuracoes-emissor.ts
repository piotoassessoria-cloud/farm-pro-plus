import { prisma } from '@/lib/db'
import {
  CONFIG_EMISSOR_ID,
  CONFIG_EMISSOR_PADRAO,
  type ConfiguracaoEmissorDto,
} from '@/lib/configuracoes-tipos'

export { CONFIG_EMISSOR_ID, CONFIG_EMISSOR_PADRAO }
export type { ConfiguracaoEmissorDto }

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

export async function obterConfiguracaoEmissor(): Promise<ConfiguracaoEmissorDto> {
  const existente = await prisma.configuracaoEmissor.findUnique({ where: { id: CONFIG_EMISSOR_ID } })
  if (existente) return paraDto(existente)
  const criado = await prisma.configuracaoEmissor.create({
    data: { id: CONFIG_EMISSOR_ID },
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
): Promise<ConfiguracaoEmissorDto> {
  await obterConfiguracaoEmissor()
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
    where: { id: CONFIG_EMISSOR_ID },
    data,
  })
  return paraDto(atualizado)
}

/**
 * Próximo número = max(ultimoNumeroConfigurado, maxNumeroNoBancoDaquelaSerie) + 1,
 * pulando números já usados na série.
 */
export async function reservarNumeroNfeEmissor(opcoes?: {
  seriePreferida?: number
  numerosUsados?: Set<number> | number[]
}): Promise<{ serie: number; numero: number }> {
  return prisma.$transaction(async (tx) => {
    let row = await tx.configuracaoEmissor.findUnique({ where: { id: CONFIG_EMISSOR_ID } })
    if (!row) {
      row = await tx.configuracaoEmissor.create({ data: { id: CONFIG_EMISSOR_ID } })
    }

    const serie =
      opcoes?.seriePreferida && Number.isInteger(opcoes.seriePreferida) && opcoes.seriePreferida >= 1
        ? limitarSerie(opcoes.seriePreferida)
        : limitarSerie(row.serieAtual)

    const usados = new Set(
      opcoes?.numerosUsados instanceof Set
        ? opcoes.numerosUsados
        : Array.isArray(opcoes?.numerosUsados)
          ? opcoes.numerosUsados
          : [],
    )
    const maxBanco = usados.size > 0 ? Math.max(0, ...usados) : 0
    let numero = Math.max(limitarNumero(row.ultimoNumeroNfe, 0), maxBanco) + 1
    while (usados.has(numero) && numero < 999_999_999) numero += 1

    await tx.configuracaoEmissor.update({
      where: { id: CONFIG_EMISSOR_ID },
      data: {
        serieAtual: serie,
        ultimoNumeroNfe: Math.min(999_999_999, numero),
      },
    })

    return { serie, numero }
  })
}

export async function reservarNumeroMdfeEmissor(opcoes?: {
  seriePreferida?: number
  numerosUsados?: Set<number> | number[]
}): Promise<{ serie: number; numero: number }> {
  return prisma.$transaction(async (tx) => {
    let row = await tx.configuracaoEmissor.findUnique({ where: { id: CONFIG_EMISSOR_ID } })
    if (!row) {
      row = await tx.configuracaoEmissor.create({ data: { id: CONFIG_EMISSOR_ID } })
    }

    const serieCfg = (row as RowConfig).serieMdfe ?? row.serieAtual
    const ultimoCfg = (row as RowConfig).ultimoNumeroMdfe ?? 0
    const serie =
      opcoes?.seriePreferida && Number.isInteger(opcoes.seriePreferida) && opcoes.seriePreferida >= 1
        ? limitarSerie(opcoes.seriePreferida)
        : limitarSerie(serieCfg)

    const usados = new Set(
      opcoes?.numerosUsados instanceof Set
        ? opcoes.numerosUsados
        : Array.isArray(opcoes?.numerosUsados)
          ? opcoes.numerosUsados
          : [],
    )
    const maxBanco = usados.size > 0 ? Math.max(0, ...usados) : 0
    let numero = Math.max(limitarNumero(ultimoCfg, 0), maxBanco) + 1
    while (usados.has(numero) && numero < 999_999_999) numero += 1

    await tx.configuracaoEmissor.update({
      where: { id: CONFIG_EMISSOR_ID },
      data: {
        serieMdfe: serie,
        ultimoNumeroMdfe: Math.min(999_999_999, numero),
      },
    })

    return { serie, numero }
  })
}

/** Após cStat 100: confirma o último número autorizado na configuração. */
export async function confirmarNumeroAutorizado(tipo: 'nfe' | 'mdfe', serie: number, numero: number) {
  if (!(numero >= 1) || !(serie >= 1)) return obterConfiguracaoEmissor()
  const atual = await obterConfiguracaoEmissor()
  if (tipo === 'nfe') {
    return atualizarConfiguracaoEmissor({
      serieNfe: serie,
      ultimoNumeroNfe: Math.max(atual.ultimoNumeroNfe, numero),
    })
  }
  return atualizarConfiguracaoEmissor({
    serieMdfe: serie,
    ultimoNumeroMdfe: Math.max(atual.ultimoNumeroMdfe, numero),
  })
}

/** Avança o último número da série após rejeição por duplicidade (204/539). */
export async function avancarNumeroAposDuplicidade(tipo: 'nfe' | 'mdfe', serie: number, numeroUsado: number) {
  return confirmarNumeroAutorizado(tipo, serie, numeroUsado)
}
