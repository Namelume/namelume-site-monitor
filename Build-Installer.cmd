@echo off
setlocal
cd /d "%~dp0"
title Namelume Site Monitor - build the installer

call scripts\prepare.cmd
if errorlevel 1 goto failed

echo Step 1 of 2: running the automatic tests...
node node_modules\vitest\vitest.mjs run --dir tests
if errorlevel 1 goto failed

echo.
echo Step 2 of 2: building the installer. The first time can take 10 minutes or more.
if exist "release\SHA256SUMS.txt" del "release\SHA256SUMS.txt"
node scripts\package.ts
if errorlevel 1 goto failed
rem This file is written last, so it proves that the build is complete.
if not exist "release\SHA256SUMS.txt" goto failed

echo.
echo Finished. The "release" folder opens now.
start "" "%~dp0release"
pause
exit /b 0

:failed
echo.
echo Something went wrong. Please read the messages above. For help, open an issue on GitHub.
pause
exit /b 1
