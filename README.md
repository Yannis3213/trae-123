# 社区健身房-批量导入后校验续费任务系统

## 概述

面向社区健身房的续费任务管理系统，按岗位分工：会籍顾问负责创建和补正、私教主管负责处理、门店经理负责复核。围绕续费提醒、优惠审批、支付回写三大工作场景，支持批量导入后校验、逐字段差异对比、重复回填拦截、线下台账管理、审计轨迹追踪。

## 数据库方案

本地 SQLite，基于 `sql.js`（纯 WebAssembly 方案，无需原生编译）运行，持久化文件位于 `data/renewal.db`，刷新后数据保留，续费任务当前状态、处理人、版本、审计备注完整持久化。

```
data/
  └── renewal.db    ← SQLite 二进制文件，可直接备份/迁移
```

## SQLite 初始化

首次启动前需初始化数据库（自动创建表、标准会员档案、三类演示批次、样例续费任务与完整审计轨迹）：

```bash
npm run db:init
```

### 数据表

| 表名              | 说明                                                                 |
|------------------|----------------------------------------------------------------------|
| `users`          | 用户与角色（会籍顾问 / 私教主管 / 门店经理）                          |
| `member_profiles`| 标准会员档案（差异对比基准，字段：member_id / member_name / member_phone / membership_type / expiry_date） |
| `renewal_tasks`  | 续费任务（状态：待派发 / 处理中 / 已关闭；含版本号 version、处理人 current_handler） |
| `batch_imports`  | 批量导入批次（总数 / 成功 / 失败 / 重复拦截计数）                     |
| `audit_trail`    | 审计轨迹（续费任务），记录每次状态变更、操作人、前后状态、差异备注     |
| `offline_ledger` | 线下台账，存储原文、逐字段差异 JSON、重复标记、拦截原因、关联续费任务 |

## 演示账号

| 角色       | 用户名          | 密码   | 权限范围                                       |
|------------|----------------|--------|----------------------------------------------|
| 会籍顾问    | consultant1    | 123456 | 创建续费任务；补正待派发任务（版本号 +1）       |
| 私教主管    | pt_supervisor1 | 123456 | 接单处理（待派发→处理中）；完成处理；退回      |
| 门店经理    | store_manager1 | 123456 | 复核通过（处理中→已关闭）；退回                |

### 异常入口 / 演示场景

- **登录页**：直接展示三角色演示账号表格，一键复制
- **批量导入页 → 导入数据**：演示数据下拉可选 `全部成功 / 差异场景 / 重复拦截` 三种，一键加载 CSV
- **批量导入页 → 批次列表**：预置三个演示批次 `BATCH-DEMO-SUCCESS-01` / `BATCH-DEMO-DIFF-02` / `BATCH-DEMO-DUP-03`
- **批量导入页 → 线下台账**：查看原文、逐字段差异对比表、重复回填拦截原因、关联续费任务跳转
- **续费任务详情 → 审计轨迹（续费任务）**：查看完整状态变更链及差异备注

### 演示批次说明

| 批次号                  | 场景          | 总数 | 成功 | 失败 | 重复拦截 | 说明 |
|------------------------|--------------|------|------|------|---------|------|
| `BATCH-DEMO-SUCCESS-01`| 全部成功（无差异） | 2    | 2    | 0    | 0       | 导入值与 member_profiles 标准档案完全一致 |
| `BATCH-DEMO-DIFF-02`   | 差异场景      | 3    | 2    | 1    | 0       | 手机号/到期日/会籍类型与系统档案不一致，自动标记「字段差异」异常标签；1条缺必填字段失败 |
| `BATCH-DEMO-DUP-03`    | 重复回填拦截   | 3    | 1    | 0    | 2       | M001 赵强（关联任务 #1 状态待派发）/ M005 周杰（关联任务 #5 状态待派发）2条重复拦截；M009 陈晨成功创建任务 #7 |

## 批量导入差异规则

导入接口 `POST /api/batch-import` 需 **Bearer token 鉴权**，仅允许 `membership_consultant`（会籍顾问）角色调用。每条记录执行以下校验链，结果同时写入线下台账和审计轨迹备注：

### 0. 权限校验
请求头需携带 `Authorization: Bearer <base64-token>`，解析出用户角色必须为「会籍顾问」，否则返回 401 / 403。`renewal_tasks.created_by` 和 `audit_trail.operator_id/operator_name/operator_role` 均使用当前登录用户信息。

### 1. 必填校验
缺少 `member_name` 或 `member_id` → 导入失败，线下台账标记「已拦截」

### 2. 重复回填拦截
按 `member_id` 查询 `renewal_tasks`，SQL 判定条件：
```sql
SELECT id, member_name, member_id, status
FROM renewal_tasks
WHERE member_id = ? AND status != '已关闭'
```
若命中记录 → 标记重复，不创建新任务，但关联到原任务 ID。拦截原因写入 `offline_ledger.interception_reason`。

### 3. 逐字段差异对比（5 字段）
以 `member_profiles` 标准会员档案为基准，逐字段对比 `member_id / member_name / member_phone / membership_type / expiry_date`，生成结构化 `diff_details`：

| 类型 | 说明 | 前端标识色 |
|------|------|-----------|
| 不一致 | 导入值 ≠ 系统档案值 | 红 |
| 缺失 | 系统档案有值但导入为空 | 红 |
| 新增 | 导入有值但系统档案为空 | 绿 |

差异信息写入三处：
1. `offline_ledger.parsed_data.diff_details`（结构化 JSON）
2. `offline_ledger.diff_description`（人类可读摘要）
3. `audit_trail.comment`（续费任务创建审计备注：`批量导入创建（xxx）；差异校验：手机号不一致…`）

## 本地启动

```bash
# 1. 安装依赖（sql.js 纯 JS 方案，无需原生编译）
npm install

# 2. 初始化数据库 + 演示数据
npm run db:init

# 3. 启动开发环境（API + 前端并行）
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

API 服务 CORS 允许来源（配置见 `server/index.js`）：
- `http://localhost:3003`
- `http://127.0.0.1:3003`

前端通过 Vite dev server proxy 把 `/api/*` 转发到 `http://localhost:8003`（配置见 `vite.config.ts`）。

## 端口与接口地址

| 服务 | 端口 | 根地址 |
|------|------|--------|
| 前端（Remix Vite SSR / SPA） | 3003 | http://localhost:3003 |
| API（Fastify） | 8003 | http://localhost:8003 |

### API 路由表

| 方法  | 路径                               | 说明                                                  |
|-------|------------------------------------|-------------------------------------------------------|
| POST  | `/api/auth/login`                  | 登录，返回 base64 token                                |
| GET   | `/api/auth/me`                     | 当前用户（带 Bearer token）                            |
| GET   | `/api/renewal-tasks`               | 续费任务列表（含筛选：状态/类型/优先级/处理人/关键词） |
| GET   | `/api/renewal-tasks/:id`           | 续费任务详情 + 审计轨迹                                |
| POST  | `/api/renewal-tasks`               | 创建续费任务（仅会籍顾问）                              |
| PUT   | `/api/renewal-tasks/:id`           | 更新续费任务（会籍顾问补正 / 私教主管处理结果）         |
| PUT   | `/api/renewal-tasks/:id/status`    | 变更状态（接单处理/完成处理/复核通过/退回/补正）       |
| POST  | `/api/batch-import`                | 批量导入 + 逐字段差异校验 + 重复回填拦截（**仅会籍顾问**） |
| GET   | `/api/batch-import`                | 批次列表（含四类计数）                                 |
| GET   | `/api/batch-import/:batchId`       | 批次详情 + 续费任务列表 + 线下台账（含结构化 diff_details）  |
| GET   | `/api/batch-import/:batchId/results`| 批次校验结果（线下台账 + 任务摘要）                   |
| GET   | `/api/audit-trail`                 | 审计轨迹列表（筛选：task_id / 操作人 / action）        |
| GET   | `/api/audit-trail/task/:taskId`    | 指定续费任务的审计轨迹链                               |
| GET   | `/api/statistics`                  | 工作台统计（状态计数 / 类型 / 即将过期 / 批次汇总）    |
| GET   | `/api/offline-ledger`              | 线下台账（可选 batch_id 筛选，含结构化 diff_details）                         |
| GET   | `/api/users`                       | 用户列表                                               |
| GET   | `/api/health`                      | 健康检查                                               |

## 状态流转与按钮权限

```
          ┌──── 补正 ────┐
          ▼              │
      待派发 ──→ 处理中 ──→ 已关闭
        │          ▲        ▲
        └─ 退回 ───┘        │
                   └─ 退回 ─┘
```

| 状态      | 会籍顾问 | 私教主管        | 门店经理    |
|-----------|---------|-----------------|------------|
| 待派发    | 补正    | 接单处理        | —          |
| 处理中    | —       | 完成处理、退回   | 复核通过、退回 |
| 已关闭    | —       | —               | —          |

每次状态变更写入 `audit_trail`，记录 `from_status → to_status`、操作人、操作角色、备注。

## 技术栈

| 层    | 选型                          | 备注 |
|-------|------------------------------|------|
| 前端   | Remix 2 + React 18 + Vite 6 | SSR 可选，`ssr: false` 模式 |
| 后端   | Fastify 5                   | 自动 JSON Schema 校验、原生 HTTP2 |
| 数据库 | SQLite via sql.js 1.11      | 纯 WASM，无原生依赖，500ms debounce 持久化 |
| 鉴权   | Base64 令牌（Bearer）       | 轻量无状态，localStorage 持久化 |
| 其他   | uuid / concurrently         | 批次号生成 / 并行启动前后端 |
