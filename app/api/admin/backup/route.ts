import { exigirAdmin } from '@/lib/auth'
import {
  criarBackupCompleto,
  garantirBackupDiario,
  listarBackups,
  MAX_BACKUPS,
  ultimoBackup,
} from '@/lib/backup'
import { jsonErro } from '@/lib/api-resposta'

/** Lista backups locais e dispara backup diário se ainda não houver um hoje. */
export async function GET() {
  const gate = await exigirAdmin()
  if (!gate.ok) return gate.response

  const diario = await garantirBackupDiario()
  const backups = await listarBackups()
  const ultimo = backups[0] || (await ultimoBackup())

  return Response.json({
    ok: true,
    maxBackups: MAX_BACKUPS,
    ultimo,
    backups,
    diario,
  })
}

/** Gera backup completo agora (VACUUM INTO + anexos → .zip). */
export async function POST() {
  const gate = await exigirAdmin()
  if (!gate.ok) return gate.response

  try {
    const resultado = await criarBackupCompleto()
    const backups = await listarBackups()
    return Response.json({
      ok: true,
      backup: resultado,
      backups,
      mensagem: `Backup ${resultado.nome} gerado (${resultado.tamanhoLegivel}).`,
    })
  } catch (erro) {
    const mensagem = erro instanceof Error ? erro.message : 'Falha ao gerar backup.'
    return jsonErro(500, mensagem)
  }
}
