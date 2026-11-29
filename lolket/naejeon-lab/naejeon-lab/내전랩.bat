@echo off
chcp 65001 >nul
set PYTHONUTF8=1
cd /d "%~dp0"
if not exist .venv\Scripts\pythonw.exe (
  echo First run: installing packages. This takes a few minutes, only once.
  call setup.bat nopause
)
if not exist .venv\Scripts\pythonw.exe (echo Setup failed. Install Python 3.11+ with "Add to PATH" and try again. & pause & exit /b)
.venv\Scripts\python.exe -c "import tkinter" 2>nul || (echo tkinter missing: reinstall Python with "tcl/tk and IDLE" checked. & pause & exit /b)
start "" .venv\Scripts\pythonw.exe -m lab gui
