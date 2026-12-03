import { exportarBackupSqlite, restaurarBackupSqlite } from '@/lib/backup-sqlite'
import { jsonErro } from '@/lib/api-resposta'

export async function GET() {
  const backup = await exportarBackupSqlite()
  return Response.json(backup)
}

export async function POST(request: Request) {
  let corpo: unknown
  try {
    corpo = await request.json()
  } catch {
    return jsonErro(400, 'Backup inválido.')
  }

  const backup = corpo as { app?: string } & Record<string, unknown>
  if (backup?.app && backup.app !== 'agronota-sqlite' && backup.app !== 'agronota') {
    return jsonErro(400, 'Este arquivo não é um backup do AgroNota.')
  }

  try {
    await restaurarBackupSqlite(backup as Parameters<typeof restaurarBackupSqlite>[0])
    return Response.json({ ok: true })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao restaurar o backup.'
    return jsonErro(500, mensagem)
  }
}
