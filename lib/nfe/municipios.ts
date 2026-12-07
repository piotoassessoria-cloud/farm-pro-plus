import tabela from './municipios.json'

// Municípios do IBGE. O CEP é o início da faixa postal do município; as cidades que o emissor já usava conservam o CEP anterior.

type Linha = [codigo: string, nome: string, uf: string, cep: string]

export type MunicipioIbge = { codigo: string; nome: string; cep: string }
export type MunicipioLista = { nome: string; uf: string; codigo: string }

const POR_CHAVE = new Map<string, MunicipioIbge>()
const LISTA: MunicipioLista[] = []

for (const [codigo, nome, uf, cep] of tabela as Linha[]) {
  POR_CHAVE.set(`${normalizar(nome)}|${uf}`, { codigo, nome, cep })
  LISTA.push({ nome, uf, codigo })
}

export function buscarMunicipio(municipio: string, uf: string): MunicipioIbge | null {
  const ufN = uf.trim().toUpperCase()
  for (const nome of variantesNomeMunicipio(normalizar(municipio))) {
    const hit = POR_CHAVE.get(`${nome}|${ufN}`)
    if (hit) return hit
  }
  return null
}

/** Grafias comuns que o IBGE e o cadastro divergem (Isabel/Izabel etc.). */
function variantesNomeMunicipio(nome: string): string[] {
  const base = String(nome || '').trim()
  if (!base) return []
  const saida = new Set<string>([base])
  if (/\bisabel\b/.test(base)) saida.add(base.replace(/\bisabel\b/g, 'izabel'))
  if (/\bizabel\b/.test(base)) saida.add(base.replace(/\bizabel\b/g, 'isabel'))
  return [...saida]
}

export function listarMunicipios(): MunicipioLista[] {
  return LISTA
}

export function filtrarMunicipios(texto: string, limite = 30): MunicipioLista[] {
  const consulta = normalizar(texto)
  if (consulta.length < 2) return []
  const digitos = texto.replace(/\D/g, '')
  const saida: MunicipioLista[] = []
  for (const item of LISTA) {
    const alvo = normalizar(`${item.nome} ${item.uf}`)
    if (alvo.includes(consulta) || (digitos.length >= 2 && item.codigo.includes(digitos))) {
      saida.push(item)
      if (saida.length >= limite) break
    }
  }
  return saida
}

function normalizar(valor: string): string {
  return valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}
