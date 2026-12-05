# Força atualização do Farm Pro+ (filtro Milho / Custos).
# Uso: abra PowerShell NA PASTA do Farm Pro+ e rode:
#   powershell -ExecutionPolicy Bypass -File .\FORCAR_ATUALIZAR.ps1
# Ou, se ainda não tiver este arquivo:
#   irm https://raw.githubusercontent.com/piotoassessoria-cloud/farm-pro-plus/main/FORCAR_ATUALIZAR.ps1 | iex

$ErrorActionPreference = 'Stop'
Write-Host "========================================" -ForegroundColor Cyan
Write-Host " Farm Pro+ - Atualizacao forcada" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan

if (-not (Test-Path '.\package.json')) {
  Write-Host "ERRO: rode este script dentro da pasta do Farm Pro+ (onde esta o package.json)." -ForegroundColor Red
  exit 1
}

if (Test-Path '.\.git') {
  Write-Host "1) git fetch + reset para origin/main ..." -ForegroundColor Yellow
  git fetch origin main
  git checkout main
  git reset --hard origin/main
} else {
  Write-Host "AVISO: pasta sem .git. Baixando so os arquivos do filtro..." -ForegroundColor Yellow
  $base = 'https://raw.githubusercontent.com/piotoassessoria-cloud/farm-pro-plus/main'
  New-Item -ItemType Directory -Force -Path '.\app\transportes\custos' | Out-Null
  New-Item -ItemType Directory -Force -Path '.\lib' | Out-Null
  Invoke-WebRequest "$base/app/transportes/custos/page.tsx" -OutFile '.\app\transportes\custos\page.tsx'
  Invoke-WebRequest "$base/lib/transportes.ts" -OutFile '.\lib\transportes.ts'
}

Write-Host "2) Apagando .next antigo..." -ForegroundColor Yellow
if (Test-Path '.\.next') { Remove-Item -Recurse -Force '.\.next' }

Write-Host "3) npm run build..." -ForegroundColor Yellow
npm run build
if ($LASTEXITCODE -ne 0) {
  Write-Host "ERRO no build." -ForegroundColor Red
  exit 1
}

Write-Host ""
Write-Host "OK. Agora rode: npm run start" -ForegroundColor Green
Write-Host "Ou Iniciar_Farm_Pro_Plus.bat" -ForegroundColor Green
Write-Host "No filtro Categoria a ULTIMA opcao deve ser: Milho (compra)" -ForegroundColor Green
Write-Host "Se ainda nao aparecer, limpe o cache do navegador (Ctrl+Shift+R)." -ForegroundColor Green
