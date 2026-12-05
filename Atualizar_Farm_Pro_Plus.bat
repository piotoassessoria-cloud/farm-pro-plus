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
  git pull --ff-only
  if errorlevel 1 (
    echo [AVISO] Nao foi possivel atualizar via git. Continuando com o codigo local.
  )
) else (
  echo [AVISO] Pasta sem .git — atualize o codigo manualmente e rode de novo.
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
echo Pronto. Agora use Iniciar_Farm_Pro_Plus.bat
pause
