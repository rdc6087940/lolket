@echo off
chcp 65001 >nul
set PYTHONUTF8=1
cd /d "%~dp0"
where python >nul 2>nul || (echo Python not found. Install Python 3.11+ with "Add to PATH". & pause & exit /b 1)
if not exist .venv\Scripts\python.exe python -m venv .venv
.venv\Scripts\python.exe -m pip install --upgrade pip
.venv\Scripts\python.exe -m pip install -r requirements.txt
if errorlevel 1 (echo. & echo pip install failed. Check your internet connection and run setup.bat again. & if not "%1"=="nopause" pause & exit /b 1)
if not exist config.yaml copy config.example.yaml config.yaml
if not exist .env copy .env.example .env
if not exist members.txt copy members.example.txt members.txt
echo.
echo Done. Double-click the app launcher (naejeon-lab GUI) to continue.
if "%1"=="nopause" exit /b 0
pause
