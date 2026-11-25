const PARES: Record<string, string> = {
  '5101': '1201',
  '6101': '2201',
  '5102': '1201',
  '6102': '2201',
  '5104': '1201',
  '5551': '1201',
  '1101': '5201',
  '2101': '6201',
  '1102': '5201',
  '2102': '6201',
  '1201': '5101',
  '2201': '6101',
  '5201': '1101',
  '6201': '2101',
}

export function cfopDevolucao(cfopOriginal: string, mesmaUf: boolean): string {
  const original = cfopOriginal.replace(/\D/g, '')
  const par = PARES[original]
  if (par && interno(par) === mesmaUf) return par
  if (par === '1201' || par === '2201') return mesmaUf ? '1201' : '2201'
  if (par === '5201' || par === '6201') return mesmaUf ? '5201' : '6201'
  if (par === '5101' || par === '6101') return mesmaUf ? '5101' : '6101'
  if (par === '1101' || par === '2101') return mesmaUf ? '1101' : '2101'
  const eraSaida = original.startsWith('5') || original.startsWith('6') || original.startsWith('7')
  return eraSaida ? (mesmaUf ? '1201' : '2201') : (mesmaUf ? '5201' : '6201')
}

export function operacaoDevolucao(cfop: string): 'entrada' | 'saida' {
  return cfop.startsWith('1') || cfop.startsWith('2') || cfop.startsWith('3') ? 'entrada' : 'saida'
}

function interno(cfop: string) {
  return cfop.startsWith('1') || cfop.startsWith('5')
}
