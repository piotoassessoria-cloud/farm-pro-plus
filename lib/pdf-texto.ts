import type { PDFFont } from 'pdf-lib'

/**
 * Sanitiza texto para StandardFonts (WinAnsi) do pdf-lib.
 * Mantém acentos e ·; troca NBSP/travessões; não substitui por "?".
 */
export function textoPdf(value: string | null | undefined): string {
  return String(value ?? '')
    .normalize('NFC')
    // Espaços especiais do Intl.NumberFormat('pt-BR') / tipografia
    .replace(/[\u00A0\u202F\u2007\u2009\u200A\u2008]/g, ' ')
    .replace(/[\u2013\u2014\u2212]/g, '-') // – — −
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/\u2026/g, '...')
    // Remove controles e qualquer coisa fora de WinAnsi (0x20–0xFF), sem "?"
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/[^\u0020-\u00FF]/g, ' ')
    .replace(/ {2,}/g, ' ')
    .trim()
}

/** Moeda pt-BR segura para PDF (sem NBSP). */
export function formatBRLPdf(valor: number) {
  if (!Number.isFinite(valor)) return 'R$ 0,00'
  return textoPdf(
    valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }),
  )
}

export function limitarTextoPdf(
  texto: string,
  font: PDFFont,
  size: number,
  largura: number,
): string {
  const limpo = textoPdf(texto)
  if (font.widthOfTextAtSize(limpo, size) <= largura) return limpo
  let corte = limpo
  while (corte.length > 1 && font.widthOfTextAtSize(`${corte}...`, size) > largura) {
    corte = corte.slice(0, -1)
  }
  return `${corte.trimEnd()}...`
}

export function quebrarTextoPdf(
  texto: string,
  font: PDFFont,
  size: number,
  largura: number,
): string[] {
  const palavras = textoPdf(texto).split(/\s+/).filter(Boolean)
  const linhas: string[] = []
  let atual = ''
  for (const palavra of palavras) {
    const candidata = atual ? `${atual} ${palavra}` : palavra
    if (font.widthOfTextAtSize(candidata, size) <= largura) {
      atual = candidata
      continue
    }
    if (atual) linhas.push(atual)
    atual = limitarTextoPdf(palavra, font, size, largura)
  }
  if (atual) linhas.push(atual)
  return linhas.length ? linhas : ['']
}

const UNIDADES = [
  '',
  'um',
  'dois',
  'três',
  'quatro',
  'cinco',
  'seis',
  'sete',
  'oito',
  'nove',
  'dez',
  'onze',
  'doze',
  'treze',
  'quatorze',
  'quinze',
  'dezesseis',
  'dezessete',
  'dezoito',
  'dezenove',
]
const DEZENAS = [
  '',
  '',
  'vinte',
  'trinta',
  'quarenta',
  'cinquenta',
  'sessenta',
  'setenta',
  'oitenta',
  'noventa',
]
const CENTENAS = [
  '',
  'cento',
  'duzentos',
  'trezentos',
  'quatrocentos',
  'quinhentos',
  'seiscentos',
  'setecentos',
  'oitocentos',
  'novecentos',
]

function centenaPorExtenso(n: number): string {
  if (n === 0) return ''
  if (n === 100) return 'cem'
  if (n < 20) return UNIDADES[n]
  if (n < 100) {
    const d = Math.floor(n / 10)
    const u = n % 10
    return u ? `${DEZENAS[d]} e ${UNIDADES[u]}` : DEZENAS[d]
  }
  const c = Math.floor(n / 100)
  const resto = n % 100
  return resto ? `${CENTENAS[c]} e ${centenaPorExtenso(resto)}` : CENTENAS[c]
}

/** Valor em reais por extenso (pt-BR), para recibos. */
export function valorPorExtenso(valor: number): string {
  const v = Math.round((Number(valor) || 0) * 100) / 100
  const negativo = v < 0
  const abs = Math.abs(v)
  const inteiro = Math.floor(abs)
  const centavos = Math.round((abs - inteiro) * 100)

  function grupo(n: number, singular: string, plural: string) {
    if (n === 0) return ''
    if (n === 1) return `um ${singular}`
    return `${centenaPorExtenso(n)} ${plural}`
  }

  let texto = ''
  if (inteiro === 0) {
    texto = 'zero reais'
  } else {
    const milhoes = Math.floor(inteiro / 1_000_000)
    const milhares = Math.floor((inteiro % 1_000_000) / 1000)
    const resto = inteiro % 1000
    const partes: string[] = []
    if (milhoes) partes.push(grupo(milhoes, 'milhão', 'milhões'))
    if (milhares) {
      if (milhares === 1) partes.push('mil')
      else partes.push(`${centenaPorExtenso(milhares)} mil`)
    }
    if (resto) partes.push(centenaPorExtenso(resto))
    texto = partes.join(' e ')
    texto += inteiro === 1 ? ' real' : ' reais'
  }

  if (centavos > 0) {
    texto +=
      centavos === 1
        ? ` e ${centenaPorExtenso(centavos)} centavo`
        : ` e ${centenaPorExtenso(centavos)} centavos`
  }

  return negativo ? `menos ${texto}` : texto
}

export function formatCpfCnpjPdf(doc: string | null | undefined) {
  const d = String(doc || '').replace(/\D/g, '')
  if (d.length === 11) {
    return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`
  }
  if (d.length === 14) {
    return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`
  }
  return textoPdf(doc || '')
}
