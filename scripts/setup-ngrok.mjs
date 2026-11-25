/**
 * Configura URL fixa grátis via ngrok (sem domínio na Cloudflare).
 *
 * 1. Crie conta em https://dashboard.ngrok.com/signup
 * 2. Copie o authtoken: https://dashboard.ngrok.com/get-started/your-authtoken
 * 3. Reserve o domínio grátis: https://dashboard.ngrok.com/domains
 *    (ex.: algo-aleatorio.ngrok-free.app)
 * 4. Rode:
 *      $env:NGROK_AUTHTOKEN="seu_token"
 *      $env:NGROK_DOMAIN="algo-aleatorio.ngrok-free.app"
 *      npm run tunnel:ngrok
 */
import { existsSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const tunnelDir = path.join(root, '.tunnel')
const outFile = path.join(tunnelDir, 'ngrok.json')
const envLocal = path.join(root, '.env.local')

const authtoken = (process.env.NGROK_AUTHTOKEN || '').trim()
const domain = (process.env.NGROK_DOMAIN || process.env.TUNNEL_HOSTNAME || '')
  .trim()
  .toLowerCase()
  .replace(/^https?:\/\//, '')
  .replace(/\/$/, '')

if (!authtoken || !domain) {
  console.error(`
URL fixa sem domínio Cloudflare → use ngrok (plano free).

Passos:
  1) Conta:     https://dashboard.ngrok.com/signup
  2) Authtoken: https://dashboard.ngrok.com/get-started/your-authtoken
  3) Domínio:   https://dashboard.ngrok.com/domains
     (claim "Free Static Domain", ex.: agronota-luis.ngrok-free.app)

Depois no PowerShell:

  $env:NGROK_AUTHTOKEN="seu_token_aqui"
  $env:NGROK_DOMAIN="agronota-luis.ngrok-free.app"
  npm run tunnel:ngrok

Isso grava .tunnel/ngrok.json. Em seguida:

  npm run dev:online

A URL fica sempre https://SEU-DOMINIO.ngrok-free.app
`)
  process.exit(1)
}

mkdirSync(tunnelDir, { recursive: true })
writeFileSync(
  outFile,
  JSON.stringify({ authtoken, domain, provider: 'ngrok' }, null, 2) + '\n',
  'utf8',
)
writeFileSync(path.join(tunnelDir, 'hostname.txt'), `https://${domain}\n`, 'utf8')

// Garante TUNNEL_HOSTNAME / NGROK_DOMAIN no .env.local (sempre em linhas separadas)
let env = existsSync(envLocal) ? readFileSync(envLocal, 'utf8') : ''
if (!env.endsWith('\n') && env.length > 0) env += '\n'
if (!/^TUNNEL_HOSTNAME=/m.test(env)) {
  env += `TUNNEL_HOSTNAME=${domain}\n`
} else {
  env = env.replace(/^TUNNEL_HOSTNAME=.*$/m, `TUNNEL_HOSTNAME=${domain}`)
}
if (!/^NGROK_DOMAIN=/m.test(env)) {
  if (!env.endsWith('\n') && env.length > 0) env += '\n'
  env += `NGROK_DOMAIN=${domain}\n`
} else {
  env = env.replace(/^NGROK_DOMAIN=.*$/m, `NGROK_DOMAIN=${domain}`)
}
if (!env.endsWith('\n')) env += '\n'
writeFileSync(envLocal, env, 'utf8')

console.log(`
Pronto — URL fixa grátis:
  https://${domain}

Arquivo: .tunnel/ngrok.json
Next:    TUNNEL_HOSTNAME em .env.local

Suba com:
  npm run dev:online
`)
