@echo off
title Farm Pro + - Atualizar
cd /d "%~dp0"

echo ========================================================
echo   FARM PRO + - Baixar codigo e reconstruir
echo ========================================================
echo.

if not exist "package.json" (
  echo [ERRO] package.json nao encontrado.
  pause
  exit /b 1
)

if exist ".git" (
  echo Baixando atualizacoes do GitHub...
  git pull --ff-only origin main
  if errorlevel 1 (
    echo [ERRO] Nao foi possivel atualizar via git.
    pause
    exit /b 1
  )
) else (
  echo [ERRO] Pasta sem .git.
  echo Baixe o projeto atualizado ou clone de novo:
  echo   git clone https://github.com/piotoassessoria-cloud/farm-pro-plus
  pause
  exit /b 1
)

echo.
echo Removendo build antigo...
if exist ".next" rmdir /s /q ".next"

echo Gerando build novo...
call npm run build
if errorlevel 1 (
  echo [ERRO] Falha no build.
  pause
  exit /b 1
)

echo.
echo OK. Agora rode Iniciar_Farm_Pro_Plus.bat
echo No filtro Categoria deve aparecer: Milho (compra)
pause
