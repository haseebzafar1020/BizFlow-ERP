@echo off
setlocal

set "BIZFLOW_START_SCRIPT=%~dp0start-shop.bat"
set "BIZFLOW_PROJECT_DIR=%~dp0"

powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "$startup = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\Startup\BizFlow ERP.lnk'; $shell = New-Object -ComObject WScript.Shell; $shortcut = $shell.CreateShortcut($startup); $shortcut.TargetPath = $env:BIZFLOW_START_SCRIPT; $shortcut.WorkingDirectory = $env:BIZFLOW_PROJECT_DIR; $shortcut.Description = 'Start BizFlow ERP'; $shortcut.Save()"
if errorlevel 1 (
    echo Could not create the startup shortcut. Check that PowerShell is available.
    pause
    exit /b 1
)

echo BizFlow ERP will start when this Windows user signs in.
echo No administrator rights are needed.
pause
