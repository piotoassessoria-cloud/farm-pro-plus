/** Utilitários de duplicidade NF-e (cStat 204 / 539). Nunca promove rejeição a autorizado. */

export const CSTAT_DUPLICIDADE_NFE = new Set(['204', '539'])

export const MAX_TENTATIVAS_DUPLICIDADE_NFE = 3

export function ehDuplicidadeNfe(cStat?: string): boolean {
  return CSTAT_DUPLICIDADE_NFE.has(String(cStat || '').replace(/\D/g, ''))
}

export function mensagemDuplicidadeNfeEsgotada(
  serie: number,
  ultimoNumero: number,
  xMotivo?: string,
): string {
  const base =
    `NF-e em duplicidade até o nº ${ultimoNumero} (série ${serie}). ` +
    `Numeração avançada para ${ultimoNumero + 1}. ` +
    `Confira Configurações → Numeração e tente de novo.`
  const motivo = (xMotivo || '').trim()
  return motivo ? `${base} SEFAZ: ${motivo}` : base
}
