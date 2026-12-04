import { exigirSessao } from '@/lib/auth'
import { exportarBackupSqlite, restaurarBackupSqlite } from '@/lib/backup-sqlite'
import { jsonErro, respostaDeErro } from '@/lib/api-resposta'

const APPS_BACKUP_OK = new Set([
  'farmpro-sqlite',
  'farmpro',
  'farm-pro-plus',
  'agronota-sqlite',
  'agronota',
])

export async function GET() {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  const backup = await exportarBackupSqlite()
  return Response.json(backup)
}

export async function POST(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  let corpo: unknown
  try {
    corpo = await request.json()
  } catch {
    return jsonErro(400, 'Backup inválido.')
  }

  const backup = corpo as { app?: string } & Record<string, unknown>
  if (backup?.app && !APPS_BACKUP_OK.has(String(backup.app))) {
    return jsonErro(400, 'Este arquivo não é um backup válido do Farm Pro+.')
  }

  try {
    await restaurarBackupSqlite(backup as Parameters<typeof restaurarBackupSqlite>[0])
    return Response.json({ ok: true })
  } catch (error) {
    return respostaDeErro(error, 'Falha ao restaurar o backup.')
  }
}
