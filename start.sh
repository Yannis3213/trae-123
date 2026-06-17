#!/bin/bash

echo "========================================="
echo "证券营业部开户复核单系统 - 启动脚本"
echo "========================================="
echo ""

# 检查 Go 环境
if ! command -v go &> /dev/null; then
    echo "❌ 错误：未检测到 Go 环境，请先安装 Go 1.21+"
    exit 1
fi
echo "✅ Go 环境检测通过"

# 检查 Node 环境
if ! command -v node &> /dev/null; then
    echo "❌ 错误：未检测到 Node.js 环境，请先安装 Node.js 18+"
    exit 1
fi
echo "✅ Node.js 环境检测通过"

# 创建数据目录
mkdir -p backend/data
echo "✅ 数据目录已准备"

echo ""
echo "========================================="
echo "正在启动后端服务 (端口: 8009)..."
echo "========================================="

cd backend
go mod download
go run main.go &
BACKEND_PID=$!
echo "✅ 后端服务已启动，PID: $BACKEND_PID"

# 等待后端启动
sleep 3

echo ""
echo "========================================="
echo "正在启动前端服务 (端口: 3009)..."
echo "========================================="

cd ../frontend
npm install
npm run dev &
FRONTEND_PID=$!
echo "✅ 前端服务已启动，PID: $FRONTEND_PID"

echo ""
echo "========================================="
echo "系统启动完成！"
echo "========================================="
echo ""
echo "前端地址: http://localhost:3009"
echo "后端地址: http://localhost:8009"
echo ""
echo "演示账号："
echo "  理财顾问: advisor / 123456"
echo "  合规专员: specialist / 123456"
echo "  营业部经理: manager / 123456"
echo ""
echo "按 Ctrl+C 停止所有服务"
echo "========================================="

# 等待终止信号
trap "echo ''; echo '正在停止服务...'; kill $BACKEND_PID $FRONTEND_PID; echo '✅ 所有服务已停止'; exit" SIGINT SIGTERM

wait
