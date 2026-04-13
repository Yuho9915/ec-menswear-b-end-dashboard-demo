@echo off
title 电商男装可视化看板 - 后台服务
echo ====================================
echo  电商男装可视化看板 DEMO
echo  正在启动后台服务...
echo ====================================
cd /d "%~dp0backend"
python app.py
pause
