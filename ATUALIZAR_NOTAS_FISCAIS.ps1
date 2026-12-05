# Atualiza o Farm Pro+ que voce roda em C:\Users\luis_\notas-fiscais
# com a correcao do filtro Milho (compra).
#
# PowerShell:
#   irm https://raw.githubusercontent.com/piotoassessoria-cloud/farm-pro-plus/main/ATUALIZAR_NOTAS_FISCAIS.ps1 | iex

$ErrorActionPreference = 'Stop'

$pasta = 'C:\Users\luis_\notas-fiscais'
if (-not (Test-Path (Join-Path $pasta 'package.json'))) {
  Write-Host "ERRO: nao achei $pasta\package.json" -ForegroundColor Red
  Write-Host "Ajuste o caminho da pasta no script." -ForegroundColor Red
  exit 1
}

Set-Location $pasta
Write-Host "Pasta: $pasta" -ForegroundColor Cyan

$base = 'https://raw.githubusercontent.com/piotoassessoria-cloud/farm-pro-plus/main'
New-Item -ItemType Directory -Force -Path '.\app\transportes\custos' | Out-Null
New-Item -ItemType Directory -Force -Path '.\lib' | Out-Null

Write-Host "1) Baixando arquivos corrigidos do GitHub..." -ForegroundColor Yellow
Invoke-WebRequest "$base/app/transportes/custos/page.tsx" -OutFile '.\app\transportes\custos\page.tsx'
Invoke-WebRequest "$base/lib/transportes.ts" -OutFile '.\lib\transportes.ts'

Write-Host "2) Apagando build antigo (.next)..." -ForegroundColor Yellow
if (Test-Path '.\.next') { Remove-Item -Recurse -Force '.\.next' }

Write-Host "3) npm run build (pode demorar)..." -ForegroundColor Yellow
npm run build
if ($LASTEXITCODE -ne 0) {
  Write-Host "ERRO no build." -ForegroundColor Red
  exit 1
}

Write-Host ""
Write-Host "OK! Agora rode:" -ForegroundColor Green
Write-Host "  npm run start" -ForegroundColor Green
Write-Host "Depois abra Custos e use Ctrl+Shift+R" -ForegroundColor Green
Write-Host "Deve aparecer: Filtro v3 · inclui Milho (compra)" -ForegroundColor Green
