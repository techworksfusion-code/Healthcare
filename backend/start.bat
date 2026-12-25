@echo off
REM Start the clinic API. Double-click this file; it works from any folder.
cd /d "%~dp0"
if exist ".venv\Scripts\python.exe" (
    ".venv\Scripts\python.exe" run.py %*
) else (
    python run.py %*
)
if errorlevel 1 pause
