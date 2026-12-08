# Atualiza o Farm Pro+ que voce roda em C:\Users\luis_\notas-fiscais
# (filtro Milho, IA, IBGE Isabel/Izabel, frete por tonelada).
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
New-Item -ItemType Directory -Force -Path '.\app\transportes\fretes' | Out-Null
New-Item -ItemType Directory -Force -Path '.\lib' | Out-Null
New-Item -ItemType Directory -Force -Path '.\lib\cte' | Out-Null
New-Item -ItemType Directory -Force -Path '.\prisma\migrations\20261208150000_frete_valor_tonelada' | Out-Null

Write-Host "1) Baixando arquivos corrigidos do GitHub..." -ForegroundColor Yellow
New-Item -ItemType Directory -Force -Path '.\components\nota-fiscal' | Out-Null
New-Item -ItemType Directory -Force -Path '.\lib\ia' | Out-Null
Invoke-WebRequest "$base/app/transportes/custos/page.tsx" -OutFile '.\app\transportes\custos\page.tsx'
Invoke-WebRequest "$base/app/transportes/fretes/page.tsx" -OutFile '.\app\transportes\fretes\page.tsx'
Invoke-WebRequest "$base/lib/transportes.ts" -OutFile '.\lib\transportes.ts'
Invoke-WebRequest "$base/lib/persistencia-transportes.ts" -OutFile '.\lib\persistencia-transportes.ts'
Invoke-WebRequest "$base/lib/backup-sqlite.ts" -OutFile '.\lib\backup-sqlite.ts'
Invoke-WebRequest "$base/lib/cte/importar.ts" -OutFile '.\lib\cte\importar.ts'
Invoke-WebRequest "$base/prisma/schema.prisma" -OutFile '.\prisma\schema.prisma'
Invoke-WebRequest "$base/prisma/migrations/20261208150000_frete_valor_tonelada/migration.sql" -OutFile '.\prisma\migrations\20261208150000_frete_valor_tonelada\migration.sql'
Invoke-WebRequest "$base/components/nota-fiscal/additional-info-dialog.tsx" -OutFile '.\components\nota-fiscal\additional-info-dialog.tsx'
Invoke-WebRequest "$base/lib/acervo-agricola.ts" -OutFile '.\lib\acervo-agricola.ts'
Invoke-WebRequest "$base/lib/ia/consultar-fiscal.ts" -OutFile '.\lib\ia\consultar-fiscal.ts'
Invoke-WebRequest "$base/lib/ia/fiscal-system.ts" -OutFile '.\lib\ia\fiscal-system.ts'
Invoke-WebRequest "$base/lib/ia/obs-complementar-padrao.ts" -OutFile '.\lib\ia\obs-complementar-padrao.ts'
New-Item -ItemType Directory -Force -Path '.\app\api\ia\fiscal' | Out-Null
Invoke-WebRequest "$base/app/api/ia/fiscal/route.ts" -OutFile '.\app\api\ia\fiscal\route.ts'
New-Item -ItemType Directory -Force -Path '.\lib\nfe' | Out-Null
Invoke-WebRequest "$base/lib/nfe/municipios.ts" -OutFile '.\lib\nfe\municipios.ts'

Write-Host "2) Aplicando migration (valor por tonelada)..." -ForegroundColor Yellow
cmd /c "npx.cmd --yes prisma migrate deploy"
if ($LASTEXITCODE -ne 0) {
  Write-Host "Aviso: migrate deploy falhou — sincronizando schema com db push..." -ForegroundColor Yellow
  cmd /c "npx.cmd --yes prisma db push --accept-data-loss"
}

Write-Host "3) Apagando build antigo (.next)..." -ForegroundColor Yellow
if (Test-Path '.\.next') { Remove-Item -Recurse -Force '.\.next' }

Write-Host "4) npm run build (pode demorar)..." -ForegroundColor Yellow
# Prefer cmd para evitar bloqueio do npm.ps1 no PowerShell
cmd /c "npm.cmd run build"
if ($LASTEXITCODE -ne 0) {
  Write-Host "ERRO no build." -ForegroundColor Red
  exit 1
}

Write-Host ""
Write-Host "OK! Agora rode:" -ForegroundColor Green
Write-Host "  npm.cmd run start" -ForegroundColor Green
Write-Host "Depois abra Transportes > Fretes e use Ctrl+Shift+R" -ForegroundColor Green
Write-Host "No lancamento aparece: Valor por tonelada (R$)" -ForegroundColor Green
