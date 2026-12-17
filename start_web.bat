@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
  echo Creating GermanKeiv AI browser environment...
  py -3 -m venv .venv
  if errorlevel 1 python -m venv .venv
)
".venv\Scripts\python.exe" -m pip install --upgrade pip
".venv\Scripts\python.exe" -m pip install -r requirements-web.txt
if errorlevel 1 (
  echo.
  echo Setup failed. Check your internet connection and Python installation.
  pause
  exit /b 1
)
".venv\Scripts\python.exe" web_app.py
pause
