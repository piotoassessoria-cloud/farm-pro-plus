/**
 * Antes de `dev:online`: libera a porta 3000 e encerra ngrok órfão
 * para evitar EADDRINUSE e ERR_NGROK_334.
 */
import { execSync } from 'node:child_process'
import process from 'node:process'

const PORTA = Number(process.env.PORT || 3000)

function log(msg) {
  console.log(`[dev:online-prep] ${msg}`)
}

function killPortWindows(porta) {
  try {
    const out = execSync(
      `powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort ${porta} -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique"`,
      { encoding: 'utf8', windowsHide: true },
    )
    const pids = [...new Set(out.split(/\r?\n/).map((s) => s.trim()).filter((s) => /^\d+$/.test(s)))]
    for (const pid of pids) {
      try {
        execSync(`taskkill /PID ${pid} /F /T`, { stdio: 'ignore', windowsHide: true })
        log(`encerrou PID ${pid} na porta ${porta}`)
      } catch {
        /* já saiu */
      }
    }
  } catch {
    /* nada na porta */
  }
}

function killPortUnix(porta) {
  try {
    const out = execSync(`lsof -ti tcp:${porta} || true`, { encoding: 'utf8' })
    const pids = [...new Set(out.split(/\s+/).map((s) => s.trim()).filter((s) => /^\d+$/.test(s)))]
    for (const pid of pids) {
      try {
        process.kill(Number(pid), 'SIGTERM')
        log(`encerrou PID ${pid} na porta ${porta}`)
      } catch {
        /* ignore */
      }
    }
  } catch {
    /* ignore */
  }
}

function killNgrokWindows() {
  try {
    execSync('taskkill /IM ngrok.exe /F', { stdio: 'ignore', windowsHide: true })
    log('encerrou ngrok.exe')
  } catch {
    /* não havia ngrok */
  }
}

function killNgrokUnix() {
  try {
    execSync('pkill -f ngrok || true', { stdio: 'ignore' })
    log('encerrou processos ngrok')
  } catch {
    /* ignore */
  }
}

log(`liberando porta ${PORTA} e ngrok…`)
if (process.platform === 'win32') {
  killPortWindows(PORTA)
  killNgrokWindows()
} else {
  killPortUnix(PORTA)
  killNgrokUnix()
}

// Pequena pausa para o SO liberar socket/domínio ngrok remoto.
try {
  if (process.platform === 'win32') {
    execSync('powershell -NoProfile -Command "Start-Sleep -Milliseconds 1500"', {
      stdio: 'ignore',
      windowsHide: true,
    })
  } else {
    execSync('sleep 1.5', { stdio: 'ignore' })
  }
} catch {
  /* ignore */
}
log('ok — subindo Next + tunnel')
