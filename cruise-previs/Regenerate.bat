@echo off
rem Double-click to rebuild every ship's shot plan (src\data\ships\*.json) and storyboard
rem (docs\storyboards\*.md), then run the plan checks for all ships. It can also rebuild the map
rem (src\data\geo) from the raw map data in tools\geo_raw. Needs Python 3 (free in the Microsoft Store).
cd /d "%~dp0"
set PYTHONUTF8=1
where py >nul 2>nul && (set PY=py -3) || (set PY=python)
echo Writing the shot plans for all ships...
%PY% tools\generate_shots.py --all || goto fail
echo Writing the storyboards...
%PY% tools\build_storyboard.py --all || goto fail
echo Checking the plans...
%PY% tools\check_shots.py --all || goto fail
echo.
choice /c YN /n /t 20 /d N /m "Rebuild the map as well? Only needed after new map data was downloaded. [Y/N, N in 20 s] "
if errorlevel 2 goto done
echo Checking the map tools...
%PY% -c "import numpy, cv2, PIL, scipy" >nul 2>nul
if errorlevel 1 (
  echo Installing the map tools: numpy, opencv, pillow, scipy...
  %PY% -m pip install --quiet numpy opencv-python-headless pillow scipy || goto fail
)
echo Building the map - this takes a minute or two...
%PY% tools\build_geo.py || goto fail
:done
echo.
echo Done. Upload the changed files to GitHub to rebuild the apps.
pause
exit /b 0
:fail
echo.
echo Something went wrong - see the message above. If Python is missing, install "Python 3" from the Microsoft Store.
pause
exit /b 1
