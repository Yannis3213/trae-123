#!/bin/bash
set -e

echo "========================================"
echo "宠物医院住院护理单系统 - 一键安装脚本"
echo "========================================"
echo ""

PROJECT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
cd "$PROJECT_DIR"

echo "[1/5] 安装后端依赖..."
cd backend
npm install --registry=https://registry.npmmirror.com --no-audit --no-fund --loglevel=error
if [ $? -eq 0 ]; then
  echo "✅ 后端依赖安装完成"
else
  echo "❌ 后端依赖安装失败"
  exit 1
fi

echo ""
echo "[2/5] 初始化 SQLite 数据库..."
npm run init-db
if [ $? -eq 0 ]; then
  echo "✅ 数据库初始化完成"
else
  echo "❌ 数据库初始化失败"
  exit 1
fi

echo ""
echo "[3/5] 安装前端依赖..."
cd ../frontend
npm install --registry=https://registry.npmmirror.com --no-audit --no-fund --loglevel=error
if [ $? -eq 0 ]; then
  echo "✅ 前端依赖安装完成"
else
  echo "❌ 前端依赖安装失败"
  exit 1
fi

echo ""
echo "========================================"
echo "🎉 全部安装完成！"
echo "========================================"
echo ""
echo "启动方式："
echo ""
echo "终端1 - 后端服务 (端口 8009):"
echo "  cd $PROJECT_DIR/backend && npm start"
echo ""
echo "终端2 - 前端服务 (端口 3009):"
echo "  cd $PROJECT_DIR/frontend && npm run dev"
echo ""
echo "访问: http://localhost:3009"
echo "演示账号密码: 123456"
echo "========================================"
