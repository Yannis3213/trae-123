#!/bin/bash

echo "🚀 启动航空地服行李事件单系统 - 前端服务"
echo "=============================================="
echo "端口: 3005"
echo "访问地址: http://localhost:3005"
echo ""

cd frontend

if [ ! -d "node_modules" ]; then
    echo "📦 首次运行，安装前端依赖..."
    npm install
fi

echo "▶️  启动前端开发服务器..."
npm run dev
