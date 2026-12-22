@echo off
title IDP-420 Project Runner

:: Set current working directory to the folder containing this batch file
cd /d "%~dp0"

:: Activate virtual environment if present
if exist ".venv\Scripts\activate.bat" (
    echo Activating virtual environment...
    call ".venv\Scripts\activate.bat"
) else (
    echo [WARNING] Virtual environment .venv not found. Using system Python...
)

:: Navigate to IDP-420 directory and run main.py
if exist "IDP-420\main.py" (
    cd IDP-420
    echo Launching IDP-420\main.py...
    echo ========================================================
    python main.py %*
) else (
    echo [ERROR] IDP-420\main.py was not found in %CD%.
)

if %ERRORLEVEL% NEQ 0 (
    echo.
    echo [ERROR] Project exited with code %ERRORLEVEL%.
)

echo.
echo Press any key to exit...
pause >nul
