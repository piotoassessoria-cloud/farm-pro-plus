export type AetEstadualDto = {
  id: string
  uf: string
  vencimento?: string | null
  arquivo?: string | null
}

export const UFS_BRASIL = [
  'AC',
  'AL',
  'AP',
  'AM',
  'BA',
  'CE',
  'DF',
  'ES',
  'GO',
  'MA',
  'MT',
  'MS',
  'MG',
  'PA',
  'PB',
  'PR',
  'PE',
  'PI',
  'RJ',
  'RN',
  'RS',
  'RO',
  'RR',
  'SC',
  'SP',
  'SE',
  'TO',
] as const

export function parseAetsEstaduais(
  json: string | null | undefined,
  legadoVencimento?: Date | string | null,
): AetEstadualDto[] {
  if (json) {
    try {
      const parsed = JSON.parse(json) as unknown
      if (Array.isArray(parsed)) {
        return parsed
          .filter((x): x is Record<string, unknown> => Boolean(x) && typeof x === 'object')
          .map((x) => {
            const uf = String(x.uf || 'PA')
              .toUpperCase()
              .slice(0, 2)
            return {
              id: String(x.id || `aet-${uf}`),
              uf,
              vencimento: x.vencimento ? String(x.vencimento).slice(0, 10) : null,
              arquivo: x.arquivo ? String(x.arquivo) : null,
            }
          })
      }
    } catch {
      // fallback legado
    }
  }
  if (legadoVencimento) {
    const v =
      typeof legadoVencimento === 'string'
        ? legadoVencimento.slice(0, 10)
        : legadoVencimento.toISOString().slice(0, 10)
    return [{ id: 'aet-PA-legado', uf: 'PA', vencimento: v, arquivo: null }]
  }
  return []
}

export function serializarAetsEstaduais(itens: AetEstadualDto[]): string | null {
  const limpos = itens
    .map((a) => ({
      id: a.id || crypto.randomUUID(),
      uf: String(a.uf || 'PA')
        .toUpperCase()
        .slice(0, 2),
      vencimento: a.vencimento ? String(a.vencimento).slice(0, 10) : null,
      arquivo: a.arquivo ? String(a.arquivo) : null,
    }))
    .filter((a) => a.uf)
  return limpos.length ? JSON.stringify(limpos) : null
}

export function nomeArquivoCurto(caminho: string | null | undefined) {
  if (!caminho) return ''
  return String(caminho).replace(/\\/g, '/').split('/').pop() || caminho
}
