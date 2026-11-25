/**
 * Configura túnel Cloudflare com URL fixa (domínio na sua conta).
 *
 * Uso (PowerShell):
 *   $env:TUNNEL_HOSTNAME="app.seudominio.com.br"
 *   npm run tunnel:setup
 *
 * Pré-requisito: domínio ativo na Cloudflare.
 * O login abre o navegador uma vez (`cloudflared tunnel login`).
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync, readFileSync, readdirSync, statSync, copyFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import os from 'node:os'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const tunnelDir = path.join(root, '.tunnel')
const cloudflaredHome = path.join(os.homedir(), '.cloudflared')
const tunnelName = process.env.TUNNEL_NAME || 'agronota'
const hostname = (process.env.TUNNEL_HOSTNAME || '').trim().toLowerCase()

function run(cmd, args) {
  console.log(`\n> ${cmd} ${args.join(' ')}`)
  const r = spawnSync(cmd, args, { cwd: root, shell: true, stdio: 'inherit', env: process.env })
  if (r.status !== 0) {
    throw new Error(`Comando falhou (${r.status}): ${cmd}`)
  }
}

function npxCloudflared(args) {
  run('npx', ['--yes', 'cloudflared', ...args])
}

if (!hostname) {
  console.error(`
Defina o hostname fixo (domínio na Cloudflare), por exemplo:

  PowerShell:
    $env:TUNNEL_HOSTNAME="app.seudominio.com.br"
    npm run tunnel:setup

  CMD:
    set TUNNEL_HOSTNAME=app.seudominio.com.br
    npm run tunnel:setup

Sem domínio próprio o tunnel rápido (.trycloudflare.com) sempre muda a URL.
Veja DEPLOY_WEB.md seção B.
`)
  process.exit(1)
}

mkdirSync(tunnelDir, { recursive: true })

const cert = path.join(cloudflaredHome, 'cert.pem')
if (!existsSync(cert)) {
  console.log('Autenticando cloudflared (abra o browser e escolha o domínio)...')
  npxCloudflared(['tunnel', 'login'])
}

if (!existsSync(cert)) {
  console.error('Login não gerou cert.pem em ~/.cloudflared — tente de novo.')
  process.exit(1)
}

function credsIn(dir) {
  if (!existsSync(dir)) return []
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => ({ f, full: path.join(dir, f), mtime: statSync(path.join(dir, f)).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime)
}

let localCred = credsIn(tunnelDir)[0]
if (!localCred) {
  console.log(`Criando túnel nomeado "${tunnelName}"...`)
  npxCloudflared(['tunnel', 'create', tunnelName])
  const newest = credsIn(cloudflaredHome)[0]
  if (!newest) {
    console.error('Não achei o JSON de credenciais em ~/.cloudflared')
    process.exit(1)
  }
  copyFileSync(newest.full, path.join(tunnelDir, newest.f))
  localCred = { f: newest.f, full: path.join(tunnelDir, newest.f) }
  console.log(`Credenciais copiadas para .tunnel/${newest.f}`)
}

const tunnelId = path.basename(localCred.f, '.json')
const credPath = localCred.full.replace(/\\/g, '/')

console.log(`Roteando DNS ${hostname} → túnel ${tunnelName}...`)
try {
  npxCloudflared(['tunnel', 'route', 'dns', tunnelName, hostname])
} catch {
  console.warn('Aviso: route dns falhou (pode já existir). Siga se o CNAME já aponta para o túnel.')
}

const config = `tunnel: ${tunnelId}
credentials-file: ${credPath}

ingress:
  - hostname: ${hostname}
    service: http://localhost:3000
  - service: http_status:404
`

writeFileSync(path.join(tunnelDir, 'config.yml'), config, 'utf8')
writeFileSync(path.join(tunnelDir, 'hostname.txt'), `https://${hostname}\n`, 'utf8')

console.log(`
Pronto.
  Config:   .tunnel/config.yml
  URL fixa: https://${hostname}

Suba com:
  npm run dev:online

(o script detecta .tunnel/config.yml e usa o túnel nomeado)
`)
