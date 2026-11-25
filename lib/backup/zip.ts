import { spawn } from 'node:child_process'
import fs from 'node:fs/promises'
import path from 'node:path'
import { existsSync } from 'node:fs'

/** Empacota o conteúdo de `stagingDir` em `zipPath` (.zip). */
export async function compactarPasta(stagingDir: string, zipPath: string): Promise<void> {
  await fs.mkdir(path.dirname(zipPath), { recursive: true })
  if (existsSync(zipPath)) await fs.unlink(zipPath)

  // Windows 10+ / macOS / Linux com libarchive: tar -a cria .zip
  try {
    await run('tar', ['-a', '-cf', zipPath, '-C', stagingDir, '.'])
    if (existsSync(zipPath)) return
  } catch {
    /* fallback abaixo */
  }

  if (process.platform === 'win32') {
    const ps = [
      'Compress-Archive',
      '-Path',
      `"${stagingDir}\\*"`,
      '-DestinationPath',
      `"${zipPath}"`,
      '-Force',
    ].join(' ')
    await run('powershell.exe', ['-NoProfile', '-Command', ps])
    if (existsSync(zipPath)) return
  }

  throw new Error('Não foi possível criar o arquivo .zip do backup.')
}

function run(cmd: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      stdio: ['ignore', 'ignore', 'pipe'],
      shell: false,
      windowsHide: true,
    })
    let stderr = ''
    child.stderr?.on('data', (buf: Buffer) => {
      stderr += buf.toString('utf8')
    })
    child.on('error', reject)
    child.on('close', (code) => {
      if (code === 0) resolve()
      else reject(new Error(stderr.trim() || `${cmd} saiu com código ${code}`))
    })
  })
}
