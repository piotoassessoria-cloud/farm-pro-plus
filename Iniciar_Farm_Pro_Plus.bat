@echo off
title Farm Pro + - Servidor
cd /d "%~dp0"

echo ========================================================
echo   FARM PRO + - Gestao Rural, Fiscal e Frota
echo ========================================================
echo.

if not exist "package.json" goto erro_pasta
if not exist ".next" goto gerar_build
goto iniciar

:erro_pasta
echo [ERRO] Arquivo package.json nao encontrado nesta pasta.
echo Mantenha este arquivo .bat na pasta raiz do projeto.
echo.
pause
exit /b 1

:gerar_build
echo [AVISO] Build de producao nao encontrado. Gerando build...
call npm run build
if errorlevel 1 goto erro_build
goto iniciar

:erro_build
echo.
echo [ERRO] Falha ao gerar o build de producao.
pause
exit /b 1

:iniciar
echo Iniciando o servidor em http://localhost:3000 ...
echo O navegador abrira automaticamente em 3 segundos.
echo.
echo Se faltarem correcoes recentes, rode antes Atualizar_Farm_Pro_Plus.bat
echo.
echo Mantenha esta janela aberta enquanto usar o sistema.
echo Para encerrar com seguranca, pressione Ctrl + C.
echo ========================================================
echo.

start "" cmd /c "timeout /t 3 /nobreak >nul && start http://localhost:3000"
call npm run start

echo.
echo Servidor encerrado.
pause
