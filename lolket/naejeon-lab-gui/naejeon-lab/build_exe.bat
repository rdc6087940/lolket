@echo off
rem Optional: build a single folder app (dist\naejeon-lab\naejeon-lab.exe). Copy config.example.yaml, .env.example and web next to the exe.
chcp 65001 >nul
set PYTHONUTF8=1
cd /d "%~dp0"
if not exist .venv\Scripts\python.exe (echo Run setup.bat first & pause & exit /b)
.venv\Scripts\python.exe -m pip install pyinstaller
.venv\Scripts\pyinstaller.exe --noconfirm --windowed --name naejeon-lab --collect-all lightgbm --collect-all optuna --collect-all sklearn --add-data "web;web" app.py
echo.
echo Done: dist\naejeon-lab\naejeon-lab.exe
pause
