/**
 * Sobe o tunnel público para o Farm Pro +.
 *
 * Prioridade:
 * 1. Cloudflare nomeado → `.tunnel/config.yml` (domínio próprio)
 * 2. ngrok fixo → `.tunnel/ngrok.json` ou env NGROK_AUTHTOKEN + NGROK_DOMAIN
 * 3. Cloudflare rápido → URL aleatória (.trycloudflare.com)
 */
import { spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const cfConfig = path.join(root, '.tunnel', 'config.yml')
const ngrokConfig = path.join(root, '.tunnel', 'ngrok.json')
const target = process.env.TUNNEL_TARGET || 'http://127.0.0.1:3000'

function readJsonFile(file) {
  let raw = readFileSync(file, 'utf8')
  if (raw.charCodeAt(0) === 0xfeff) raw = raw.slice(1) // BOM
  return JSON.parse(raw)
}

function loadNgrok() {
  const fromEnv = {
    authtoken: (process.env.NGROK_AUTHTOKEN || '').trim(),
    domain: (process.env.NGROK_DOMAIN || process.env.TUNNEL_HOSTNAME || '').trim(),
  }
  if (!existsSync(ngrokConfig)) return fromEnv
  try {
    const j = readJsonFile(ngrokConfig)
    return {
      authtoken: String(j.authtoken || fromEnv.authtoken || '').trim(),
      domain: String(j.domain || fromEnv.domain || '').trim(),
    }
  } catch (err) {
    console.warn('[tunnel] falha ao ler .tunnel/ngrok.json:', err instanceof Error ? err.message : err)
    return fromEnv
  }
}

function run(cmd, args, envExtra = {}) {
  console.log(`[tunnel] ${cmd} ${args.join(' ')}`)
  const child = spawn(cmd, args, {
    cwd: root,
    stdio: 'inherit',
    shell: true,
    env: { ...process.env, ...envExtra },
  })
  child.on('exit', (code, signal) => {
    if (signal) process.kill(process.pid, signal)
    process.exit(code ?? 1)
  })
}

if (existsSync(cfConfig)) {
  console.log(`[tunnel] Cloudflare fixo: ${cfConfig}`)
  run('npx', ['--yes', 'cloudflared', 'tunnel', '--config', cfConfig, 'run'])
} else {
  const ngrok = loadNgrok()
  if (ngrok.authtoken && ngrok.domain) {
    console.log(`[tunnel] ngrok fixo: https://${ngrok.domain}`)
    run(
      'npx',
      ['--yes', 'ngrok', 'http', '--domain', ngrok.domain, '--log', 'stdout', '3000'],
      { NGROK_AUTHTOKEN: ngrok.authtoken },
    )
  } else {
    console.log('[tunnel] URL temporária Cloudflare (muda a cada start)')
    console.log('[tunnel] sem domínio próprio? URL fixa grátis: npm run tunnel:ngrok')
    run('npx', ['--yes', 'cloudflared', 'tunnel', '--url', target])
  }
}
