/**
 * CLI: gera backup agora via a mesma lógica do servidor (Prisma VACUUM INTO).
 * Uso: npm run backup
 */
import { createHash } from 'node:crypto'
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { PrismaClient } from '@prisma/client'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const PASTA_BACKUPS = path.join(root, 'backups')
const DB_SQLITE = path.join(root, 'prisma', 'dev.db')
const PASTA_UPLOADS = path.join(root, 'public', 'uploads')
const PASTA_TRANSPORTES = path.join(root, 'data', 'transportes')
const MAX_BACKUPS = 15

function nomeZip(agora = new Date()) {
  const y = agora.getFullYear()
  const m = String(agora.getMonth() + 1).padStart(2, '0')
  const d = String(agora.getDate()).padStart(2, '0')
  const hh = String(agora.getHours()).padStart(2, '0')
  const mm = String(agora.getMinutes()).padStart(2, '0')
  const ss = String(agora.getSeconds()).padStart(2, '0')
  return `farmpro-backup-${y}-${m}-${d}-${hh}${mm}${ss}.zip`
}

function run(cmd, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true })
    let err = ''
    child.stderr?.on('data', (b) => {
      err += b.toString('utf8')
    })
    child.on('error', reject)
    child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(err || `${cmd} exit ${code}`))))
  })
}

async function zipDir(staging, zipPath) {
  if (existsSync(zipPath)) await fs.unlink(zipPath)
  try {
    await run('tar', ['-a', '-cf', zipPath, '-C', staging, '.'])
    if (existsSync(zipPath)) return
  } catch {
    /* fallback */
  }
  if (process.platform === 'win32') {
    await run('powershell.exe', [
      '-NoProfile',
      '-Command',
      `Compress-Archive -Path "${staging}\\*" -DestinationPath "${zipPath}" -Force`,
    ])
  }
  if (!existsSync(zipPath)) throw new Error('Falha ao criar zip')
}

async function main() {
  const prisma = new PrismaClient()
  const agora = new Date()
  const nome = nomeZip(agora)
  const zipPath = path.join(PASTA_BACKUPS, nome)
  const staging = path.join(
    PASTA_BACKUPS,
    `.tmp-${createHash('sha1').update(String(Date.now())).digest('hex').slice(0, 10)}`,
  )

  try {
    if (!existsSync(DB_SQLITE)) throw new Error(`DB não encontrado: ${DB_SQLITE}`)
    await fs.mkdir(PASTA_BACKUPS, { recursive: true })
    await fs.mkdir(path.join(staging, 'prisma'), { recursive: true })
    const snap = path.join(staging, 'prisma', 'dev.db')
    const alvo = snap.replace(/\\/g, '/').replace(/'/g, "''")
    console.log('[backup] VACUUM INTO…')
    await prisma.$executeRawUnsafe(`VACUUM INTO '${alvo}'`)

    if (existsSync(PASTA_UPLOADS)) {
      await fs.cp(PASTA_UPLOADS, path.join(staging, 'public', 'uploads'), { recursive: true })
    }
    if (existsSync(PASTA_TRANSPORTES)) {
      await fs.cp(PASTA_TRANSPORTES, path.join(staging, 'data', 'transportes'), { recursive: true })
    }
    await fs.writeFile(
      path.join(staging, 'MANIFEST.json'),
      JSON.stringify({ app: 'farmpro', geradoEm: agora.toISOString(), via: 'cli' }, null, 2),
    )

    console.log('[backup] compactando…')
    await zipDir(staging, zipPath)

    const entries = (await fs.readdir(PASTA_BACKUPS))
      .filter(
        (n) =>
          (n.startsWith('farmpro-backup-') || n.startsWith('agronota-backup-')) &&
          n.endsWith('.zip'),
      )
      .map((n) => ({ n, p: path.join(PASTA_BACKUPS, n) }))
    const stats = await Promise.all(entries.map(async (e) => ({ ...e, m: (await fs.stat(e.p)).mtimeMs })))
    stats.sort((a, b) => b.m - a.m)
    for (const old of stats.slice(MAX_BACKUPS)) {
      await fs.unlink(old.p)
      console.log('[backup] removido antigo:', old.n)
    }

    const st = await fs.stat(zipPath)
    console.log(`[backup] ok: ${nome} (${(st.size / 1024 / 1024).toFixed(1)} MB)`)
  } finally {
    await fs.rm(staging, { recursive: true, force: true }).catch(() => {})
    await prisma.$disconnect()
  }
}

main().catch((e) => {
  console.error('[backup] erro:', e instanceof Error ? e.message : e)
  process.exit(1)
})
