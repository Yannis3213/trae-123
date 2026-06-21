# 客服呼叫中心 - 月底集中处理知识修订单系统

> 技术栈：**前端 Astro 4 + React Islands（端口 8004）** | **后端 Node + NestJS 10 + SQLite（端口 3004）**
> SQLite 采用项目内本地文件（`backend/data/krc.sqlite`），无需额外数据库部署。

---

## 一、核心能力速览

| 能力 | 说明 |
|---|---|
| **三段主流程** | 知识修订单登记 → 过程核验 → 复核归档 |
| **三段状态** | `待审核 (PENDING_AUDIT)` → `审核通过 (AUDIT_PASSED)` → `已同步 (SYNCED)` |
| **按岗位权限** | 质检主管不能替客服经理归档；客服坐席不能跳处理环节；每人仅在对应环节推进 |
| **列表 ↔ 详情 ↔ 批量结果 互相回写** | 所有变更通过 `id` 写回全局 Store，刷新后仍保持同口径（含状态、版本、下一处理人） |
| **批量推进部分成功** | 缺证据 / 越权 / 旧版本 / 状态冲突 分条返回 `reason` 与 `message` |
| **证据补齐 & 异常说明 联动** | 详情内上传证据、填写异常说明 → 列表标签、月底队列即时展示 |
| **月底队列** | 责任人、截止时间、预警等级、修订单状态串联；支持提醒计数、一键同步 |
| **审计轨迹** | 对齐到知识修订单 `orderId`，支持按操作人 / 动作 / 订单筛选；刷新后同口径 |
| **乐观锁** | `@VersionColumn` 防旧版本并发覆盖，批量场景分别拦截 |

---

## 二、目录结构

```
.
├── package.json              # 根脚本（一键同时启动前后端）
├── backend/                  # NestJS + SQLite
│   ├── package.json
│   ├── tsconfig.json
│   ├── nest-cli.json
│   ├── data/krc.sqlite       # SQLite 本地文件（首次 seed 生成）
│   └── src/
│       ├── main.ts           # 启动入口，端口 3004，CORS 白名单
│       ├── app.module.ts
│       ├── seed.ts           # SQLite 初始化 + 演示数据 + 演示账号
│       ├── auth/             # 登录、JWT、角色守卫
│       ├── orders/           # 知识修订单 CRUD、推进、批量、证据
│       ├── audit/            # 审计轨迹（全局模块）
│       ├── queue/            # 月底队列
│       └── stats/            # 统计概览
└── frontend/                 # Astro 4 + React Islands
    ├── package.json
    ├── astro.config.mjs      # 端口 8004，__API_BASE__ 注入
    ├── tsconfig.json
    └── src/
        ├── layouts/          # Base / AuthLayout / AppLayout
        ├── styles/global.css # 全站样式
        ├── types.ts          # 类型 + 状态/标签映射
        ├── lib/{api,store}.ts
        ├── islands/          # React Islands（client:load 激活）
        │   ├── LoginIsland.tsx
        │   ├── HeaderIsland.tsx
        │   ├── ToastIsland.tsx
        │   ├── DashboardIsland.tsx
        │   ├── OrdersListIsland.tsx
        │   ├── OrderDetailIsland.tsx
        │   ├── QueueIsland.tsx
        │   └── AuditIsland.tsx
        └── pages/
            ├── index.astro               # 登录
            ├── dashboard.astro           # 工作台（含统计+列表切换）
            ├── orders/index.astro        # 列表
            ├── orders/[id].astro         # 详情（动态路由）
            ├── queue.astro               # 月底队列
            ├── audit.astro               # 审计轨迹
            └── exceptions/               # 异常入口演示
                ├── missing-evidence.astro
                ├── role-violation.astro
                ├── old-version.astro
                └── status-conflict.astro
```

---

## 三、端口、CORS 白名单、接口地址

### 3.1 端口统一

| 模块 | 端口 | 根 URL |
|---|---|---|
| **前端（Astro）** | **8004** | `http://localhost:8004` |
| **后端（NestJS）** | **3004** | `http://localhost:3004` |
| **Swagger** | 3004 | `http://localhost:3004/api` |

> 代码引用统一：
> - 后端 `backend/src/main.ts` → `const PORT = 3004`
> - 前端 `frontend/astro.config.mjs` → `server.port = 8004`
> - 前端 `frontend/src/types.ts` / `frontend/src/lib/api.ts` → `API_BASE = http://localhost:3004`

### 3.2 CORS 白名单（`backend/src/main.ts`）

```ts
const CORS_WHITELIST = [
  'http://localhost:8004',
  'http://127.0.0.1:8004',
  'http://localhost:3004',
  'http://127.0.0.1:3004',
];
```

非白名单 Origin 请求将直接被 CORS 策略拦截。

### 3.3 接口地址一览

所有接口统一前缀 `http://localhost:3004`，均需 Bearer Token 或 Cookie（登录后自动写入 `krc_token`）。

| 分类 | Method | Path | 说明 |
|---|---|---|---|
| 🔐 认证 | POST | `/auth/login` | 登录（同时写 Cookie） |
| | POST | `/auth/logout` | 登出 |
| | GET  | `/auth/me` | 当前用户 |
| | GET  | `/auth/users` | 全部用户（指派处理人） |
| 📋 修订单 | GET  | `/orders` | **列表**（分页、筛选、同口径） |
| | POST | `/orders` | **登记**（仅 CS_AGENT） |
| | GET  | `/orders/:id` | **详情**（含证据、关联人员） |
| | PUT  | `/orders/:id` | 更新（含证据补齐/异常说明） |
| | POST | `/orders/:id/advance` | **推进状态**（按岗位权限） |
| | POST | `/orders/batch-advance` | **批量推进**（部分成功+原因） |
| | GET  | `/orders/:id/audit` | 单条修订单审计轨迹 |
| 🕵️ 审计 | GET  | `/audit` | 审计轨迹总列表（按操作人/动作/订单） |
| 📅 队列 | GET  | `/queue` | 月底队列（责任人/截止/预警/状态） |
| | GET  | `/queue/overview` | 队列概览统计 |
| | POST | `/queue/sync` | 从修订单同步生成队列 |
| | POST | `/queue/:id/remind` | 责任人提醒计数+1 |
| 📊 统计 | GET  | `/stats/dashboard` | 工作台统计（同口径） |

> Swagger 交互式文档：[http://localhost:3004/api](http://localhost:3004/api)

---

## 四、SQLite 初始化

SQLite 数据文件路径：`backend/data/krc.sqlite`

首次运行必须执行 **seed**（否则库中没有账号和演示数据）：

```bash
# 1) 先进入 backend 装依赖
cd backend
npm install
# 2) 初始化 SQLite 并写入演示账号 + 示例修订单
npm run seed
```

seed 完成后终端输出：

```
[SEED] SQLite 数据库已初始化 -> .../backend/data/krc.sqlite
[SEED] 用户 admin_li / 密码 123456 / 角色 ADMIN - 已创建
... (其他账号)
[SEED] 知识修订单示例 7 条 - 已创建
[SEED] 2026-06 月底队列已初始化
[SEED] 完成。启动后端后可直接使用。
```

**重建数据库**：停止服务 → 删除 `backend/data/krc.sqlite` → 再次执行 `npm run seed`。

---

## 五、演示账号（密码统一：`123456`）

| 角色 | 用户名 | 显示名 | 可操作环节 |
|---|---|---|---|
| 🔑 管理员 | `admin_li` | 系统管理员 - 李总 | 全部环节（用于验证） |
| 👤 客服坐席 | `agent_zhang` | 客服坐席 - 张小雨 | **登记**（创建、补充证据、写异常说明） |
| 👤 客服坐席 | `agent_wang` | 客服坐席 - 王大力 | 登记 |
| 🔍 质检主管 | `qc_liu` | 质检主管 - 刘慧敏 | **过程核验**（待审核→审核通过） |
| 🔍 质检主管 | `qc_chen` | 质检主管 - 陈建国 | 过程核验 |
| 👔 客服经理 | `manager_zhao` | 客服经理 - 赵敏 | **复核归档**（审核通过→已同步） |

**登录入口**：[http://localhost:8004](http://localhost:8004)（点击演示账号项可一键登录）

---

## 六、异常入口（含复现步骤）

在登录页底部「异常入口说明」中直接点击即可进入，也可手动访问：

| 异常类型 | URL | 触发条件 |
|---|---|---|
| 缺证据 `MISSING_EVIDENCE` | http://localhost:8004/exceptions/missing-evidence | 推进前 hasEvidence=false 且 evidences 空 |
| 越权 `UNAUTHORIZED` | http://localhost:8004/exceptions/role-violation | 质检主管归档、坐席跳环节 |
| 旧版本 `OLD_VERSION` | http://localhost:8004/exceptions/old-version | 同时编辑 + 乐观锁 version 对不上 |
| 状态冲突 `STATUS_CONFLICT` | http://localhost:8004/exceptions/status-conflict | 岗位 × 当前 stage 不匹配 |

批量推进时失败项返回结构：

```jsonc
// POST /orders/batch-advance 响应片段
{
  "success": 3,
  "failed": 1,
  "results": [
    { "id": "xxx", "success": true,  "status": "AUDIT_PASSED" },
    { "id": "yyy", "success": false, "reason": "MISSING_EVIDENCE", "message": "缺少证据..." },
    { "id": "zzz", "success": false, "reason": "OLD_VERSION",    "message": "旧版本冲突..." },
    { "id": "aaa", "success": false, "reason": "STATUS_CONFLICT", "message": "无权在【登记】环节推进" }
  ],
  "updatedOrders": [ /* 成功项的最新数据，用于列表/详情回写 */ ]
}
```

---

## 七、本地启动命令

### 方式 A：根目录一键启动（推荐）

```bash
# 在项目根目录
cd /path/to/trae-123-4

# 首次安装依赖
npm run install:all

# SQLite 初始化（仅首次/重置时需要）
npm run seed

# 同时启动前端(8004) + 后端(3004)
npm run dev
```

启动后：

```
👉 前端主页： http://localhost:8004
👉 Swagger：  http://localhost:3004/api
👉 工作台：   http://localhost:8004/dashboard
👉 月底队列： http://localhost:8004/queue
👉 审计轨迹： http://localhost:8004/audit
```

### 方式 B：分别启动

```bash
# 终端 1：后端
cd backend
npm install
npm run seed    # 首次
npm run start:dev
# → Running on http://localhost:3004

# 终端 2：前端
cd frontend
npm install
npm run dev
# → Local: http://localhost:8004
```

### 生产构建/预览

```bash
# 构建
npm run build:backend
npm run build:frontend

# 运行构建产物
npm run start:backend   # node backend/dist/main → 3004
npm run start:frontend  # astro preview → 8004
```

---

## 八、同口径说明（刷新后继续查看的关键保证）

1. **状态与审计同步写回**：所有 `advance / update / batch-advance` 成功后，后端立即同时写入 `knowledge_orders.status` + `audit_trails`（事务内完成）。
2. **前端全局 Store**：`frontend/src/lib/store.ts`（Zustand）使用 `orderMap[id]` 做唯一真源；列表、详情、批量结果面板均订阅同一份数据。
3. **批量结果实时回写**：`updatedOrders` 数组内的条目写入 `orderMap`，列表视图在加载完成后自动与详情一致。
4. **Header 🔄 刷新按钮**：触发 `bumpTick()`，所有 Islands 的 `useEffect([pageTick])` 重新拉取后端数据（含最近审计）。
5. **月底队列 🔁 同步**：`/queue/sync` 会根据「未完成 or 本月新建」的修订单生成队列项；责任人、截止、预警等级、队列状态由订单状态与 deadline 共同计算。
6. **角色三段流转**：
   - `REGISTER（CS_AGENT）` → 状态 `待审核`
   - `VERIFY（QC_SUPERVISOR）` → 状态 `审核通过`
   - `ARCHIVE（CS_MANAGER）` → 状态 `已同步`
   - 质检主管不能进入 `ARCHIVE`；客服坐席只能停在 `REGISTER`；越权全部拦截。

---

## 九、故障排查

| 现象 | 排查 |
|---|---|
| 登录 302 / 401 | 1) 是否 seed；2) 后端 3004 是否启动；3) Cookie 是否被禁用。 |
| CORS 报错 | 检查 `backend/src/main.ts` 的 `CORS_WHITELIST` 与前端访问的 Origin/端口。 |
| 访问列表/详情 404 | 确认 Astro 已构建（或 dev server 启动）。访问路径注意 `/orders/:id` 中 `:id` 为真实 UUID。 |
| 批量推进时出现大量 `OLD_VERSION` | 刷新列表 → 重新勾选（本地缓存与数据库 version 不一致）。 |
| SQLite 数据库锁死 | 关闭所有 Node 进程 → 删除 `backend/data/krc.sqlite` → `npm run seed`。 |

---

**祝使用愉快！** 如需新增字段/报表/批量导出，可直接在 `backend/src/*` 与 `frontend/src/islands` 中扩展。
