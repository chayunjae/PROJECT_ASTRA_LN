@echo off
setlocal
cd /d "%~dp0"
if not exist "tools\serve.mjs" if exist "serve.mjs" cd ..
where node.exe >nul 2>&1
if errorlevel 1 (
  echo This local build needs Node.js 24 on PATH.
  pause
  exit /b 1
)
if /i "%~1"=="--verify" goto verify
node.exe tools\serve.mjs --open
if errorlevel 1 pause
exit /b %errorlevel%
:verify
node.exe tools\serve.mjs --verify
exit /b %errorlevel%
