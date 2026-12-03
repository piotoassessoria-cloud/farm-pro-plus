@echo off
chcp 65001 >nul
title Farm Pro + | Servidor de Producao
cd /d "%~dp0"

echo ========================================================
echo   FARM PRO + - Gestao Rural, Fiscal ^& Frota
echo ========================================================
echo.

if not exist "package.json" (
    echo [ERRO] Arquivo package.json nao encontrado nesta pasta.
    pause
    exit /b 1
)

if not exist ".next" (
    echo [AVISO] Build de producao nao encontrado. Gerando build agora...
    call npm run build
    if errorlevel 1 (
        pause
        exit /b 1
    )
)

echo Iniciando o servidor em http://localhost:3000 ...
echo O navegador sera aberto automaticamente em 3 segundos.
echo.
echo [IMPORTANTE] Mantenha esta janela aberta enquanto usar o sistema.
echo Para encerrar com seguranca, pressione Ctrl + C nesta janela.
echo ========================================================
echo.

start "" cmd /c "timeout /t 3 /nobreak >nul && start http://localhost:3000"
call npm run start

echo.
echo Servidor encerrado.
pause
