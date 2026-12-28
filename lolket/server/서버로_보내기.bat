@echo off
chcp 65001 >nul
setlocal EnableExtensions
cd /d "%~dp0"
set "LAB=%~dp0..\naejeon-lab-gui\naejeon-lab"
set "SSHO=-o StrictHostKeyChecking=accept-new -o ServerAliveInterval=30"
echo ==================================================
echo   Roonging: send programs to the Oracle server
echo ==================================================
echo   1 = First move  (programs + analysis DB + settings)
echo   2 = Update only (programs; server DB and settings stay)
echo.
choice /c 12 /n /m "Choose 1 or 2: "
set MODE=%errorlevel%
if not exist "%LAB%\lab\autorun.py" (echo [X] Analysis lab folder not found: %LAB% & pause & exit /b 1)
where ssh >nul 2>nul || (echo [X] ssh not found. Settings - Apps - Optional features - add "OpenSSH Client". & pause & exit /b 1)
where tar >nul 2>nul || (echo [X] tar not found. Windows 10 1803 or newer is needed. & pause & exit /b 1)
echo.
set /p IP=Server public IP address: 
set /p KEY=SSH private key file (drag the file into this window, then Enter): 
set KEY=%KEY:"=%
if not exist "%KEY%" (echo [X] Key file not found: %KEY% & pause & exit /b 1)
rem OpenSSH refuses a key file that other Windows users can read
icacls "%KEY%" /inheritance:r /grant:r "%USERNAME%:R" >nul
echo.
echo Connecting...
ssh -i "%KEY%" %SSHO% ubuntu@%IP% "mkdir -p ~/roong/server ~/roong/naejeon-lab && echo connected"
if errorlevel 1 (echo [X] Could not connect. Check the IP, the key file, and that the server is running. & pause & exit /b 1)

if "%MODE%"=="1" (
  echo.
  echo !! Close the analysis lab window ^(naejeon lab^) on this PC before continuing.
  pause
  ssh -i "%KEY%" %SSHO% ubuntu@%IP% "test -f ~/roong/naejeon-lab/data/lab.sqlite"
  if not errorlevel 1 (
    echo.
    echo !! The server already has an analysis DB. Sending again REPLACES it with this PC's DB.
    choice /c YN /n /m "Replace the server DB with this PC's DB? (Y/N): "
    if errorlevel 2 (echo Cancelled. Use option 2 to update programs only. & pause & exit /b 0)
  )
)

echo.
echo [1/3] Sending server programs...
tar -czf - --exclude=node_modules --exclude=.env --exclude=voice-state.json --exclude=send.tmp -C "%~dp0." . | ssh -i "%KEY%" %SSHO% ubuntu@%IP% "tar -xzf - -C ~/roong/server"
if errorlevel 1 (echo [X] Sending failed. & pause & exit /b 1)

echo [2/3] Sending the analysis lab...
if "%MODE%"=="1" (
  echo       The DB is big ^(over 10 GB^). This can take a long time - do not close this window.
  tar -czf - --exclude=.venv --exclude=__pycache__ --exclude=gui_error.log -C "%LAB%" . | ssh -i "%KEY%" %SSHO% ubuntu@%IP% "tar -xzf - -C ~/roong/naejeon-lab"
) else (
  tar -czf - --exclude=.venv --exclude=__pycache__ --exclude=gui_error.log --exclude=./data --exclude=./output --exclude=./.env --exclude=./config.yaml --exclude=./config.yaml.bak --exclude=./members.txt -C "%LAB%" . | ssh -i "%KEY%" %SSHO% ubuntu@%IP% "tar -xzf - -C ~/roong/naejeon-lab"
)
if errorlevel 1 (echo [X] Sending failed. & pause & exit /b 1)

echo [3/3] Installing on the server...
if "%MODE%"=="1" (set "ARG=") else (set "ARG=--update")
ssh -t -i "%KEY%" %SSHO% ubuntu@%IP% "sed -i 's/\r$//' ~/roong/server/setup.sh ~/roong/server/systemd/* && bash ~/roong/server/setup.sh %ARG%"
echo.
echo Done. Open roonging.com admin page - Server status.
pause
