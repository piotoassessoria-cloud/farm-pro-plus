export function ncmFiscal(descricao: string, ncm: string): string {
  const digitos = ncm.replace(/\D/g, '')
  if (digitos.length === 8) return digitos
  const nome = descricao
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
  if (!digitos && nome.includes('milho') && nome.includes('grao')) return '10059010'
  return digitos
}
