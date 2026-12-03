import path from 'node:path'

export const PASTA_BACKUPS = path.join(process.cwd(), 'backups')
export const DB_SQLITE = path.join(process.cwd(), 'prisma', 'dev.db')
export const PASTA_UPLOADS = path.join(process.cwd(), 'public', 'uploads')
export const PASTA_TRANSPORTES = path.join(process.cwd(), 'data', 'transportes')

/** Máximo de arquivos .zip mantidos em /backups (rotação). */
export const MAX_BACKUPS = 15

export function prefixoBackupHoje(agora = new Date()): string {
  const y = agora.getFullYear()
  const m = String(agora.getMonth() + 1).padStart(2, '0')
  const d = String(agora.getDate()).padStart(2, '0')
  return `farmpro-backup-${y}-${m}-${d}`
}

export function nomeArquivoBackup(agora = new Date()): string {
  const y = agora.getFullYear()
  const m = String(agora.getMonth() + 1).padStart(2, '0')
  const d = String(agora.getDate()).padStart(2, '0')
  const hh = String(agora.getHours()).padStart(2, '0')
  const mm = String(agora.getMinutes()).padStart(2, '0')
  const ss = String(agora.getSeconds()).padStart(2, '0')
  return `farmpro-backup-${y}-${m}-${d}-${hh}${mm}${ss}.zip`
}

/** Aceita nomes novos e legados na pasta /backups. */
export function ehNomeBackupZip(nome: string) {
  return /^(farmpro|agronota)-backup-[\w.-]+\.zip$/i.test(nome)
}
