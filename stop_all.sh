#!/bin/bash
cd "$(dirname "$0")"

echo "=== 停止所有服务 ==="

# Kill processes by PID files
if [ -f "backend/backend.pid" ]; then
    PID=$(cat backend/backend.pid)
    if kill -0 $PID 2>/dev/null; then
        kill $PID 2>/dev/null
        echo "已停止后端进程: $PID"
    else
        echo "后端进程 $PID 已不存在"
    fi
    rm -f backend/backend.pid
fi

if [ -f "frontend.pid" ]; then
    PID=$(cat frontend.pid)
    if kill -0 $PID 2>/dev/null; then
        kill $PID 2>/dev/null
        echo "已停止前端进程: $PID"
    else
        echo "前端进程 $PID 已不存在"
    fi
    rm -f frontend.pid
fi

# Kill any remaining processes on the ports
lsof -ti:3105 | xargs kill -9 2>/dev/null || true
lsof -ti:8105 | xargs kill -9 2>/dev/null || true

echo "=== 所有服务已停止 ==="
