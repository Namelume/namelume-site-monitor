@echo off
rem Gets the building tools the first time, and again when their list has changed.
rem The .cmd files in the main folder start this. It ends with code 1 when something fails.

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found on this computer.
  exit /b 1
)

rem npm writes .package-lock.json last, so without it the tools are incomplete.
if not exist "node_modules\.package-lock.json" goto wait_for_app
fc /b package-lock.json "node_modules\.installed-lock" >nul 2>nul
if not errorlevel 1 exit /b 0

:wait_for_app
rem Windows cannot replace the tools while the app is running from them.
if not exist "node_modules\electron\dist\electron.exe" goto install
2>nul (>>"node_modules\electron\dist\electron.exe" (call )) && goto install
echo.
echo Namelume Site Monitor is still open. Please close its window, then press any key here.
echo If you cannot find the window, restart your computer and start this file again.
pause >nul
goto wait_for_app

:install
echo Getting the building tools. This can take a few minutes...
if exist "node_modules\.installed-lock" del "node_modules\.installed-lock"
call npm ci --no-fund --no-audit
if not exist "node_modules\.package-lock.json" (
  echo The building tools could not be installed.
  exit /b 1
)
copy /y package-lock.json "node_modules\.installed-lock" >nul
exit /b 0
