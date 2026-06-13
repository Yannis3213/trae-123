#!/bin/bash
# 后端启动脚本 - 监听端口 8106
BACKEND_PORT=8106

SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" &> /dev/null && pwd )"
cd "$SCRIPT_DIR"

if [ ! -d ".venv" ]; then
  echo "[backend] 创建 Python 虚拟环境..."
  python3 -m venv .venv
fi

source .venv/bin/activate

echo "[backend] 安装依赖..."
pip install --quiet --upgrade pip
pip install --quiet -r requirements.txt

echo "[backend] 启动服务，端口 ${BACKEND_PORT} ..."
exec uvicorn app.main:app --host 0.0.0.0 --port ${BACKEND_PORT} --reload
