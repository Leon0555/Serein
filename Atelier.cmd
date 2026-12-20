@echo off
setlocal
set "appdir=%~dp0apps\atelier"
set "runtime=%appdir%\node_modules\electron\dist\electron.exe"
if not exist "%runtime%" goto missing
if not exist "%appdir%\dist\index.html" goto missing
start "Serein Atelier" /D "%appdir%" "%runtime%" "%appdir%"
exit /b 0

:missing
echo Serein Atelier is not built. Open the project README for setup.
pause
exit /b 1
