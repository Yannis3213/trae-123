#!/bin/bash

echo "🚀 启动航空地服行李事件单系统 - 后端服务"
echo "=============================================="
echo "端口: 8005"
echo "API文档: http://localhost:8005/docs"
echo ""

cd backend

if [ ! -d "venv" ]; then
    echo "📦 首次运行，创建虚拟环境并安装依赖..."
    python3 -m venv venv
    source venv/bin/activate
    pip install -r requirements.txt
else
    source venv/bin/activate
fi

if [ ! -f "app/baggage_events.db" ]; then
    echo "🗄️  首次运行，初始化数据库..."
    python init_db.py
fi

echo "▶️  启动后端服务..."
uvicorn app.main:app --host 0.0.0.0 --port 8005
