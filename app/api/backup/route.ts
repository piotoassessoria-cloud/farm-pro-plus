import { exportarBackupSqlite, restaurarBackupSqlite } from '@/lib/backup-sqlite'

export async function GET() {
  const backup = await exportarBackupSqlite()
  return Response.json(backup)
}

export async function POST(request: Request) {
  let corpo: unknown
  try {
    corpo = await request.json()
  } catch {
    return Response.json({ ok: false, erro: 'Backup inválido.' }, { status: 400 })
  }

  const backup = corpo as { app?: string } & Record<string, unknown>
  if (backup?.app && backup.app !== 'agronota-sqlite' && backup.app !== 'agronota') {
    return Response.json({ ok: false, erro: 'Este arquivo não é um backup do AgroNota.' }, { status: 400 })
  }

  try {
    await restaurarBackupSqlite(backup as Parameters<typeof restaurarBackupSqlite>[0])
    return Response.json({ ok: true })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao restaurar o backup.'
    return Response.json({ ok: false, erro: mensagem }, { status: 500 })
  }
}
