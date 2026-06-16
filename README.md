# B2B批发平台-月底集中处理询价单系统

基于 Preact + Vite 前端和 Rust Axum + SQLite 后端的询价单月底集中处理系统，围绕询价单责任链展开权限设计。

## 功能概览

### 责任链设计
系统采用三级责任链机制，各角色各司其职：

| 角色 | 用户名 | 业务线 | 动作 |
|------|--------|--------|------|
| 询价登记员 | `registrar` | 询价单登记 | 补正 |
| 询价审核主管 | `supervisor` | 过程核验 | 办理 |
| B2B批发平台复核负责人 | `reviewer` | 复核归档 | 复核 / 归档 |

### 核心特性
- **三条业务线**：询价单登记、过程核验、复核归档
- **状态流转**：待审核 → 补正中 → 办理中 → 复核中 → 已归档 / 已退回
- **异常类型**：缺材料、逾期、退回、并发冲突
- **列表分组**：全部 / 临期 / 逾期 / 异常
- **批量操作**：批量办理、批量复核
- **审计轨迹**：全流程操作记录可追溯
- **版本控制**：乐观锁防止并发冲突

## 技术栈

- **前端**：Preact 10 + Vite 5 + preact-router
- **后端**：Rust + Axum 0.7 + rusqlite (SQLite)
- **数据库**：SQLite (本地文件)
- **认证**：JWT Token
- **端口**：前端 3009，后端 8009

## 快速开始

### 环境要求
- Node.js >= 18
- Rust >= 1.70
- SQLite (后端已内置 rusqlite bundled 版本，无需单独安装)

### 1. 启动后端

```bash
cd backend
cargo run
```

后端服务将运行在 `http://127.0.0.1:8009`

#### SQLite 初始化
- 数据库文件：`backend/b2b_inquiry.db`
- 首次启动时自动执行 `schema.sql` 创建表结构
- 自动插入演示账号和 15 条示例询价单数据
- 启用 WAL 模式和外键约束

### 2. 启动前端

```bash
cd frontend
npm install
npm run dev
```

前端服务将运行在 `http://localhost:3009`

Vite 配置了 `/api` 代理到 `http://127.0.0.1:8009`，解决跨域问题。

### 3. 演示账号

所有演示账号密码均为：`123456`

| 用户名 | 角色 | 姓名 | 主要权限 |
|--------|------|------|----------|
| `registrar` | 询价登记员 | 张登记 | 询价单登记、补正、查看异常 |
| `supervisor` | 询价审核主管 | 李审核 | 办理询价单、退回补正、批量办理 |
| `reviewer` | B2B批发平台复核负责人 | 王复核 | 复核通过/退回、归档、批量复核 |

## 异常入口

系统预置了多种异常场景，可通过以下方式触发和查看：

### 1. 缺材料异常
- **触发方式**：系统初始化时自动生成（每 3 条中有 1 条）
- **查看位置**：列表页「异常」标签 / 详情页「异常记录」标签
- **处理方式**：询价登记员补正材料后提交办理

### 2. 逾期异常
- **触发方式**：截止时间早于当前时间的询价单自动标记为逾期
- **查看位置**：列表页「逾期」分组（红色背景）/ 工作台逾期统计卡片
- **状态保留**：刷新页面后临期/逾期分组不会丢失，实时计算

### 3. 退回异常
- **触发方式**：询价审核主管或复核负责人执行「退回补正」操作
- **查看位置**：详情页「退回原因」卡片 / 异常记录列表
- **处理方式**：退回后回到询价登记员待办，可继续补正

### 4. 并发冲突异常
- **触发方式**：两人同时编辑同一条询价单，版本号不匹配时触发
- **查看位置**：操作失败时提示 / 详情页异常记录
- **技术实现**：基于 `version` 字段的乐观锁机制

## 询价单状态流转

```
待审核(pending_review) → 办理中(handling) → 复核中(review) → 已归档(archived)
        ↓                     ↑                    ↑
    补正中(correction) ←──────┘ ←───────────────┘
                          退回补正              复核退回
                                                    ↓
                                              已退回(returned)
```

## API 接口

### 认证
- `POST /api/auth/login` - 登录获取 Token
- `GET /api/auth/me` - 获取当前用户信息

### 询价单
- `GET /api/inquiry-orders` - 询价单列表（分页、筛选）
- `GET /api/inquiry-orders/:id` - 询价单详情
- `POST /api/inquiry-orders` - 创建询价单
- `PUT /api/inquiry-orders/:id/correction` - 补正询价单
- `PUT /api/inquiry-orders/:id/handle` - 办理询价单
- `PUT /api/inquiry-orders/:id/review` - 复核询价单
- `PUT /api/inquiry-orders/:id/return` - 退回补正
- `POST /api/inquiry-orders/batch-handle` - 批量操作

### 状态历史与异常
- `GET /api/inquiry-orders/:id/history` - 状态历史轨迹
- `GET /api/inquiry-orders/:id/exceptions` - 异常记录

### 审计与统计
- `GET /api/audit-trails` - 审计轨迹列表
- `GET /api/dashboard/stats` - 工作台统计数据

## 数据库表结构

- `users` - 用户表（含角色信息）
- `inquiry_orders` - 询价单主表（含状态、当前角色、版本号、截止时间）
- `inquiry_status_history` - 询价单状态历史表（全量状态变更记录）
- `inquiry_exceptions` - 询价单异常表（缺材料、逾期、退回、并发冲突）
- `audit_trails` - 审计轨迹表（所有操作记录）

详细表结构见 `backend/schema.sql`

## CORS 配置

后端配置了宽松的 CORS 策略，允许所有来源、所有方法和所有请求头，方便本地开发。

前端通过 Vite 代理访问后端 API：
- 前端请求：`http://localhost:3009/api/xxx`
- 代理转发：`http://127.0.0.1:8009/api/xxx`

## 目录结构

```
.
├── backend/                 # Rust 后端
│   ├── src/
│   │   ├── main.rs         # 入口文件
│   │   ├── db.rs           # 数据库操作
│   │   ├── models.rs       # 数据模型
│   │   ├── handlers.rs     # API 处理器
│   │   └── auth.rs         # JWT 认证
│   ├── schema.sql          # 数据库初始化脚本
│   └── Cargo.toml          # Rust 依赖配置
├── frontend/                # Preact 前端
│   ├── src/
│   │   ├── components/     # 公共组件
│   │   ├── pages/          # 页面组件
│   │   ├── context/        # 状态管理
│   │   ├── services/       # API 服务
│   │   └── styles/         # 全局样式
│   ├── index.html
│   ├── vite.config.js      # Vite 配置（端口 3009 + 代理）
│   └── package.json
└── README.md
```

## 注意事项

1. **数据库文件**：SQLite 数据库文件 `b2b_inquiry.db` 位于 `backend` 目录下，已加入 `.gitignore`
2. **重置数据**：删除 `backend/b2b_inquiry.db` 后重启后端即可重新初始化演示数据
3. **Token 有效期**：JWT Token 有效期为 24 小时，过期后需重新登录
4. **并发冲突**：操作询价单时会校验版本号，防止多人同时修改导致数据不一致
