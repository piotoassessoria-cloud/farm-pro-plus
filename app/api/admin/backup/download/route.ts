import { createReadStream } from 'node:fs'
import { Readable } from 'node:stream'
import { exigirAdmin } from '@/lib/auth'
import { caminhoBackupSeguro } from '@/lib/backup'
import { jsonErro } from '@/lib/api-resposta'

/** Baixa um .zip de /backups (somente ADMIN). Query: ?nome=agronota-backup-....zip */
export async function GET(request: Request) {
  const gate = await exigirAdmin()
  if (!gate.ok) return gate.response

  const url = new URL(request.url)
  const nome = String(url.searchParams.get('nome') || '').trim()
  const caminho = caminhoBackupSeguro(nome)
  if (!caminho) {
    return jsonErro(404, 'Backup não encontrado.')
  }

  const stream = createReadStream(caminho)
  const webStream = Readable.toWeb(stream) as unknown as ReadableStream

  return new Response(webStream, {
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="${pathBasename(caminho)}"`,
      'Cache-Control': 'no-store',
    },
  })
}

function pathBasename(p: string): string {
  return p.replace(/^.*[\\/]/, '')
}
