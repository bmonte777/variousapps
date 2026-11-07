@echo off
rem Double-click to rebuild the shot plan (src\data\shots.json) and the storyboard (docs\storyboard.md),
rem then run the plan checks. Needs Python 3 (free in the Microsoft Store).
cd /d "%~dp0"
set PYTHONUTF8=1
where py >nul 2>nul && (set PY=py -3) || (set PY=python)
echo Writing the shot plan...
%PY% tools\generate_shots.py > nul || goto fail
echo Writing the storyboard...
%PY% tools\build_storyboard.py || goto fail
echo Checking the plan...
%PY% tools\check_shots.py || goto fail
echo.
echo Done. Upload the changed files to GitHub to rebuild the apps.
pause
exit /b 0
:fail
echo.
echo Something went wrong - see the message above. If Python is missing, install "Python 3" from the Microsoft Store.
pause
exit /b 1
