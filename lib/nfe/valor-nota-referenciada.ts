import { textoFunrural } from '@/lib/funrural'

/** Extrai vNF do XML autorizado (tag oficial da SEFAZ). */
export function vNfDoXml(xml: string | null | undefined): number | null {
  const bruto = String(xml || '')
  if (!bruto.trim()) return null
  const bloco = bruto.match(/<(?:\w+:)?ICMSTot\b[\s\S]*?<\/(?:\w+:)?ICMSTot>/i)?.[0] || bruto
  const m = bloco.match(/<(?:\w+:)?vNF>([^<]+)<\/(?:\w+:)?vNF>/i)
  if (!m?.[1]) return null
  const valor = Number(String(m[1]).trim().replace(/\s/g, '').replace(',', '.'))
  return Number.isFinite(valor) ? valor : null
}

/**
 * Valor oficial da nota referenciada para infCpl.
 * Prioridade: vNF do XML autorizado → total gravado no registro.
 * Nunca recalcula por quantidade × preço unitário.
 */
export function valorOficialNotaReferenciada(nota: {
  total?: number | null
  xmlAutorizado?: string | null
}): number {
  const doXml = vNfDoXml(nota.xmlAutorizado)
  if (doXml != null) return doXml
  const gravado = Number(nota.total)
  return Number.isFinite(gravado) ? gravado : 0
}

export function formatarMoedaBr(valor: number): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(valor)
}

/** Texto automático de informações complementares da NF-e complementar. */
export function textoComplementoReferenciada(
  origem: {
    numeroNota: number
    serie: number
    dataEmissao: string
    total?: number | null
    xmlAutorizado?: string | null
  },
  totalComplementar: number,
): string {
  const data = new Date(origem.dataEmissao)
  const dia = Number.isNaN(data.getTime())
    ? ''
    : data.toLocaleDateString('pt-BR', { timeZone: 'America/Belem' })
  const valorRef = valorOficialNotaReferenciada(origem)
  return `Este documento complementa NFe Nº ${origem.numeroNota} série ${origem.serie}, emitido em ${dia} no valor de ${formatarMoedaBr(valorRef)} | ${textoFunrural(totalComplementar)}`
}

export function ehTextoComplementoAutomatico(texto: string): boolean {
  return /^\s*Este documento complementa NFe Nº/i.test(texto || '')
}
