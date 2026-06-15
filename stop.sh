#!/bin/bash

# 停止脚本
echo "停止园区招商中心政策兑现单系统..."

# 停止后端
if [ -f "backend/backend.pid" ]; then
    BACKEND_PID=$(cat backend/backend.pid)
    if kill -0 $BACKEND_PID 2>/dev/null; then
        kill $BACKEND_PID
        echo "✅ 后端服务已停止 (PID: $BACKEND_PID)"
    else
        echo "ℹ️  后端服务未运行"
    fi
    rm -f backend/backend.pid
else
    echo "ℹ️  后端PID文件不存在"
fi

# 清理前端缓存
rm -rf frontend/_fresh

echo ""
echo "系统已停止"
echo "如需清理数据，请删除: backend/data/policy_claims.db"
