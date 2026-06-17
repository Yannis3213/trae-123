# 家政服务平台 - 月底集中处理家政订单系统

基于 Remix + Node + Hono + SQLite 的家政服务订单月底集中处理系统，支持多角色协作、订单复核、异常补正、月底批量处理等功能。

## 技术栈

- **前端**: Remix (React) + TypeScript
- **后端**: Hono + Node.js + TypeScript
- **数据库**: SQLite (better-sqlite3)
- **认证**: JWT

## 项目结构

```
trae-123-10/
├── backend/          # 后端服务 (Hono + Node)
│   ├── src/
│   │   ├── db/       # 数据库初始化
│   │   ├── middleware/  # 中间件（认证、权限）
│   │   ├── routes/   # API 路由
│   │   ├── utils/    # 工具函数
│   │   ├── seed.ts   # 种子数据
│   │   ├── types.ts  # 类型定义
│   │   └── index.ts  # 入口文件
│   ├── data/         # SQLite 数据库文件目录
│   ├── package.json
│   └── tsconfig.json
└── frontend/         # 前端应用 (Remix)
    ├── app/
    │   ├── routes/   # 页面路由
    │   ├── styles/   # 样式
    │   ├── api.ts    # API 客户端
    │   ├── types.ts  # 类型定义
    │   └── root.tsx  # 根组件
    ├── package.json
    ├── tsconfig.json
    └── vite.config.ts
```

## 角色与权限

| 角色 | 用户名 | 说明 | 主要操作 |
|------|--------|------|----------|
| 家政登记员 | `registrar` | 负责订单登记和补正 | 发起订单、补正资料 |
| 家政审核主管 | `auditor` | 负责订单审核办理 | 审核通过、审核退回 |
| 家政服务平台复核负责人 | `reviewer` | 负责订单复核归档 | 复核通过、退回补正、月底批量处理 |
| 派单客服 | `dispatch` | 负责派单队列 | 确认派单、上报异常 |
| 服务督导 | `supervisor` | 负责服务督导队列 | 查看处理中订单、上报异常 |
| 城市经理 | `citymanager` | 负责城市经理队列 | 查看城市所有订单、月底批量处理 |

## 功能特性

### 1. 订单队列（首页）
- 主区域显示订单列表，支持分页
- 筛选条件：状态（待派发/处理中/已关闭）、分类、异常、逾期、关键词搜索
- 右侧摘要卡片：客户预约、服务派单、完工回访，点击可跳转到对应筛选
- 各角色按权限看到不同队列的数据

### 2. 订单详情
- 基本信息展示
- 处理轨迹（时间线形式，操作记录可反推责任）
- 附件管理
- 按角色显示不同操作按钮，越权操作会被接口拦截

### 3. 月底集中处理
- 支持批量选择订单
- **逾期单据不能整批放行**，必须逐个处理
- 批量关闭归档、批量标记逾期
- 所有批量操作留痕，记录操作人和原因

### 4. 复核与补正
- 复核负责人可复核订单，通过或退回补正
- 登记员可对退回补正的订单进行修改并重新提交
- 补正动作和异常原因全部留痕入库

### 5. 异常场景数据集
系统预置 8 条订单，覆盖 5 种典型场景：

| 场景 | 订单号 | 状态 | 说明 |
|------|--------|------|------|
| 顺利完成 | HJ202406010001 | closed | 日常保洁，全流程顺畅已归档 |
| 缺料异常 | HJ202406020002 | processing | 深度清洁，清洁剂库存不足 |
| 超时逾期 | HJ202406030003 | processing（逾期） | 家电清洗，服务人员请假导致逾期3天 |
| 退回补正 | HJ202406040004 | returned_for_correction | 开荒保洁，客户信息不完整被复核退回 |
| 状态冲突 | HJ202406050005 | pending_dispatch | 月嫂服务，系统状态不一致需核对 |
| 正常待派发 | HJ202406060006 | pending_dispatch | 保姆面试，正常待审核 |
| 正常处理中 | HJ202406070007 | processing | 老人陪护，正常进行中 |
| 逾期钟点工 | HJ202406080008 | processing（逾期） | 钟点工服务，改期未完成已逾期 |

> **逾期复核规则**：逾期订单（HJ202406030003、HJ202406080008）不能通过归档，复核负责人只能退回补正，登记员补正后重新进入审核流程。

## 快速开始

### 环境要求
- Node.js >= 18
- npm 或 yarn

### 1. 安装依赖

**后端：**
```bash
cd backend
npm install
```

**前端：**
```bash
cd frontend
npm install
```

### 2. 初始化数据库并导入种子数据

```bash
cd backend
npm run seed
```

该命令会：
- 创建 `data/housekeeping.db` SQLite 数据库
- 创建所有数据表
- 插入 6 个演示账号
- 插入 8 个示例订单（含 5 种异常场景）
- 插入操作日志和附件示例数据

### 3. 启动服务

**启动后端服务（端口 8010）：**
```bash
cd backend
npm run dev
```

后端服务地址: http://localhost:8010
健康检查: http://localhost:8010/api/health

**启动前端服务（端口 3010）：**
```bash
cd frontend
npm run dev
```

前端访问地址: http://localhost:3010

### 4. 登录系统

使用以下任一演示账号登录，密码均为 `123456`：

| 用户名 | 角色 | 密码 |
|--------|------|------|
| `registrar` | 家政登记员 | 123456 |
| `auditor` | 家政审核主管 | 123456 |
| `reviewer` | 家政服务平台复核负责人 | 123456 |
| `dispatch` | 派单客服 | 123456 |
| `supervisor` | 服务督导 | 123456 |
| `citymanager` | 城市经理 | 123456 |

## 端口与 CORS 配置

- **前端端口**: `3010`
- **后端端口**: `8010`
- **CORS 白名单**: `http://localhost:3010`
- **前端 API 地址**: `http://localhost:8010/api`

> 如需修改端口，请同步修改：
> - 前端: `frontend/vite.config.ts` 中的 `server.port`
> - 后端: `backend/src/index.ts` 中的 `port` 变量
> - 后端 CORS: `backend/src/index.ts` 中的 `cors` origin 配置
> - 前端 API: `frontend/app/api.ts` 中的 `API_BASE`

## API 接口列表

### 认证接口

#### POST /api/auth/login - 登录
请求体：`{ username, password }`

响应契约（统一 `data` 字段，同时保留旧字段兼容）：
```json
{
  "success": true,
  "message": "登录成功",
  "token": "eyJhbGci...",
  "user": { "id": 1, "username": "registrar", "name": "张登记", "role": "registrar", "city": "北京" },
  "data": {
    "token": "eyJhbGci...",
    "user": { "id": 1, "username": "registrar", "name": "张登记", "role": "registrar", "city": "北京" }
  }
}
```

#### GET /api/auth/me - 获取当前用户信息
需携带 `Authorization: Bearer <token>` 头。

响应契约：
```json
{
  "success": true,
  "message": "获取成功",
  "user": { "id": 1, "username": "registrar", "name": "张登记", "role": "registrar", "city": "北京" },
  "data": { "id": 1, "username": "registrar", "name": "张登记", "role": "registrar", "city": "北京" }
}
```

### 订单接口
- `GET /api/orders` - 获取订单列表（支持筛选、分页）
- `GET /api/orders/summary` - 获取订单统计摘要
- `GET /api/orders/:id` - 获取订单详情（含日志、附件）
- `POST /api/orders` - 创建订单（登记员）
- `POST /api/orders/:id/audit` - 审核订单（审核主管）
- `POST /api/orders/:id/review` - 复核订单（复核负责人）
- `POST /api/orders/:id/correct` - 补正订单（登记员）
- `POST /api/orders/:id/dispatch` - 派单（派单客服）
- `POST /api/orders/:id/report-exception` - 上报异常（督导/派单）
- `POST /api/orders/month-end-batch` - 月底批量处理（复核负责人/城市经理）
- `GET /api/orders/:id/logs` - 获取订单操作日志
- `GET /api/orders/:id/attachments` - 获取订单附件

## 数据库表结构

### users - 用户表
- id, username, password_hash, name, role, city, created_at

### orders - 订单表
- id, order_no, title, category, status
- customer_name, customer_phone, customer_address
- service_type, appointment_time, amount
- is_overdue, exception_type, exception_reason
- review_opinion, correction_note
- registrar_id, audit_supervisor_id, review_leader_id
- dispatch_customer_service_id, service_supervisor_id, city_manager_id
- city, created_at, updated_at, closed_at

### operation_logs - 操作记录表
- id, order_id, user_id, user_name, user_role
- action, description, from_status, to_status, created_at

### attachments - 附件表
- id, order_id, file_name, file_type, file_size, uploaded_by, created_at

## 常见问题

### 如何重置数据库？
删除 `backend/data/housekeeping.db` 文件，然后重新运行 `npm run seed` 即可。

### 为什么月底批量关闭时提示有逾期订单？
系统规则：**逾期单据不能整批放行**。请先逐个处理逾期订单（进入详情页，复核负责人选择退回补正），登记员补正后重新进入审核流程，最终正常归档。

### 逾期订单为什么不能复核通过归档？
逾期订单表明服务已超期未完成，直接归档会掩盖问题。复核负责人只能退回补正，确保问题被正式处理并留痕。后端接口会拒绝 `pass=true` 的逾期复核请求，返回"逾期订单不能通过归档，只能退回补正"。

### 操作记录可以删除吗？
不可以。所有操作记录都会永久保存在 `operation_logs` 表中，用于责任追溯。
