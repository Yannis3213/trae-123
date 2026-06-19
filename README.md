# 社区健身房-批量导入后校验续费任务系统

## 概述

面向社区健身房的续费任务管理系统，按岗位分工：会籍顾问负责创建和补正、私教主管负责处理、门店经理负责复核。围绕续费提醒、优惠审批、支付回写三大工作场景，支持批量导入后校验、线下台账管理、审计轨迹追踪。

## SQLite 初始化

首次启动前需初始化数据库（含表结构和演示数据）：

```bash
npm run db:init
```

数据库文件位于 `data/renewal.db`，包含以下表：
- `users` — 用户与角色
- `renewal_tasks` — 续费任务（状态：待派发 / 处理中 / 已关闭）
- `batch_imports` — 批量导入批次
- `audit_trail` — 审计轨迹（续费任务）
- `offline_ledger` — 线下台账

## 演示账号

| 角色     | 用户名          | 密码   | 权限                     |
|----------|----------------|--------|--------------------------|
| 会籍顾问 | consultant1    | 123456 | 创建续费任务、补正       |
| 私教主管 | pt_supervisor1 | 123456 | 接单处理、完成处理、退回 |
| 门店经理 | store_manager1 | 123456 | 复核通过、退回           |

### 异常入口

- 登录页直接展示演示账号表
- 批量导入页提供「加载示例」按钮可快速填充 CSV 示例数据
- 线下台账 Tab 可查看批次差异、重复拦截详情
- 续费任务详情页「审计轨迹（续费任务）」Tab 查看完整状态变更

## 本地启动

```bash
# 1. 安装依赖
npm install

# 2. 初始化数据库
npm run db:init

# 3. 启动开发环境（API + 前端）
npm run dev
```

或分别启动：

```bash
# 启动 API 服务（端口 8003）
npm run dev:api

# 启动前端服务（端口 3003）
npm run dev:web
```

## CORS 白名单

API 服务 CORS 允许来源：
- `http://localhost:3003`
- `http://127.0.0.1:3003`

配置位于 `server/index.js`。

## 接口地址

| 服务         | 地址                      |
|-------------|---------------------------|
| 前端         | http://localhost:3003     |
| API          | http://localhost:8003     |

### API 路由

| 方法   | 路径                                  | 说明                |
|--------|---------------------------------------|---------------------|
| POST   | /api/auth/login                       | 登录                |
| GET    | /api/auth/me                          | 当前用户            |
| GET    | /api/renewal-tasks                    | 续费任务列表        |
| GET    | /api/renewal-tasks/:id                | 续费任务详情        |
| POST   | /api/renewal-tasks                    | 创建续费任务        |
| PUT    | /api/renewal-tasks/:id                | 更新续费任务        |
| PUT    | /api/renewal-tasks/:id/status         | 变更续费任务状态    |
| POST   | /api/batch-import                     | 批量导入并校验      |
| GET    | /api/batch-import                     | 批次列表            |
| GET    | /api/batch-import/:batchId            | 批次详情            |
| GET    | /api/batch-import/:batchId/results    | 批次校验结果        |
| GET    | /api/audit-trail                      | 审计轨迹列表        |
| GET    | /api/audit-trail/task/:taskId         | 续费任务审计轨迹    |
| GET    | /api/statistics                       | 统计数据            |
| GET    | /api/offline-ledger                   | 线下台账            |
| GET    | /api/users                            | 用户列表            |

## 端口

- **前端**：3003（Remix Vite dev server）
- **API**：8003（Fastify）

端口统一在前端 `vite.config.ts` 的 proxy 和 API 的 `server/index.js` 中配置。

## 状态流转

```
待派发 → 处理中 → 已关闭
  ↑         │
  └── 退回 ─┘
```

- **会籍顾问**：创建续费任务 → 待派发；补正待派发任务
- **私教主管**：接单处理（待派发 → 处理中）；完成处理/退回
- **门店经理**：复核通过（处理中 → 已关闭）；退回（处理中 → 待派发）

## 技术栈

- 前端：Remix + React + Vite
- 后端：Fastify (Node.js)
- 数据库：SQLite (better-sqlite3)
