@echo off
chcp 65001 >nul
set PYTHONUTF8=1
cd /d "%~dp0"
if exist .venv\Scripts\python.exe .venv\Scripts\python.exe -c "import yaml, requests, dotenv, numpy, pandas, sklearn, lightgbm, optuna" 2>nul && goto run
echo Installing packages. This takes a few minutes, only once.
call setup.bat nopause
if not exist .venv\Scripts\python.exe (echo Setup failed. Install Python 3.11+ with "Add to PATH" and try again. & pause & exit /b 1)
.venv\Scripts\python.exe -c "import yaml, requests, dotenv, numpy, pandas, sklearn, lightgbm, optuna"
if errorlevel 1 (echo. & echo Package install failed. See the messages above. & pause & exit /b 1)
:run
.venv\Scripts\python.exe -c "import tkinter" 2>nul || (echo tkinter missing: reinstall Python with "tcl/tk and IDLE" checked. & pause & exit /b 1)
start "" .venv\Scripts\pythonw.exe -m lab gui
