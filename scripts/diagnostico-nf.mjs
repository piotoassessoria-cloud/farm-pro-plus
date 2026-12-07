/**
 * Uso (na pasta do app):
 *   node scripts/diagnostico-nf.mjs 3350707
 */
import { createRequire } from 'node:module'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

const numero = Number(String(process.argv[2] || '').replace(/\D/g, ''))
if (!numero) {
  console.error('Informe o número da NF. Ex.: node scripts/diagnostico-nf.mjs 3350707')
  process.exit(1)
}

const candidatos = [
  join(process.cwd(), 'prisma', 'dev.db'),
  join(process.cwd(), 'dev.db'),
  join(process.cwd(), 'prisma', 'prod.db'),
]

const dbPath = candidatos.find((p) => existsSync(p))
if (!dbPath) {
  console.error('Não achei o SQLite (prisma/dev.db). Rode na pasta do Farm Pro+ / notas-fiscais.')
  process.exit(1)
}

const require = createRequire(import.meta.url)
let Database
try {
  Database = require('better-sqlite3')
} catch {
  // fallback sem better-sqlite3: usa prisma via child? Prefer sqlite3 CLI tip.
  console.log('DB:', dbPath)
  console.log('')
  console.log('Rode no cmd:')
  console.log(`sqlite3 "${dbPath}" "SELECT numeroNota, serie, status, substr(payload,1,2000) FROM NotaFiscal WHERE numeroNota=${numero};"`)
  process.exit(0)
}

const db = new Database(dbPath, { readonly: true })
const rows = db
  .prepare(
    `SELECT id, numeroNota, serie, chaveAcesso, status, statusProcessamento, total, payload, updatedAt
     FROM NotaFiscal WHERE numeroNota = ? ORDER BY updatedAt DESC`,
  )
  .all(numero)

if (!rows.length) {
  console.error(`Nenhuma nota com número ${numero} encontrada em ${dbPath}`)
  process.exit(1)
}

for (const row of rows) {
  let payload = {}
  try {
    payload = JSON.parse(row.payload || '{}')
  } catch {
    payload = {}
  }
  const nota = payload.notaEmitida || payload
  const motivo =
    nota.motivoSefaz ||
    nota.xMotivo ||
    nota.motivo ||
    payload.motivoSefaz ||
    payload.xMotivo ||
    ''
  const cStat = nota.cStat || payload.cStat || ''
  console.log('---')
  console.log('Número:', row.numeroNota, 'Série:', row.serie)
  console.log('Status:', row.status)
  console.log('Chave:', row.chaveAcesso || '(sem chave)')
  console.log('Total:', row.total)
  console.log('cStat:', cStat || '(não encontrado)')
  console.log('Motivo SEFAZ:', motivo || '(não encontrado no payload)')
  if (!motivo) {
    const texto = JSON.stringify(payload)
    const m = texto.match(/"xMotivo"\s*:\s*"([^"]+)"/) || texto.match(/"motivoSefaz"\s*:\s*"([^"]+)"/)
    if (m) console.log('Motivo (busca):', m[1])
  }
}
