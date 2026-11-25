import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { randomUUID } from 'node:crypto'

const PASTA_RAIZ = path.join(process.cwd(), 'data', 'transportes')

const PASTAS_OK = new Set(['danfe', 'cnh', 'crlv', 'comprovantes', 'outros'])

export function pastaTransporteValida(pasta: string) {
  return PASTAS_OK.has(pasta)
}

function nomeSeguro(original: string) {
  const base = path.basename(original || 'arquivo').replace(/[^\w.\-]+/g, '_').slice(0, 80)
  return base || 'arquivo'
}

/** Salva arquivo em data/transportes/{pasta}/ e devolve caminho relativo do projeto. */
export async function salvarArquivoTransporte(file: File, pasta: string) {
  if (!pastaTransporteValida(pasta)) {
    throw new Error('Pasta de arquivo inválida.')
  }
  const dir = path.join(PASTA_RAIZ, pasta)
  await mkdir(dir, { recursive: true })
  const nome = `${Date.now()}-${randomUUID().slice(0, 8)}-${nomeSeguro(file.name)}`
  const destino = path.join(dir, nome)
  const buf = Buffer.from(await file.arrayBuffer())
  if (buf.length === 0) throw new Error('Arquivo vazio.')
  if (buf.length > 15 * 1024 * 1024) throw new Error('Arquivo acima de 15 MB.')
  await writeFile(destino, buf)
  return path.join('data', 'transportes', pasta, nome).replace(/\\/g, '/')
}
