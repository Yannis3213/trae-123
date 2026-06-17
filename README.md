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
   - `fail_details` - 导入失败明细表
   - `attachments` - 附件表

2. **初始化演示数据**：首次启动时自动创建：
   - 3 个演示账号（理财顾问、合规专员、营业部经理）
   - 5 条示例开户复核单（覆盖待派发、退回补正、已办结、超时、影像待补正等场景）
   - 2 个批量导入记录（全部成功、部分成功）
   - 14 个附件（覆盖 9 种附件分类）
   - 17 条审计日志（完整业务链路）
   - 对应开户资料、影像资料、复核归档数据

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

前后端统一错误码，包含详细错误语义：

| 错误码 | 说明 |
|--------|------|
| 0 | 操作成功 |
| 40001 | 缺少开户资料（具体列出缺失项） |
| 40002 | 缺少影像资料（具体列出缺失项） |
| 40003 | 复核归档信息不完整 |
| 40004 | 该单据已超时 |
| 40005 | 已退回补正，请填写退回原因 |
| 40006 | 状态流转不合法（状态机校验失败） |
| 40007 | 角色权限不足，无法执行此操作 |
| 40008 | 处理结果不能为空 |
| 40009 | 单据状态已变更，请刷新后重试（状态冲突/乐观锁） |
| 40010 | 批次不存在 |
| 40011 | CSV文件格式错误 |
| 40012 | 数据校验失败 |
| 40100 | 未授权，请先登录 |
| 40101 | Token已过期或无效 |
| 40300 | 无权限执行此操作 |
| 40400 | 资源不存在 |
| 40900 | 数据版本冲突，请刷新后重试 |
| 50000 | 服务器内部错误 |
| 50001 | 数据库操作失败 |
| 50002 | 文件上传失败 |
| 50003 | 第三方服务调用失败 |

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

SQLite 持久化保存所有业务数据，页面刷新后完整可追溯：

### account_reviews 表
- `status` - 单据状态（pending/processing/rejected/closed）
- `current_handler` - 当前处理人
- `version` - 版本号（乐观锁，防止并发冲突）
- `exception_tags` - 异常标签（JSON数组：缺料、超时、退回）
- `audit_remark` - 审计备注
- `reject_reason` - 退回原因
- `batch_id` - 关联批次ID
- `batch_no` - 关联批次号
- `processing_result` - 处理结果
- `processing_time` - 处理时间
- `processor` - 处理人
- `responsible_person` - 责任人
- `priority` - 优先级（high/medium/low）
- `deadline` - 截止时间

### account_materials 表
- `id_card_front` - 身份证正面
- `id_card_back` - 身份证反面
- `bank_card` - 银行卡
- `risk_assessment` - 风险测评报告
- `account_application` - 开户申请书
- `missing_items` - 缺失项列表（JSON数组）

### image_materials 表
- `signature_photo` - 客户签名照
- `scene_photo` - 场景照
- `id_card_hold_photo` - 手持身份证照
- `bank_card_hold_photo` - 手持银行卡照
- `missing_items` - 缺失项列表（JSON数组）

### review_archives 表
- `review_opinion` - 复核意见
- `archive_status` - 归档状态
- `archive_number` - 归档编号（如：ARC202506180001）
- `archive_location` - 归档位置（如：A区-3号柜-第5层）
- `reviewer` - 复核人
- `review_time` - 复核时间

### attachments 表（新增）
- `name` - 附件名称
- `type` - 文件类型（MIME类型）
- `size` - 文件大小（字节）
- `uploaded_by` - 上传人
- `uploaded_at` - 上传时间
- `url` - 文件访问路径
- `category` - 附件分类（9种：身份证正反面、银行卡、风险测评、开户申请书、签名照、场景照、手持身份证、手持银行卡、其他）

### audit_logs 表
所有操作的审计记录，包含：
- `operator` - 操作人
- `operator_role` - 操作人角色
- `operation` - 操作类型
- `old_status` - 旧状态
- `new_status` - 新状态
- `remark` - 操作备注
- `created_at` - 操作时间
- `ip_address` - 操作人IP地址

### batch_imports 表
- `batch_no` - 批次号
- `total_count` - 总记录数
- `success_count` - 成功数
- `fail_count` - 失败数
- `imported_by` - 导入人
- `imported_at` - 导入时间

### fail_details 表
- `batch_id` - 批次ID
- `row_number` - 行号
- `customer_name` - 客户名称
- `error_code` - 错误码
- `error_message` - 错误原因

---

## 演示单据业务链路

系统预置 5 条完整业务链路的演示单据：

| 单据编号 | 客户 | 状态 | 异常标签 | 说明 |
|----------|------|------|----------|------|
| REV202506001 | 张三 | 待派发 | - | VIP高优先级，资料齐全 |
| REV202506002 | 李四 | 退回补正 | 缺料、退回 | 已退回，缺少身份证反面和风险测评 |
| REV202506003 | 王五 | 已关闭 | - | 已顺利办结，归档编号ARC202506180001 |
| REV202506004 | 赵六 | 处理中 | 超时、缺料 | 超时预警，缺少部分影像资料 |
| REV202506005 | 钱七 | 处理中 | - | 影像资料待补正 |

---

## 数据可追溯说明

所有业务操作均记录完整审计日志，页面刷新后数据不丢失：

1. **状态变更可追溯**：每条审计日志记录状态变化轨迹
2. **操作人可追溯**：记录操作人、角色、IP地址
3. **资料变更可追溯**：开户资料、影像资料、归档信息的每次更新都有记录
4. **批次关联可追溯**：复核单与导入批次通过批次号关联
5. **附件可追溯**：所有附件持久化存储，记录上传人和上传时间
6. **处理结果可追溯**：处理结果、处理人、处理时间完整保存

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
