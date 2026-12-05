@echo off
title Farm Pro + - Servidor
cd /d "%~dp0"

echo ========================================================
echo   FARM PRO + - Gestao Rural, Fiscal e Frota
echo ========================================================
echo.

if not exist "package.json" goto erro_pasta

REM Sempre reconstrói para aplicar correções do GitHub (ex.: filtro Milho).
echo Atualizando codigo (git pull)...
if exist ".git" (
  git pull --ff-only
  if errorlevel 1 echo [AVISO] git pull falhou — usando codigo local.
) else (
  echo [AVISO] Pasta sem .git. Atualize o codigo manualmente se precisar.
)

echo.
echo Gerando build de producao (obrigatorio para ver correcoes)...
if exist ".next" rmdir /s /q ".next"
call npm run build
if errorlevel 1 goto erro_build
goto iniciar

:erro_pasta
echo [ERRO] Arquivo package.json nao encontrado nesta pasta.
echo Mantenha este arquivo .bat na pasta raiz do projeto.
echo.
pause
exit /b 1

:erro_build
echo.
echo [ERRO] Falha ao gerar o build de producao.
pause
exit /b 1

:iniciar
echo.
echo Iniciando o servidor em http://localhost:3000 ...
echo O navegador abrira automaticamente em 3 segundos.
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
