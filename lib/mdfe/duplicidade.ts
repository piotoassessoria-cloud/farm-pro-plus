/** Utilitários de duplicidade MDF-e (cStat 204 / 539). Nunca promove rejeição a autorizado. */

export const CSTAT_DUPLICIDADE_MDFE = new Set(['204', '539'])

export function ehDuplicidadeMdfe(cStat?: string): boolean {
  return CSTAT_DUPLICIDADE_MDFE.has(String(cStat || '').replace(/\D/g, ''))
}

export function mensagemDuplicidadeMdfe(serie: number, numero: number, xMotivo?: string): string {
  const base =
    `MDF-e Série ${serie} Número ${numero} rejeitado por duplicidade na SEFAZ ` +
    `(este número/série já foi usado anteriormente). ` +
    `Ajuste o próximo número da série em Configurações → Numeração e retransmita.`
  const motivo = (xMotivo || '').trim()
  return motivo ? `${base} (SEFAZ: ${motivo})` : base
}

/**
 * @deprecated Não use para autorizar. Mantido só para leitura defensiva de metadados
 * em telas de diagnóstico — nunca defina autorizado=true a partir deste retorno.
 */
export type DuplicidadeMdfe = {
  chave: string
  protocolo: string
  dhAut: string
  numero: number
  serie: number
}

/** Extrai metadados de xMotivo apenas para diagnóstico. Não autoriza documento. */
export function lerDuplicidadeMdfe(xMotivo?: string): DuplicidadeMdfe | null {
  const motivo = xMotivo || ''
  const chave = (motivo.match(/chMDFe[:\s]*(\d{44})/i) || [])[1] || ''
  if (chave.length !== 44) return null
  const protocolo = (motivo.match(/nProt[:\s]*(\d{1,20})/i) || [])[1] || ''
  const dhAut = (motivo.match(/dhAut[:\s]*([0-9T:+-]+)/i) || [])[1] || ''
  return {
    chave,
    protocolo,
    dhAut,
    serie: Number(chave.slice(22, 25)) || 0,
    numero: Number(chave.slice(25, 34)) || 0,
  }
}

export function codigoAleatorioDaChave(chave?: string): string {
  const digitos = (chave || '').replace(/\D/g, '')
  if (digitos.length !== 44) return ''
  return digitos.slice(35, 43)
}

/** Extrai chave/protocolo do MDF-e ainda aberto (rejeição 611). */
export function lerMdfeNaoEncerrado(xMotivo?: string): {
  chave: string
  protocolo: string
  numero: number
  serie: number
} | null {
  const motivo = xMotivo || ''
  const chave =
    (motivo.match(/chMDFe\s*N[aã]o\s*Encerrada\s*:\s*(\d{44})/i) || [])[1] ||
    (motivo.match(/chMDFe[:\s]*(\d{44})/i) || [])[1] ||
    ''
  if (chave.length !== 44) return null
  const protocolo =
    (motivo.match(/NroProtocolo\s*:\s*(\d{15})/i) || [])[1] ||
    (motivo.match(/nProt[:\s]*(\d{15})/i) || [])[1] ||
    ''
  if (protocolo.length !== 15) return null
  return {
    chave,
    protocolo,
    serie: Number(chave.slice(22, 25)) || 0,
    numero: Number(chave.slice(25, 34)) || 0,
  }
}

/** Chave/data de autorização não batem com emissão local atual (ex.: protocolo de 2022). */
export function manifestoInconsistente(manifesto: {
  status?: string
  chave?: string
  dhAutorizacao?: string
  cStat?: string
  protocolo?: string
}): boolean {
  if (ehDuplicidadeMdfe(manifesto.cStat)) return true
  const chave = String(manifesto.chave || '').replace(/\D/g, '')
  if (chave.length === 44) {
    const aaChave = 2000 + (Number(chave.slice(2, 4)) || 0)
    const anoAtual = new Date().getFullYear()
    if (aaChave > 2000 && aaChave < anoAtual - 1) return true
  }
  if (manifesto.dhAutorizacao) {
    const dh = new Date(manifesto.dhAutorizacao)
    if (!Number.isNaN(dh.getTime())) {
      const anoAtual = new Date().getFullYear()
      if (dh.getFullYear() < anoAtual - 1) return true
    }
  }
  return false
}

export function manifestoPodeExcluirLocal(manifesto: {
  status?: string
  chave?: string
  dhAutorizacao?: string
  cStat?: string
}): boolean {
  const status = String(manifesto.status || '')
  if (status === 'REJEITADO' || status === 'RASCUNHO' || status === 'RECUSADO') return true
  if (status === 'ENCERRADO' || status === 'CANCELADO') return false
  if (status === 'AUTORIZADO' && manifestoInconsistente(manifesto)) return true
  return false
}
