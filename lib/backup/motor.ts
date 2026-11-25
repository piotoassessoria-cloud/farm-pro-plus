import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import fs from 'node:fs/promises'
import path from 'node:path'
import { prisma } from '@/lib/db'
import {
  DB_SQLITE,
  MAX_BACKUPS,
  PASTA_BACKUPS,
  PASTA_TRANSPORTES,
  PASTA_UPLOADS,
  nomeArquivoBackup,
  prefixoBackupHoje,
} from '@/lib/backup/paths'
import { compactarPasta } from '@/lib/backup/zip'

export type BackupInfo = {
  nome: string
  caminho: string
  criadoEm: string
  tamanhoBytes: number
  tamanhoLegivel: string
}

export type ResultadoBackup = BackupInfo & {
  ok: true
  removidos: string[]
  incluiDb: boolean
  incluiUploads: boolean
  incluiTransportes: boolean
}

let backupEmAndamento: Promise<ResultadoBackup> | null = null

function tamanhoLegivel(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`
}

function caminhoSqliteSeguro(abs: string): string {
  return abs.replace(/\\/g, '/').replace(/'/g, "''")
}

async function copiarDiretorioSeExistir(origem: string, destino: string): Promise<boolean> {
  if (!existsSync(origem)) return false
  await fs.cp(origem, destino, { recursive: true, force: true })
  return true
}

async function vacuumInto(destinoDb: string): Promise<void> {
  if (!existsSync(DB_SQLITE)) {
    throw new Error(`Banco SQLite não encontrado em ${DB_SQLITE}.`)
  }
  await fs.mkdir(path.dirname(destinoDb), { recursive: true })
  if (existsSync(destinoDb)) await fs.unlink(destinoDb)
  const alvo = caminhoSqliteSeguro(destinoDb)
  // Snapshot consistente mesmo com Prisma/Next ativos.
  await prisma.$executeRawUnsafe(`VACUUM INTO '${alvo}'`)
  if (!existsSync(destinoDb)) {
    throw new Error('VACUUM INTO não gerou o arquivo de snapshot.')
  }
}

export async function listarBackups(): Promise<BackupInfo[]> {
  await fs.mkdir(PASTA_BACKUPS, { recursive: true })
  const nomes = await fs.readdir(PASTA_BACKUPS)
  const itens: BackupInfo[] = []
  for (const nome of nomes) {
    if (!nome.toLowerCase().endsWith('.zip')) continue
    if (!nome.startsWith('agronota-backup-')) continue
    const caminho = path.join(PASTA_BACKUPS, nome)
    const st = await fs.stat(caminho)
    if (!st.isFile()) continue
    itens.push({
      nome,
      caminho,
      criadoEm: st.mtime.toISOString(),
      tamanhoBytes: st.size,
      tamanhoLegivel: tamanhoLegivel(st.size),
    })
  }
  itens.sort((a, b) => (a.criadoEm < b.criadoEm ? 1 : -1))
  return itens
}

export async function ultimoBackup(): Promise<BackupInfo | null> {
  const lista = await listarBackups()
  return lista[0] || null
}

export function jaExisteBackupHoje(lista: BackupInfo[], agora = new Date()): boolean {
  const prefixo = prefixoBackupHoje(agora)
  return lista.some((b) => b.nome.startsWith(prefixo))
}

/** Remove zips além dos MAX_BACKUPS mais recentes. */
export async function rotacionarBackups(): Promise<string[]> {
  const lista = await listarBackups()
  const removidos: string[] = []
  for (const antigo of lista.slice(MAX_BACKUPS)) {
    try {
      await fs.unlink(antigo.caminho)
      removidos.push(antigo.nome)
    } catch {
      /* ignore */
    }
  }
  return removidos
}

/**
 * Gera snapshot VACUUM INTO + pastas de anexos em um .zip versionado em /backups.
 * Serializa chamadas concorrentes.
 */
export async function criarBackupCompleto(): Promise<ResultadoBackup> {
  if (backupEmAndamento) return backupEmAndamento

  backupEmAndamento = (async () => {
    const agora = new Date()
    const nomeZip = nomeArquivoBackup(agora)
    const zipPath = path.join(PASTA_BACKUPS, nomeZip)
    const staging = path.join(
      PASTA_BACKUPS,
      `.tmp-${createHash('sha1').update(`${Date.now()}-${Math.random()}`).digest('hex').slice(0, 12)}`,
    )

    try {
      await fs.mkdir(PASTA_BACKUPS, { recursive: true })
      await fs.mkdir(staging, { recursive: true })

      const dbSnap = path.join(staging, 'prisma', 'dev.db')
      await fs.mkdir(path.dirname(dbSnap), { recursive: true })
      await vacuumInto(dbSnap)

      const incluiUploads = await copiarDiretorioSeExistir(
        PASTA_UPLOADS,
        path.join(staging, 'public', 'uploads'),
      )
      const incluiTransportes = await copiarDiretorioSeExistir(
        PASTA_TRANSPORTES,
        path.join(staging, 'data', 'transportes'),
      )

      // Certificados A1 ficam no SQLite (Produtor); manifesto deixa isso explícito.
      await fs.writeFile(
        path.join(staging, 'MANIFEST.json'),
        JSON.stringify(
          {
            app: 'agronota',
            tipo: 'backup-arquivo',
            versao: 1,
            geradoEm: agora.toISOString(),
            conteudo: {
              sqlite: 'prisma/dev.db (VACUUM INTO)',
              uploads: incluiUploads ? 'public/uploads' : null,
              transportes: incluiTransportes ? 'data/transportes' : null,
              certificadosA1: 'incluídos no SQLite (tabela Produtor)',
            },
          },
          null,
          2,
        ),
        'utf8',
      )

      await compactarPasta(staging, zipPath)
      const st = await fs.stat(zipPath)
      const removidos = await rotacionarBackups()

      return {
        ok: true as const,
        nome: nomeZip,
        caminho: zipPath,
        criadoEm: st.mtime.toISOString(),
        tamanhoBytes: st.size,
        tamanhoLegivel: tamanhoLegivel(st.size),
        removidos,
        incluiDb: true,
        incluiUploads,
        incluiTransportes,
      }
    } finally {
      try {
        await fs.rm(staging, { recursive: true, force: true })
      } catch {
        /* ignore */
      }
    }
  })().finally(() => {
    backupEmAndamento = null
  })

  return backupEmAndamento
}

/** Caminho absoluto seguro para download (apenas arquivos em /backups). */
export function caminhoBackupSeguro(nome: string): string | null {
  const base = path.basename(nome)
  if (!base || base !== nome) return null
  if (!/^agronota-backup-[\w.-]+\.zip$/i.test(base)) return null
  const raiz = path.resolve(PASTA_BACKUPS)
  const absoluto = path.resolve(raiz, base)
  const relativo = path.relative(raiz, absoluto)
  if (!relativo || relativo.startsWith('..') || path.isAbsolute(relativo)) return null
  if (!existsSync(absoluto)) return null
  return absoluto
}
