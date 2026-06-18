#!/bin/bash
set -e

cd "$(dirname "$0")"

echo ">>> [1/4] 创建虚拟环境..."
if [ ! -d "venv" ]; then
    python3 -m venv venv
fi

echo ">>> [2/4] 安装依赖..."
source venv/bin/activate
pip install --upgrade pip
pip install -r requirements.txt

echo ""
echo ">>> [3/4] 初始化 SQLite 并导入 seed 数据..."
python seed.py

echo ""
echo ">>> [4/4] 启动后端服务 (端口: 8002)..."
exec uvicorn app.main:app --reload --host 0.0.0.0 --port 8002
