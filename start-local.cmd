@echo off
cd /d "%~dp0"
if not exist node_modules call npm.cmd install
echo.
echo AFTER HOURS - local demo only
echo Open the Local URL printed below. Admin is at /admin.
echo Close this window or press Ctrl+C to stop.
echo.
call npm.cmd run dev
pause
