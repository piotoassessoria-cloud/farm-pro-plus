# Farm Pro + na web (HTTPS gratuito via Cloudflare Tunnel)

O Farm Pro + continua rodando **localmente** (Next.js + SQLite). O Cloudflare Tunnel só publica a porta `3000` com HTTPS, sem abrir firewall nem mudar o banco.

Requisitos: Node.js, projeto instalado (`npm install`), e o app sobe em `http://localhost:3000`.

---

## A) URL temporária gratuita (`.trycloudflare.com`) — 1 comando

1. Na pasta do projeto:

```bash
npm run dev:online
```

Isso sobe o `next dev` e o tunnel juntos.

2. No terminal do tunnel, copie a URL HTTPS, por exemplo:

```text
https://algo-aleatorio.trycloudflare.com
```

3. Abra essa URL no navegador (celular, outro PC, etc.) e faça login.

Notas:

- A URL muda a cada execução do tunnel rápido. Para URL fixa, use a seção B (`npm run tunnel:setup`).
- O `next.config` já inclui `allowedDevOrigins: ['*.trycloudflare.com']` — sem isso o Next 16 bloqueia `/_next`/HMR no host do tunnel e a tela de login pode ficar em «Carregando acesso…».
- O cookie de sessão usa `Secure` automaticamente quando o acesso é HTTPS (via `x-forwarded-proto`).
- Em `localhost` HTTP o cookie continua sem `Secure`.
- SQLite e pastas locais (`prisma/dev.db`, uploads) permanecem na máquina.

Só o tunnel (com o app já rodando em outro terminal):

```bash
npm run tunnel
```

---

## B0) URL fixa **sem** domínio Cloudflare — ngrok (grátis)

Conta free do ngrok inclui **1 domínio estático** (ex.: `farmpro-luis.ngrok-free.app`).

1. Cadastro: https://dashboard.ngrok.com/signup  
2. Authtoken: https://dashboard.ngrok.com/get-started/your-authtoken  
3. Domínio free: https://dashboard.ngrok.com/domains → *Claim Domain*  
4. PowerShell:

```powershell
$env:NGROK_AUTHTOKEN="seu_token"
$env:NGROK_DOMAIN="seu-nome.ngrok-free.app"
npm run tunnel:ngrok
```

5. Depois, sempre:

```powershell
npm run dev:online
```

A URL fica fixa em `https://seu-nome.ngrok-free.app` (salva em `.tunnel/ngrok.json`).

---

## B) URL fixa com domínio próprio na Cloudflare — túnel nomeado

O tunnel rápido (`.trycloudflare.com`) **sempre** gera um link novo. Para o link ficar estável:

1. Conta + domínio ativo na [Cloudflare](https://dash.cloudflare.com) (ex.: `seuprodutor.com.br`).
2. No PowerShell, na pasta do projeto:

```powershell
$env:TUNNEL_HOSTNAME="app.seuprodutor.com.br"
npm run tunnel:setup
```

Isso faz login no browser (1×), cria o túnel `farmpro`, aponta o DNS e grava `.tunnel/config.yml` (gitignored).

3. Depois, sempre:

```bash
npm run dev:online
```

O script detecta `.tunnel/config.yml` e sobe o **túnel fixo**. Acesse `https://app.seuprodutor.com.br`.

Opcional no `.env.local` (para o Next liberar HMR nesse host):

```env
TUNNEL_HOSTNAME=app.seuprodutor.com.br
```

### Setup manual (alternativa)

```bash
npx --yes cloudflared tunnel login
npx --yes cloudflared tunnel create farmpro
npx --yes cloudflared tunnel route dns farmpro app.seuprodutor.com.br
```

Config em `%USERPROFILE%\.cloudflared\config.yml` ou use o gerado em `.tunnel/config.yml`.

### Serviço no Windows (opcional)

```bash
npx --yes cloudflared service install
```

(O Next.js ainda precisa estar na porta 3000.)

---

## Cookies e proxy

- Login/logout gravam `farmpro_session` com `secure` conforme HTTPS do cliente (cookie legado `agronota_session` ainda é lido e migrado).
- O `proxy.ts` redireciona login usando `x-forwarded-host` / `x-forwarded-proto`, para não mandar o usuário remoto para `localhost`.
- Forçar cookie seguro: `COOKIE_SECURE=true` no `.env`.
- Forçar cookie sem Secure (só diagnóstico local): `COOKIE_SECURE=false`.

## Segurança (rápido)

- Use senha forte no Farm Pro + — a URL pública é acessível na internet enquanto o tunnel estiver ligado.
- Em produção de longo prazo, prefira `next start` (build) em vez de `next dev`.
- Não compartilhe o arquivo de credenciais do túnel (`.json` em `.cloudflared`).
