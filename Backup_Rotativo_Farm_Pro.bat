@echo off
setlocal EnableExtensions EnableDelayedExpansion
title Farm Pro + - Backup Rotativo
cd /d "%~dp0"

rem ============================================================
rem Destino EXTRA opcional (Google Drive / OneDrive / HD externo).
rem Deixe vazio para usar so a pasta local backups\rotativos.
rem Exemplo:
rem   set "BACKUP_EXTRA_DIR=D:\OneDrive\FarmProBackups"
rem Ou grave o caminho em: backups\rotativos\destino-extra.txt
rem ============================================================
set "BACKUP_EXTRA_DIR="

set "ROOT=%CD%"
set "DEST_LOCAL=%ROOT%\backups\rotativos"
set "DB=%ROOT%\prisma\dev.db"
set "UPLOADS=%ROOT%\public\uploads"
set "TRANSPORTES=%ROOT%\data\transportes"
set "RETENCAO_DIAS=15"

echo ========================================================
echo   FARM PRO + - Backup rotativo
echo ========================================================
echo.

if not exist "%DB%" (
  echo [ERRO] Banco nao encontrado: prisma\dev.db
  pause
  exit /b 1
)

if not exist "%DEST_LOCAL%" mkdir "%DEST_LOCAL%" >nul 2>&1

if exist "%DEST_LOCAL%\destino-extra.txt" if "!BACKUP_EXTRA_DIR!"=="" (
  set /p BACKUP_EXTRA_DIR=<"%DEST_LOCAL%\destino-extra.txt"
)

for /f %%I in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmmss"') do set "STAMP=%%I"
set "NOME=farmpro-rotativo-%STAMP%"
set "STAGING=%DEST_LOCAL%\.tmp-%STAMP%"
set "ZIP=%DEST_LOCAL%\%NOME%.zip"

if exist "%STAGING%" rmdir /s /q "%STAGING%" >nul 2>&1
mkdir "%STAGING%\prisma" >nul 2>&1
mkdir "%STAGING%\config" >nul 2>&1

echo [1/4] Copiando banco SQLite de forma consistente...
node "%ROOT%\scripts\backup-rotativo-vacuum.cjs" "%STAGING%\prisma\dev.db"
if errorlevel 1 (
  echo       VACUUM indisponivel; usando copia direta do arquivo...
  copy /Y "%DB%" "%STAGING%\prisma\dev.db" >nul
  if exist "%DB%-wal" copy /Y "%DB%-wal" "%STAGING%\prisma\dev.db-wal" >nul
  if exist "%DB%-shm" copy /Y "%DB%-shm" "%STAGING%\prisma\dev.db-shm" >nul
  if exist "%DB%-journal" copy /Y "%DB%-journal" "%STAGING%\prisma\dev.db-journal" >nul
)

if not exist "%STAGING%\prisma\dev.db" (
  echo [ERRO] Falha ao copiar prisma\dev.db
  rmdir /s /q "%STAGING%" >nul 2>&1
  pause
  exit /b 1
)

echo [2/4] Incluindo uploads, transportes e configs locais...
if exist "%UPLOADS%" (
  mkdir "%STAGING%\public\uploads" >nul 2>&1
  robocopy "%UPLOADS%" "%STAGING%\public\uploads" /E /NFL /NDL /NJH /NJS /nc /ns /np >nul
)
if exist "%TRANSPORTES%" (
  mkdir "%STAGING%\data\transportes" >nul 2>&1
  robocopy "%TRANSPORTES%" "%STAGING%\data\transportes" /E /NFL /NDL /NJH /NJS /nc /ns /np >nul
)
if exist "%ROOT%\.env" copy /Y "%ROOT%\.env" "%STAGING%\config\.env" >nul
if exist "%ROOT%\.env.local" copy /Y "%ROOT%\.env.local" "%STAGING%\config\.env.local" >nul
> "%STAGING%\README.txt" echo Farm Pro + backup rotativo %STAMP%
>> "%STAGING%\README.txt" echo Certificados A1 ficam no SQLite ^(tabela Produtor^).

echo [3/4] Compactando %NOME%.zip ...
powershell -NoProfile -ExecutionPolicy Bypass -Command "Compress-Archive -Path ('%STAGING%\*') -DestinationPath '%ZIP%' -Force"
if not exist "%ZIP%" (
  echo [ERRO] Falha ao criar o ZIP.
  rmdir /s /q "%STAGING%" >nul 2>&1
  pause
  exit /b 1
)
rmdir /s /q "%STAGING%" >nul 2>&1
echo       OK: %ZIP%

if not "!BACKUP_EXTRA_DIR!"=="" (
  echo [3b] Copiando para destino extra: !BACKUP_EXTRA_DIR!
  if not exist "!BACKUP_EXTRA_DIR!" mkdir "!BACKUP_EXTRA_DIR!" >nul 2>&1
  copy /Y "%ZIP%" "!BACKUP_EXTRA_DIR!\%NOME%.zip" >nul
  if errorlevel 1 (
    echo [AVISO] Nao foi possivel copiar para o destino extra.
  ) else (
    echo       OK no destino extra.
  )
)

echo [4/4] Removendo rotativos com mais de %RETENCAO_DIAS% dias...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$limite=(Get-Date).AddDays(-%RETENCAO_DIAS%); Get-ChildItem -LiteralPath '%DEST_LOCAL%' -Filter 'farmpro-rotativo-*.zip' -File -ErrorAction SilentlyContinue | Where-Object { $_.LastWriteTime -lt $limite } | ForEach-Object { Remove-Item -LiteralPath $_.FullName -Force; Write-Host ('       removido: '+$_.Name) }"
if not "!BACKUP_EXTRA_DIR!"=="" (
  set "BACKUP_EXTRA_DIR=!BACKUP_EXTRA_DIR!"
  powershell -NoProfile -ExecutionPolicy Bypass -Command "$extra=$env:BACKUP_EXTRA_DIR; $limite=(Get-Date).AddDays(-%RETENCAO_DIAS%); if ($extra -and (Test-Path -LiteralPath $extra)) { Get-ChildItem -LiteralPath $extra -Filter 'farmpro-rotativo-*.zip' -File -ErrorAction SilentlyContinue | Where-Object { $_.LastWriteTime -lt $limite } | ForEach-Object { Remove-Item -LiteralPath $_.FullName -Force } }"
)

echo.
echo Backup rotativo concluido.
echo Pasta local: %DEST_LOCAL%
echo.
pause
endlocal
exit /b 0