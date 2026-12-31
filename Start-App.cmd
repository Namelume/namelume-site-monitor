@echo off
setlocal
cd /d "%~dp0"
title Namelume Site Monitor

call scripts\prepare.cmd
if errorlevel 1 goto failed

echo Starting Namelume Site Monitor. The first start also downloads Electron, which can take a few minutes.
node scripts\dev.ts
if errorlevel 1 goto failed
exit /b 0

:failed
echo.
echo Something went wrong. Please read the messages above. For help, open an issue on GitHub.
pause
exit /b 1
