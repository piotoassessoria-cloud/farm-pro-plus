/** Peso, placa, volumes e modal de frete da NF-e. */

export type TransporteNfe = {
  frete: string
  placa: string
  ufPlaca: string
  volumes: string
  especie: string
  pesoBruto: string
  pesoLiquido: string
}

type ItemPeso = { quantidade: number; unidade?: string | null }

export function pesoKgItem(quantidade: number, unidade?: string | null): number {
  const qtd = Number(quantidade)
  if (!(qtd > 0)) return 0
  const u = (unidade || '').toUpperCase().replace(/[^A-Z]/g, '')
  if (u === 'KG' || u === 'KGS' || u === 'QUILO' || u === 'KILO') return qtd
  if (u === 'G' || u === 'GR' || u === 'GRAMA' || u === 'GRAMAS') return qtd / 1000
  if (u === 'T' || u === 'TON' || u === 'TONELADA' || u === 'TONELADAS') return qtd * 1000
  if (u === 'SC' || u === 'SCS' || u === 'SACA' || u === 'SACAS') return qtd * 60
  return 0
}

export function pesoKgItens(produtos: ItemPeso[]): number {
  return produtos.reduce((acc, item) => acc + pesoKgItem(item.quantidade, item.unidade), 0)
}

export function placaNfe(valor?: string | null): string {
  return (valor || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 7)
}

export function placaNfeValida(placa: string): boolean {
  return /^[A-Z]{2,3}[0-9]{4}$|^[A-Z]{3,4}[0-9]{3}$|^[A-Z0-9]{7}$/.test(placa)
}

/** Formata kg no padrão TDec_1203 da NF-e (ex.: 60200.000). */
export function numeroPesoXml(valor?: string | null): string {
  const n = numeroBr(valor)
  if (!(n > 0) || !Number.isFinite(n)) return ''
  // Pattern SEFAZ: 0|0\.[0-9]{3}|[1-9][0-9]{0,11}(\.[0-9]{3})?
  const arred = Math.round(n * 1000) / 1000
  if (!(arred > 0)) return ''
  const texto = arred.toFixed(3)
  if (!/^(0\.[0-9]{3}|[1-9][0-9]{0,11}\.[0-9]{3})$/.test(texto)) return ''
  return texto
}

export function completarTransporte(entrada: {
  frete?: string | null
  placa?: string | null
  placaVeiculo?: string | null
  ufPlaca?: string | null
  volumes?: string | null
  especie?: string | null
  pesoBruto?: string | null
  pesoLiquido?: string | null
  produtos?: ItemPeso[]
}): TransporteNfe {
  const kg = pesoKgItens(entrada.produtos || [])
  const pesoSugestao = kg > 0 ? formatarPesoBr(kg) : ''
  let placa = placaNfe(entrada.placa || entrada.placaVeiculo)
  let frete = ['0', '1', '2', '3', '4', '9'].includes(entrada.frete || '') ? String(entrada.frete) : '9'
  // Frete 9 = sem ocorrência de transporte: não sobrescrever para 1/3 por peso/placa.
  // Só sugere modalidade quando o frete ainda não foi informado (caiu no default).
  const freteInformado = ['0', '1', '2', '3', '4', '9'].includes(String(entrada.frete || ''))
  if (!freteInformado) {
    if (placa) frete = '3'
    else if (kg > 0) frete = '1'
    else frete = '9'
  }
  if (frete === '9') {
    placa = ''
  }
  return {
    frete,
    placa,
    ufPlaca: frete === '9' ? '' : (entrada.ufPlaca || '').trim().toUpperCase().slice(0, 2),
    volumes: (entrada.volumes || '').trim() || (kg > 0 ? '1' : ''),
    especie: (entrada.especie || '').trim() || (kg > 0 ? 'GRANEL' : ''),
    pesoBruto: (entrada.pesoBruto || '').trim() || pesoSugestao,
    pesoLiquido: (entrada.pesoLiquido || '').trim() || pesoSugestao,
  }
}

export function xmlTemTransporte(xml: string): boolean {
  return /<(?:\w+:)?(?:veicTransp|vol|transporta)\b/.test(xml)
}

function formatarPesoBr(kg: number): string {
  return kg.toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })
}

function numeroBr(valor?: string | null): number {
  const limpo = String(valor || '').trim().replace(/\s/g, '')
  if (!limpo) return NaN
  // pt-BR com vírgula decimal: "60.200,000" / "60200,5"
  if (limpo.includes(',')) return Number(limpo.replace(/\./g, '').replace(',', '.'))
  // Já no padrão XML/JS (ponto decimal): "60200.000" / "60200"
  return Number(limpo)
}
