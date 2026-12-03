function limparTrecho(valor: string | null | undefined): string {
  return String(valor || '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Monta o texto de `<infAdProd>` (máx. 500 caracteres na NF-e / TString). */
export function montarInfAdProd(opcoes: {
  numeroSerie?: string | null
  descricaoAdicional?: string | null
}): string {
  const partes: string[] = []
  const serie = limparTrecho(opcoes.numeroSerie)
  const extra = limparTrecho(opcoes.descricaoAdicional)
  if (serie) partes.push(`N. serie: ${serie}`)
  if (extra) partes.push(extra)
  return partes.join(' | ').slice(0, 500).trim()
}

/** Descrição comercial + série/cor/ano para o DANFE (não só o xProd). */
export function descricaoComSerieParaDanfe(
  descricao: string,
  numeroSerie?: string | null,
  descricaoAdicionalOuInf?: string | null,
) {
  const base = limparTrecho(descricao)
  const serie = limparTrecho(numeroSerie)
  let extra = limparTrecho(descricaoAdicionalOuInf)
  // Se o complemento já veio de infAdProd completo, evita duplicar "N. serie".
  if (serie && extra) {
    const soExtra = extra
      .replace(new RegExp(`^N\\.?\\s*s[eé]rie\\s*:\\s*${escapeRegExp(serie)}\\s*(\\|\\s*)?`, 'i'), '')
      .replace(new RegExp(`N\\.?\\s*s[eé]rie\\s*:\\s*${escapeRegExp(serie)}`, 'i'), '')
      .replace(/\s*\|\s*/g, ' | ')
      .replace(/^\s*\|\s*|\s*\|\s*$/g, '')
      .trim()
    extra = soExtra
  }
  const partes: string[] = []
  if (serie) partes.push(`Nº série ${serie}`)
  if (extra) partes.push(extra)
  if (partes.length === 0) return base
  const complemento = partes.join(' — ')
  if (base && base.toLowerCase().includes(complemento.toLowerCase().slice(0, Math.min(24, complemento.length)))) {
    return base.slice(0, 500)
  }
  return `${base}${base ? ' — ' : ''}${complemento}`.slice(0, 500)
}

function escapeRegExp(valor: string) {
  return valor.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
