#!/bin/bash
# 前端启动脚本 - 端口 3106
FRONTEND_PORT=3106

SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" &> /dev/null && pwd )"
cd "$SCRIPT_DIR"

echo "[frontend] 安装依赖..."
if [ ! -d "node_modules" ]; then
  npm install --silent
fi

echo "[frontend] 启动 Next.js App Router 服务，端口 ${FRONTEND_PORT} ..."
exec npm run dev
