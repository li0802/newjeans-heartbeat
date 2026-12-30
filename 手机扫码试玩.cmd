@echo off
chcp 65001 >nul
title NewJeans - Heartbeat
python -B -X utf8 "%~dp0tools\phone_preview.py"
if errorlevel 1 pause
