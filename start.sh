#!/bin/bash

# 园区招商中心政策兑现单系统 - 一键启动脚本
# 前端端口: 3006, 后端端口: 8006

echo "========================================"
echo "园区招商中心政策兑现单系统 - 启动脚本"
echo "========================================"
echo ""

# 颜色定义
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

# 检查 Node.js
echo -e "${YELLOW}检查 Node.js 环境...${NC}"
if ! command -v node &> /dev/null; then
    echo -e "${RED}❌ Node.js 未安装，请先安装 Node.js >= 18.x${NC}"
    exit 1
fi
NODE_VERSION=$(node --version)
echo -e "${GREEN}✅ Node.js 版本: $NODE_VERSION${NC}"

# 检查 Deno
echo ""
echo -e "${YELLOW}检查 Deno 环境...${NC}"
if ! command -v deno &> /dev/null; then
    echo -e "${RED}❌ Deno 未安装，请先安装 Deno >= 1.38.x${NC}"
    echo "安装命令: curl -fsSL https://deno.land/x/install/install.sh | sh"
    exit 1
fi
DENO_VERSION=$(deno --version)
echo -e "${GREEN}✅ Deno 版本: $DENO_VERSION${NC}"

# 创建数据目录
echo ""
echo -e "${YELLOW}创建数据目录...${NC}"
mkdir -p backend/data
mkdir -p backend/uploads
echo -e "${GREEN}✅ 数据目录已创建${NC}"

# 安装后端依赖
echo ""
echo -e "${YELLOW}安装后端依赖...${NC}"
cd backend
if [ ! -d "node_modules" ]; then
    npm install
    if [ $? -ne 0 ]; then
        echo -e "${RED}❌ 后端依赖安装失败${NC}"
        exit 1
    fi
else
    echo -e "${GREEN}✅ 后端依赖已存在${NC}"
fi

# 初始化数据库
echo ""
echo -e "${YELLOW}初始化数据库...${NC}"
npm run init-db
if [ $? -ne 0 ]; then
    echo -e "${RED}❌ 数据库初始化失败${NC}"
    exit 1
fi
echo -e "${GREEN}✅ 数据库初始化完成${NC}"

# 导入演示数据
echo ""
echo -e "${YELLOW}导入演示数据（四类单据）...${NC}"
npm run seed
if [ $? -ne 0 ]; then
    echo -e "${RED}❌ 演示数据导入失败${NC}"
    exit 1
fi
echo -e "${GREEN}✅ 演示数据导入完成${NC}"

cd ..

# 启动后端服务（后台运行）
echo ""
echo -e "${YELLOW}启动后端服务（端口 8006）...${NC}"
cd backend
if [ -f "backend.pid" ]; then
    OLD_PID=$(cat backend.pid)
    if kill -0 $OLD_PID 2>/dev/null; then
        kill $OLD_PID
        sleep 1
    fi
fi

npm start > backend.log 2>&1 &
BACKEND_PID=$!
echo $BACKEND_PID > backend.pid

# 等待后端启动
sleep 3

# 检查后端是否启动成功
if ! curl -s http://localhost:8006/ > /dev/null; then
    echo -e "${RED}❌ 后端服务启动失败，请查看 backend/backend.log${NC}"
    echo "错误日志:"
    tail -20 backend.log
    exit 1
fi
echo -e "${GREEN}✅ 后端服务已启动: http://localhost:8006${NC}"

cd ..

# 启动前端服务
echo ""
echo -e "${YELLOW}启动前端服务（端口 3006）...${NC}"
cd frontend

# 清理旧的 fresh 缓存
rm -rf _fresh

echo ""
echo "========================================"
echo "系统启动完成！"
echo "========================================"
echo ""
echo -e "${GREEN}前端地址: http://localhost:3006${NC}"
echo -e "${GREEN}后端地址: http://localhost:8006${NC}"
echo ""
echo "演示账号:"
echo "  招商专员: zhuanyuan / 123456"
echo "  招商主管: zhuguan / 123456"
echo "  园区负责人: fuzeren / 123456"
echo ""
echo "停止服务命令:"
echo "  前端: Ctrl+C"
echo "  后端: kill \$(cat backend/backend.pid)"
echo ""
echo "后端日志: tail -f backend/backend.log"
echo "========================================"
echo ""

# 启动前端
deno task start
