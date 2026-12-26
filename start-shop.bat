@echo off
setlocal

echo Starting the BizFlow ERP backend...
start "BizFlow ERP Backend" /D "%~dp0backend" cmd /k "node src/main.js & echo. & echo [BizFlow ERP] The backend stopped or exited. Review any errors above; this window will stay open."

timeout /t 3 /nobreak >nul
start "" "http://localhost:5000"

echo The shop page was opened in your default browser.
echo Keep the BizFlow ERP Backend window open. If the server stops or errors, that window will show the message and remain open.
pause
