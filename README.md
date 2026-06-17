# 证券营业部-批量导入后校验开户复核单系统

## 项目概述

本系统是证券营业部实际岗位协作的开户复核单管理系统，实现理财顾问建单、合规专员推进、营业部经理复核的三岗协作流程。支持批量导入CSV开户复核单，提供完整的资料校验、影像补正、复核归档功能。

## 技术栈

- **前端**：Qwik City v1.x + TypeScript + Tailwind CSS v3
- **后端**：Go 1.21 + Gin v1.9 + GORM v1.26
- **数据库**：SQLite 3（本地文件存储）
- **端口配置**：前端 3009，后端 8009

## 目录结构

```
.
├── backend/                 # Go 后端项目
│   ├── main.go             # 服务入口
│   ├── go.mod              # Go 模块依赖
│   ├── .env                # 环境配置
│   ├── data/               # SQLite 数据库文件目录
│   │   └── app.db          # SQLite 数据库文件（自动创建）
│   ├── internal/
│   │   ├── controller/     # API 控制器
│   │   ├── service/        # 业务逻辑层
│   │   ├── repository/     # 数据访问层
│   │   ├── model/          # 数据模型
│   │   ├── dto/            # 数据传输对象
│   │   └── middleware/     # 中间件
│   └── pkg/
│       └── database/       # 数据库初始化
├── frontend/               # Qwik City 前端项目
│   ├── src/
│   │   ├── routes/         # 页面路由
│   │   ├── components/     # 通用组件
│   │   ├── types/          # TypeScript 类型定义
│   │   └── utils/          # 工具函数
│   ├── package.json
│   ├── vite.config.ts
│   ├── tailwind.config.js
│   └── tsconfig.json
└── README.md
```

## SQLite 初始化说明

### 数据库文件位置

SQLite 数据库文件位于 `backend/data/app.db`，系统启动时会自动创建。

### 自动建表与初始化

后端服务启动时会自动执行以下操作：

1. **自动建表**：通过 GORM AutoMigrate 自动创建所有数据表，包括：
   - `users` - 用户表
   - `account_reviews` - 开户复核单主表
   - `account_materials` - 开户资料表
   - `image_materials` - 影像资料表
   - `review_archives` - 复核归档表
   - `audit_logs` - 审计日志表
   - `batch_imports` - 批量导入记录表

2. **初始化演示数据**：首次启动时自动创建：
   - 3 个演示账号（理财顾问、合规专员、营业部经理）
   - 4 条示例开户复核单（覆盖正常、缺料、已办结、超时等场景）
   - 对应资料、影像、归档数据
   - 审计日志示例

### 重置数据库

如需重置数据库，删除 `backend/data/app.db` 文件后重启后端服务即可。

## 演示账号

系统预置 3 个角色的演示账号，密码均为 `123456`：

| 角色 | 用户名 | 密码 | 说明 |
|------|--------|------|------|
| 理财顾问 | `advisor` | `123456` | 创建开户复核单、批量导入 |
| 合规专员 | `specialist` | `123456` | 开始处理、资料补正、退回补正 |
| 营业部经理 | `manager` | `123456` | 复核通过、审计查询 |

## 异常入口

系统提供以下异常场景查询入口：

### 1. 缺料单据
- **入口**：列表页 → 异常标签筛选 → 选择「缺料」
- **说明**：显示所有缺少开户资料或影像资料的单据

### 2. 超时单据
- **入口**：列表页 → 异常标签筛选 → 选择「超时」
- **说明**：显示所有已超过截止时间的单据

### 3. 退回补正单据
- **入口**：列表页 → 状态筛选 → 选择「退回补正」
- **说明**：显示所有被合规专员或经理退回的单据

### 4. 批量审计查询
- **入口**：顶部导航 → 审计查询（仅经理可见）
- **说明**：查看所有操作审计日志和统计数据

### 5. 批量导入结果查询
- **入口**：批量导入页 → 导入完成后查看结果
- **说明**：显示成功/失败统计、失败原因明细

## 本地启动命令

### 1. 启动后端服务

```bash
# 进入后端目录
cd backend

# 安装依赖（首次）
go mod download

# 启动服务（端口 8009）
go run main.go
```

服务启动后访问：`http://localhost:8009`

### 2. 启动前端服务

```bash
# 进入前端目录
cd frontend

# 安装依赖（首次）
npm install

# 启动开发服务（端口 3009）
npm run dev
```

服务启动后访问：`http://localhost:3009`

### 3. 一键启动（可选）

创建启动脚本 `start.sh`：

```bash
#!/bin/bash

# 启动后端
cd backend && go run main.go &
BACKEND_PID=$!

# 启动前端
cd ../frontend && npm run dev &
FRONTEND_PID=$!

# 等待终止信号
trap "kill $BACKEND_PID $FRONTEND_PID" SIGINT SIGTERM

wait
```

使用方法：
```bash
chmod +x start.sh
./start.sh
```

## CORS 白名单配置

后端 CORS 配置位于 `backend/.env`：

```env
CORS_ORIGIN=http://localhost:3009
```

**说明**：
- 仅允许 `http://localhost:3009` 跨域访问
- 支持的请求方法：GET, POST, PUT, DELETE, OPTIONS
- 支持的请求头：Content-Type, Authorization
- 允许携带凭证（Credentials）

如需修改，编辑 `backend/.env` 并重启后端服务。

## 接口地址列表

所有接口前缀：`http://localhost:8009/api`

### 认证接口

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| POST | `/auth/login` | 登录获取Token | 公开 |

### 开户复核单接口

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| GET | `/reviews` | 获取复核单列表 | 所有登录用户 |
| GET | `/reviews/:id` | 获取复核单详情 | 所有登录用户 |
| POST | `/reviews` | 创建复核单 | 理财顾问/经理 |
| PUT | `/reviews/:id/status` | 更新状态流转 | 对应角色 |
| POST | `/reviews/:id/materials` | 保存开户资料 | 合规专员/经理 |
| POST | `/reviews/:id/images` | 保存影像资料 | 合规专员/经理 |
| POST | `/reviews/:id/archive` | 保存复核归档 | 营业部经理 |
| GET | `/reviews/:id/audit` | 获取单条审计日志 | 所有登录用户 |

### 批量导入接口

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| POST | `/batch/import` | 批量导入CSV | 理财顾问/经理 |
| GET | `/batch/:id/result` | 查询导入结果 | 理财顾问/经理 |

### 审计查询接口

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| GET | `/audit/stats` | 获取统计数据 | 营业部经理 |
| GET | `/audit/logs` | 获取审计日志列表 | 营业部经理 |

## 错误码说明

前后端统一错误码：

| 错误码 | 说明 |
|--------|------|
| 0 | 操作成功 |
| 40001 | 缺少开户资料 |
| 40002 | 缺少影像资料 |
| 40003 | 复核归档信息不完整 |
| 40004 | 该单据已超时 |
| 40005 | 已退回补正，请填写退回原因 |
| 40009 | 单据状态已变更，请刷新后重试（状态冲突） |
| 40100 | 未授权，请先登录 |
| 40300 | 无权限执行此操作 |
| 40400 | 资源不存在 |
| 50000 | 服务器内部错误 |

## 状态流转说明

```
待派发(pending) → 处理中(processing) → 已关闭(closed)
                       ↓
                   退回补正(rejected) → 处理中(processing)
```

### 状态按钮配置

- **待派发**：「开始处理」按钮（合规专员可见）
- **处理中**：「退回补正」（专员/经理）、「复核通过」（经理）
- **已关闭**：无操作按钮
- **退回补正**：「开始处理」按钮（合规专员可见）

## 本地 SQLite 保存内容

SQLite 至少保存以下信息：

### account_reviews 表
- `status` - 单据状态
- `current_handler` - 当前处理人
- `version` - 版本号（乐观锁）
- `exception_tags` - 异常标签（JSON数组）
- `audit_remark` - 审计备注
- `reject_reason` - 退回原因

### audit_logs 表
- 所有操作的审计记录，包含：
  - 操作人
  - 操作类型
  - 旧状态 → 新状态
  - 操作备注
  - 操作时间

## 业务流程

1. **理财顾问**：登录系统 → 新建/批量导入开户复核单 → 状态为「待派发」
2. **合规专员**：登录系统 → 查看待派发单据 → 开始处理 → 补全资料 → 或退回补正
3. **营业部经理**：登录系统 → 查看处理中单据 → 复核资料完整性 → 复核通过 → 顺利办结

## 开发说明

### 前端代理配置

`frontend/vite.config.ts` 已配置 API 代理：
```ts
proxy: {
  '/api': {
    target: 'http://localhost:8009',
    changeOrigin: true,
  },
}
```

### 后端环境变量

`backend/.env` 配置：
```env
PORT=8009
DB_PATH=./data/app.db
CORS_ORIGIN=http://localhost:3009
```

## 常见问题

### 1. 端口被占用
```bash
# 查看端口占用
lsof -i :8009  # 后端
lsof -i :3009  # 前端

# 杀死进程
kill -9 <PID>
```

### 2. 数据库权限问题
```bash
# 确保 data 目录有写入权限
chmod 755 backend/data
```

### 3. 前端依赖安装失败
```bash
# 清理缓存后重试
cd frontend
rm -rf node_modules package-lock.json
npm install
```
