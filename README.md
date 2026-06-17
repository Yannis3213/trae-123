# 建筑施工项目部 - 批量导入后校验签证申请单系统

基于 **TanStack Start (TanStack Router + TanStack Query)** + **Rust Actix Web** + **SQLite** 的建筑施工项目部签证申请单校验工作台。

## 项目概述

本系统围绕「工程签证 → 现场确认 → 造价复核」三段式工作流，实现签证申请单的批量导入、校验、流转、补正、审计全流程闭环管理。前端采用 TanStack 文件路由组织三个核心页面：工作台、详情页、导入/审计历史。

### 核心特性

- **TanStack Start 文件路由**：`/` 工作台三栏布局、`/visa/$id` 签证详情、`/import-history` 导入与审计历史
- **三栏式工作台**：工程签证、现场确认、造价复核按阶段组织，状态和异常原因同步展示
- **现场确认批量核验**：勾选现场确认队列多单，一键批量核验，返回逐条成功/失败原因
- **补正闭环流程**：核验失败退回补正 → 资料员处理补正（完成/拒绝） → 自动回写字段值 → 重新提交（回现场确认/造价复核）
- **角色权限矩阵**：资料员、施工负责人、项目经理三种角色，后端接口按角色严格限制
- **批量审计留痕**：所有批量操作生成审计批次（`batch_audits`）+ 逐条结果（`batch_audit_items`）
- **状态联动**：列表、三栏、批量核验后自动刷新数据
- **全过程留痕**：从建单到复核、补正、批量操作的每一步都有日志，异常原因持久化
- **导入历史查询**：导入批次失败明细 + 批量审计明细双 Tab 展示

## 技术栈

**前端**：
- React 18 + TypeScript
- TanStack Start（TanStack Router 文件路由 + TanStack Query 全栈集成）
- TanStack Router v1.92（文件路由，`app/routes/` 目录）
- TanStack Query (React Query) v5
- Zustand 状态管理
- Vite 7 构建（端口 3006，`/api` 代理到后端 8006）

**后端**：
- Rust + Actix Web 4
- SQLx 0.8 (SQLite，事务支持)
- actix-cors 跨域配置
- 环境变量：`dotenvy`

**数据库**：
- SQLite 本地数据库（7 张表）

## 端口配置

| 服务 | 端口 | 说明 |
|------|------|------|
| 前端 | 3006 | Vite + TanStack Router 文件路由，`/api` 代理到后端 |
| 后端 | 8006 | Actix Web API 服务 |

## 快速开始

### 前置要求

- Node.js >= 18
- Rust >= 1.75
- SQLite 3 (由 SQLx 自动管理)

### 1. 数据库初始化

数据库采用 SQLite，首次启动自动建表并初始化演示数据。

数据库文件位置：`backend/data/visa.db`

如需手动重置：
```bash
cd backend
rm -rf data/visa.db
cargo run  # 首次运行自动建表和初始化数据
```

> macOS 说明：连接串使用 `sqlite:///<绝对路径>?mode=rwc` 格式自动创建数据库。

### 2. 启动后端服务

```bash
cd backend

# 可选：配置 .env（默认值已可用）
# PORT=8006
# FRONTEND_URL=http://localhost:3006

# 启动
cargo run
```

后端启动后监听 `0.0.0.0:8006`。

健康检查：
```bash
curl http://localhost:8006/health
# 返回: OK
```

### 3. 启动前端服务（TanStack Start）

```bash
cd frontend

# 安装依赖
npm install

# 启动开发服务器（TanStack Router 插件自动生成 routeTree.gen.ts）
npm run dev
```

启动后访问：**http://localhost:3006**

TanStack Router Vite 插件说明：
- 自动扫描 `app/routes/` 目录下的路由文件
- 自动生成 `app/routeTree.gen.ts` 路由树
- 根路由文件为 `app/routes/__root.tsx`（命名约定）
- 路径参数路由使用 `$param` 命名（如 `visa.$id.tsx` → `/visa/:id`）

### 4. 演示流程（推荐步骤）

```
┌─────────────────────────────────────────────────────────────┐
│ 1. 启动前后端，访问 http://localhost:3006/                    │
│ 2. 顶部切换角色为【资料员】王芳                                 │
│    ├─ 查看三栏布局（工程签证4、现场确认3、造价复核2）           │
│    ├─ 点击某工程签证卡 → 进入详情页 /visa/v001                │
│    └─ 点击「提交到现场确认」推进阶段                           │
│                                                              │
│ 3. 切换角色为【施工负责人】李工                                 │
│    ├─ 在【现场确认】列勾选多张签证单                            │
│    ├─ 点击「批量核验 (N)」按钮                                 │
│    ├─ 查看横幅：审计编号 + 成功/失败 Badge + 逐条失败原因       │
│    └─ 或点击单张卡片 → 详情页发起补正、或单张核验               │
│                                                              │
│ 4. 切换回【资料员】查看被退回补正的签证单                        │
│    ├─ 进入详情页 → 🔧补正记录 Tab                              │
│    └─ 点击「处理补正」→ 选择完成/拒绝 + 填写备注 → 提交         │
│                                                              │
│ 5. 切换为【项目经理】张总                                       │
│    ├─ 在造价复核列核验通过或退回补正                           │
│    └─ 观察全部流转完成后，状态变为「核验完成」                   │
│                                                              │
│ 6. 查看【导入历史 / 批量审计】页 /import-history               │
│    ├─ Tab1：导入批次 → 左右双栏查看失败明细                    │
│    └─ Tab2：批量审计 → 查看审计批次和逐条核验结果               │
└─────────────────────────────────────────────────────────────┘
```

## 演示账号

顶部导航栏提供角色一键切换（无需登录）：

| 角色 | 用户名 | ID | 可执行操作 |
|------|--------|----|-----------|
| 📋 资料员 | 王芳 | u1 | 建单、批量导入、提交现场、**处理补正** |
| 👷 施工负责人 | 李工 | u2 | **现场核验**、**批量核验**、**发起补正** |
| 📊 项目经理 | 张总 | u3 | **造价复核**、**发起补正**、最终审批 |

> 演示数据 ID 格式：签证单 `v001`~`v009`、补正 `c001`~`c003`、审计 `a001`~`a002`

## 角色权限矩阵（后端接口级校验）

所有接口通过请求头 `X-User-Role` 判断角色，无权限返回 **403 Forbidden**：

| 接口 | 资料员 | 施工负责人 | 项目经理 |
|------|--------|-----------|----------|
| `POST /visas` 建单 | ✅ | ❌ | ❌ |
| `POST /visas/{id}/push-site` 提交现场 | ✅ | ❌ | ❌ |
| `POST /visas/{id}/corrections/{cid}/handle` 处理补正 | ✅ | ❌ | ❌ |
| `POST /visas/{id}/site-verify` 现场核验 | ❌ | ✅ | ❌ |
| `POST /visas/batch/site-verify` 批量核验 | ❌ | ✅ | ❌ |
| `POST /visas/{id}/corrections` 发起补正 | ❌ | ✅ | ✅ |
| `POST /visas/{id}/cost-review` 造价复核 | ❌ | ❌ | ✅ |
| `GET /visas`、查询类 | ✅ | ✅ | ✅ |

## 业务流程

### 三段式工作流 + 补正闭环

```
┌──────────────────────────────────────────────────────────────┐
│                     ┌───────────┐       ┌──────────────┐     │
│  资料员 建单 ─────→ │ 工程签证  │ ────→ │  提交现场确认 │     │
│                     └───────────┘       └──────┬───────┘     │
│                                                ↓             │
│ 发起补正 ←──┐                           ┌───────────┐        │
│   (退回到   │                           │ 现场确认  │        │
│   工程签证) │                           └──┬───┬────┘        │
│            ↑             施工负责人核验通过│   │核验失败       │
│            │                              ↓   ↓              │
│      ┌─────┴─────┐                 ┌───────────┐            │
│      │  处理补正  │←───资料员────── │ 补正记录  │            │
│      └─────┬─────┘   完成/拒绝     └───────────┘            │
│            ↓ 重新提交                                        │
│            │         造价复核通过                              │
│      ┌───────────┐      ↓                           ✅ 完成  │
│      │ 造价复核  │ → 核验完成 → verification_completed       │
│      └─────┬─────┘                                            │
│            │ 复核失败 → 发起补正（回到工程签证）                │
└──────────────────────────────────────────────────────────────┘
```

### 状态与阶段说明

**状态（status）**：

| 状态值 | 中文 | 说明 |
|--------|------|------|
| `pending_verification` | 待核验 | 正常流转中，等待下一环节 |
| `verification_failed` | 核验失败 | 核验/复核不通过，等待补正 |
| `verification_completed` | 核验完成 | 造价复核通过，全流程结束 |

**阶段（current_stage）**：

| 阶段 | 中文 | 处理角色 |
|------|------|----------|
| `engineering_visa` | 工程签证 | 资料员 |
| `site_verification` | 现场确认 | 施工负责人 |
| `cost_review` | 造价复核 | 项目经理 |

### 批量核验接口行为

**`POST /api/visas/batch/site-verify`**（仅施工负责人）：

请求体：
```json
{
  "visa_ids": ["v004", "v007", "NO-SUCH"],
  "result": "pass | fail",
  "remark": "核验备注（失败时作为失败原因写入）"
}
```

响应体（含 **逐条失败原因** + 审计批次号）：
```json
{
  "code": 0,
  "data": {
    "audit_id": "uuid",
    "audit_no": "AUDIT20240617...",
    "total": 3,
    "success_count": 2,
    "fail_count": 1,
    "items": [
      { "visa_id": "v004", "visa_no": "签证2024004", "success": true,  "fail_reason": null },
      { "visa_id": "v007", "visa_no": "签证2024007", "success": true,  "fail_reason": null },
      { "visa_id": "NO-SUCH","visa_no": "未知",       "success": false, "fail_reason": "签证单不存在" }
    ]
  }
}
```

> 同时写入 `batch_audits`（批次头）和 `batch_audit_items`（逐条记录）双表留痕。

## 数据库结构（共 7 张表）

| 表名 | 说明 | 关键字段 |
|------|------|---------|
| `users` | 用户表 | id, username, role, name |
| `visa_applications` | 签证申请单 | id, visa_no, project_name, **current_stage**, status, amount, **correction_count**, batch_audit_id, fail_reason |
| `visa_process_logs` | 全过程日志 | id, visa_id, action, operator, old_status, new_status, remark |
| `visa_corrections` | **补正记录表（新增）** | id, visa_id, correction_no, field_name, old_value, new_value, reason, requested_by, handled_by, **status(pending/completed/rejected)**, remark |
| `visa_evidences` | 证据材料 | id, visa_id, file_name, file_type, uploaded_by |
| `batch_audits` | **批量审计头（新增）** | id, audit_no, action, target_stage, total_count, success_count, fail_count, operator |
| `batch_audit_items` | **批量审计条目（新增）** | id, audit_id, visa_id, visa_no, result, fail_reason |
| `import_batches` | 导入批次 | id, batch_no, total_count, success_count, fail_count |
| `import_failures` | 导入失败明细 | id, batch_id, row_no, visa_no, fail_reason, raw_data |

## API 接口（共 20+）

基础路径：`http://localhost:8006/api`，认证头：`X-User-Id`、`X-User-Role`、`X-User-Name`

| 方法 | 路径 | 角色 | 说明 |
|------|------|------|------|
| POST | `/login` | 公开 | 登录 |
| GET | `/visa/stats` | 所有 | 统计（含 `pending_corrections`） |
| GET/POST | `/visas` | 资料员建单 | 列表/创建 |
| GET/PUT | `/visas/{id}` | 所有/资料员 | 详情/更新 |
| POST | `/visas/{id}/push-site` | 资料员 | 提交现场确认 |
| POST | `/visas/{id}/site-verify` | 施工负责人 | 现场核验（失败自动建补正单） |
| **POST** | **`/visas/batch/site-verify`** | **施工负责人** | **批量现场核验（返回逐条原因+审计号）** |
| POST | `/visas/{id}/cost-review` | 项目经理 | 造价复核（失败自动建补正单） |
| GET | `/visas/{id}/logs` | 所有 | 处理日志 |
| GET | `/visas/{id}/evidences` | 所有 | 证据材料 |
| GET | `/visas/{id}/corrections` | 所有 | **补正记录列表** |
| POST | `/visas/{id}/corrections` | 施工/项目经理 | **发起补正** |
| POST | `/visas/{vid}/corrections/{cid}/handle` | 资料员 | **处理补正（完成/拒绝）** |
| GET | `/batch-audits` | 所有 | **批量审计列表** |
| GET | `/batch-audits/{id}/items` | 所有 | **审计批次逐条明细** |
| POST | `/import/batch` | 资料员 | 批量导入 |
| GET | `/import/batches` | 所有 | 导入批次列表 |
| GET | `/import/batches/{id}/failures` | 所有 | 导入失败明细 |

## CORS 配置

后端已配置 CORS 支持：
- 来源：`http://localhost:3006`、`http://127.0.0.1:3006`、环境变量 `FRONTEND_URL`
- 请求头：`Content-Type`、`Authorization`、`X-User-Id`、`X-User-Role`、`X-User-Name`

前端通过 TanStack Start（Vite 7）代理（`vite.config.ts`）转发 `/api` 到 `http://localhost:8006/api`（**保留前缀直通**，不做 rewrite），避免跨域问题。

## 前端路由结构（TanStack Start + TanStack Router）

```
frontend/
├── app/
│   ├── client.tsx                  # TanStack Start 客户端入口
│   ├── app.config.ts               # TanStack Start 配置（端口、代理）
│   ├── routes/
│   │   ├── __root.tsx              # 根布局（全局导航、角色切换、QueryClient）
│   │   ├── index.tsx               # /  工作台（三栏布局）
│   │   ├── visa.$id.tsx            # /visa/:id  签证详情（5个Tab）
│   │   └── import-history.tsx      # /import-history  导入/审计历史
│   └── routeTree.gen.ts            # 自动生成的路由树
└── src/
    └── router.tsx                  # TanStack Start 路由入口
```

**详情页 5 个 Tab**：
1. 📋 基本信息（签证单号、金额、阶段、状态流转按钮）
2. 📝 处理记录（时间线样式，含操作人、状态变化、备注）
3. 📎 证据材料
4. 🔧 补正记录（发起补正弹窗 / 处理补正内联表单）
5. ⚠️ 导入失败（如有）

## 常见异常

### 后端相关

| 现象 | 原因 | 解决方法 |
|------|------|----------|
| `unable to open database file` (code 14) | macOS SQLite URI 解析问题 | 确保使用 `sqlite:///<绝对路径>?mode=rwc` 格式 |
| `FOREIGN KEY constraint failed` (code 787) | seed 数据外键不匹配 | 检查关联表 ID 格式是否一致（本项目签证 ID 统一小写 `v001`） |
| `no such table` | 数据库未初始化 | 删除旧 `data/visa.db` 重启后端 |
| 编译时 `sqlx` 宏错误 | 编译时检查需 DB 连接 | 本项目已避免，使用 `query_as::<_, T>()` 而非宏 |
| 路由 404（批量核验等） | Actix 路由顺序 | `visas/batch/site-verify` 必须注册在 `visas/{id}` **之前** |
| 权限不足 403 | 角色不匹配 | 切换到对应角色再操作 |

### 前端相关

| 现象 | 原因 | 解决方法 |
|------|------|----------|
| `rootRouteNode must not be undefined` | 根路由命名错误 | TanStack Router 要求根路由文件为 `__root.tsx` |
| `../src/store/auth` import 错误 | 路径层级不对 | `app/routes/*` 到 `src/*` 的相对路径是 `../../src/*` |
| 路由树未更新 | `routeTree.gen.ts` 过期 | 删除 `app/routeTree.gen.ts`，Vite 重启后自动重新生成 |
| API 请求失败 | 后端未启动 | 确认 8006 端口后端运行中 |

### 数据相关

| 现象 | 原因 | 解决方法 |
|------|------|----------|
| 批量核验全部显示「签证单不存在」 | 使用大写 ID `V001` | 演示数据 ID 统一为 **小写** `v001`~`v009` |
| 补正记录查不到 | visa_id 大小写不一致 | 外键关联 ID 格式必须完全匹配 |
| 状态流转失败 | 当前角色无权限 | 切换到对应角色再操作 |

## 目录结构

```
trae-123-6/
├── backend/                      # Rust 后端
│   ├── src/
│   │   ├── main.rs              # 入口（8006端口、CORS、DB初始化）
│   │   ├── db.rs                # 7张表CREATE + 9签证/3补正/2审计 seed
│   │   ├── models.rs            # 所有结构体（derive FromRow）
│   │   └── handlers.rs          # 20+ API处理器（角色校验、事务）
│   ├── data/                    # SQLite 数据库文件（自动创建）
│   ├── .env                     # PORT / FRONTEND_URL
│   └── Cargo.toml
├── frontend/                    # React + TanStack 前端
│   ├── app/
│   │   ├── routes/
│   │   │   ├── __root.tsx       # 根布局（导航、角色切换、全局弹窗）
│   │   │   ├── index.tsx        # 工作台三栏+勾选批量核验
│   │   │   ├── visa.$id.tsx     # 详情页（5Tab + 补正处理闭环）
│   │   │   └── import-history.tsx  # 导入+审计双Tab历史
│   │   └── routeTree.gen.ts     # TanStack Router 自动生成
│   ├── src/
│   │   ├── components/          # BatchImportModal 等
│   │   ├── api/                 # axios + 请求头注入
│   │   ├── store/auth.ts        # Zustand 角色状态持久化
│   │   ├── types/index.ts       # 类型定义 + 中文常量映射
│   │   └── styles/global.css    # 全局样式
│   ├── index.html
│   ├── vite.config.ts           # 端口3006 + /api代理 + Router插件
│   └── package.json
└── README.md
```

## 开发说明

### 后端开发

```bash
cd backend
cargo check          # 编译检查
cargo run            # 启动（监听8006）
cargo build --release
```

### 前端开发

```bash
cd frontend
npm install
npm run dev          # Vite + TanStack Router 热更新（3006端口）
npx tsc --noEmit     # 类型检查
npm run build        # 生产构建
```

> 新增路由：在 `app/routes/` 下新建文件，Vite 插件自动更新 `routeTree.gen.ts`。

## License

MIT
