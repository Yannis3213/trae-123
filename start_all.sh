#!/bin/bash
cd "$(dirname "$0")"

echo "========================================"
echo "  企业人事共享中心 - 异动申请系统"
echo "  端口: 前端 3105, 后端 8105"
echo "========================================"
echo ""

# Kill any existing processes on these ports
echo "=== 清理旧进程 ==="
lsof -ti:3105 | xargs kill -9 2>/dev/null || true
lsof -ti:8105 | xargs kill -9 2>/dev/null || true
sleep 1

# Start Backend
echo "=== 启动后端服务 (端口 8105) ==="
cd backend

# Remove old database to start fresh
rm -f data/app.db
mkdir -p data

echo "构建后端..."
go build -o server main.go
if [ $? -ne 0 ]; then
    echo "❌ 后端构建失败"
    exit 1
fi
echo "✅ 后端构建成功"

echo "启动后端服务..."
./server > backend.log 2>&1 &
BACKEND_PID=$!
echo $BACKEND_PID > backend.pid

# Wait for backend to start
echo "等待后端启动..."
for i in {1..10}; do
    sleep 1
    if curl -s http://localhost:8105/api/health > /dev/null 2>&1; then
        echo "✅ 后端服务已启动 (PID: $BACKEND_PID)"
        break
    fi
    echo -n "."
done
echo ""

# Test backend health
echo "后端健康检查:"
curl -s http://localhost:8105/api/health
echo ""

# Start Frontend
echo ""
echo "=== 启动前端服务 (端口 3105) ==="
cd ../frontend

echo "安装前端依赖..."
if [ ! -d "node_modules" ]; then
    npm install --no-audit --no-fund
fi

echo "启动前端开发服务器..."
npm run dev > ../frontend.log 2>&1 &
FRONTEND_PID=$!
echo $FRONTEND_PID > ../frontend.pid

# Wait for frontend to start
echo "等待前端启动..."
for i in {1..15}; do
    sleep 1
    if curl -s http://localhost:3105 > /dev/null 2>&1; then
        echo "✅ 前端服务已启动 (PID: $FRONTEND_PID)"
        break
    fi
    echo -n "."
done
echo ""

echo ""
echo "========================================"
echo "  服务启动完成!"
echo "  前端地址: http://localhost:3105"
echo "  后端地址: http://localhost:8105"
echo "========================================"
echo ""
echo "后端进程: $BACKEND_PID"
echo "前端进程: $FRONTEND_PID"
echo ""
echo "停止服务: ./stop_all.sh"
echo "查看后端日志: tail -f backend/backend.log"
echo "查看前端日志: tail -f frontend.log"
echo ""

# Show initial test data
echo "=== 初始化测试数据 ==="
echo "系统已预置 8 条测试数据，覆盖 4 种场景："
echo "  1. 正常流转: TRF-001(待审核)、TRF-005(审核通过)、TRF-007(已同步)"
echo "  2. 缺材料: TRF-003(待审核，异常标签)"
echo "  3. 超时或逾期: TRF-002、TRF-006(截止日期已过)"
echo "  4. 退回补正: TRF-004(已退回，含退回原因)"
echo ""
echo "测试角色切换：人事专员(personnel)、薪酬主管(compensation)、HRBP负责人(hrbp)"
echo ""
