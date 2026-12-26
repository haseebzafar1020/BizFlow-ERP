@echo off
setlocal

powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "$startup = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\Startup\BizFlow ERP.lnk'; if (Test-Path -LiteralPath $startup) { Remove-Item -LiteralPath $startup; Write-Host 'BizFlow ERP startup shortcut removed.' } else { Write-Host 'BizFlow ERP startup shortcut was not found.' }"
if errorlevel 1 (
    echo Could not remove the startup shortcut.
    pause
    exit /b 1
)

pause
