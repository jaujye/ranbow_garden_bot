@echo off
echo Starting Rainbow Garden LINE Bot Development Environment...
echo.

echo Starting localtunnel with fixed subdomain...
start "Localtunnel" cmd /k "lt --port 3000 --subdomain rainbow-garden-bot"
timeout /t 3 /nobreak > nul

echo Starting development server...
start "Dev Server" cmd /k "npm run dev"

echo.
echo ================================
echo Development environment started!
echo ================================
echo Webhook URL: https://rainbow-garden-bot.loca.lt/webhook
echo Local Server: http://localhost:3000
echo.
echo Press any key to continue...
pause > nul