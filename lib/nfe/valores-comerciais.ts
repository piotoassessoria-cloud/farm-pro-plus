/**
 * Regra SEFAZ (rejeição 629):
 * qCom (4 casas) × vUnCom (4 casas) → vProd (2 casas).
 * A UI e o XML precisam usar a mesma fórmula para o total não “pular” na autorização.
 */

export type ValoresComerciais = {
  quantidade: number
  valorUnitario: number
  qCom: string
  vUnCom: string
  total: number
  totalCentavos: number
}

/** Normaliza qty/unitário e devolve o total fiscal (2 casas). */
export function valoresComerciais(quantidade: number, valorUnitario: number): ValoresComerciais {
  const q4 = Math.round(Number(quantidade) * 10_000)
  const u4 = Math.round(Number(valorUnitario) * 10_000)
  if (!(q4 > 0) || !(u4 > 0)) {
    return {
      quantidade: 0,
      valorUnitario: 0,
      qCom: '0.0000',
      vUnCom: '0.0000',
      total: 0,
      totalCentavos: 0,
    }
  }
  const totalCentavos = Math.round((q4 * u4) / 1_000_000)
  return {
    quantidade: q4 / 10_000,
    valorUnitario: u4 / 10_000,
    qCom: (q4 / 10_000).toFixed(4),
    vUnCom: (u4 / 10_000).toFixed(4),
    total: totalCentavos / 100,
    totalCentavos,
  }
}

/** Total fiscal de um item (2 casas) — use na grade/resumo em vez de qty×unit float. */
export function totalItemFiscal(quantidade: number, valorUnitario: number): number {
  return valoresComerciais(quantidade, valorUnitario).total
}

/**
 * A partir de um total desejado (2 casas), acha o vUnCom de 4 casas que mais se aproxima.
 * O total fiscal resultante pode diferir alguns centavos — é o máximo possível na regra 629.
 */
export function unitarioDeTotal(quantidade: number, totalDesejado: number): ValoresComerciais {
  const q4 = Math.round(Number(quantidade) * 10_000)
  const totalCentavos = Math.round(Number(totalDesejado) * 100)
  if (!(q4 > 0) || !(totalCentavos > 0)) {
    return valoresComerciais(0, 0)
  }
  // u4 ≈ totalCentavos * 1e6 / q4
  const u4 = Math.max(1, Math.round((totalCentavos * 1_000_000) / q4))
  return valoresComerciais(q4 / 10_000, u4 / 10_000)
}
