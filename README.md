# SaaS客户成功团队-批量导入后校验需求跟踪单系统

一个面向 SaaS 客户成功团队的需求跟踪单核验系统，覆盖**需求反馈、产品评审、发布回访**三大业务模块，按岗位流转：
**客户成功经理（CSM） → 交付顾问 → 客户成功负责人**，状态流转覆盖「待核验 / 核验失败 / 核验完成」。

## 技术栈

| 层 | 技术 |
| --- | --- |
| 前端 | Nuxt 3 + Vue 3 + Pinia + Element Plus（端口 **3008**） |
| 后端 | Node.js + Fastify（端口 **8008**） |
| 数据 | 本地 SQLite（better-sqlite3） |
| 认证 | JWT（Bearer Token） |

> 所有端口配置统一：前端请求地址、后端监听端口、CORS 白名单均使用 **3008 / 8008**，无其它硬编码端口。

## 目录结构

```
.
├── backend/                # Fastify 后端
│   ├── config.js           # 端口、JWT、角色、状态、状态流等常量
│   ├── server.js           # 主入口（监听 8008）
│   ├── db.js               # SQLite 连接
│   ├── utils.js            # 工具、校验逻辑（权限/版本/状态/缺证据）
│   ├── middleware/auth.js  # JWT 认证中间件
│   ├── routes/
│   │   ├── auth.js         # 登录 / 获取当前用户
│   │   ├── tickets.js      # 需求跟踪单 CRUD、操作、批量处理
│   │   └── imports.js      # 批量导入、离线台账、重试
│   ├── scripts/
│   │   ├── init-db.js      # 建表脚本
│   │   └── seed-demo.js    # 演示数据（4 类单据 + 3 个账号）
│   └── data/app.db         # SQLite 文件（首次初始化后生成）
└── frontend/               # Nuxt 3 前端
    ├── nuxt.config.ts      # 代理 /api → http://localhost:8008，端口 3008
    ├── stores/auth.ts      # 认证 Store
    ├── plugins/api.ts      # axios 封装
    ├── middleware/auth.ts  # 登录态校验
    ├── layouts/default.vue # 带角色切换的主布局
    └── pages/
        ├── login.vue       # 登录
        ├── index.vue       # 列表（筛选、批量处理）
        ├── ticket/[id].vue # 详情（办理、补正、审计）
        └── import.vue      # 批量导入台账
```

## 启动步骤

### 1. 后端

```bash
cd backend
npm install

# 初始化 SQLite（首次必跑）
npm run init-db

# 写入演示账号 + 4 类演示单据
npm run seed

# 启动后端（端口 8008）
npm start
# 或开发模式：npm run dev
```

健康检查：

```bash
curl http://localhost:8008/health
```

### 2. 前端

```bash
cd frontend
npm install
npm run dev        # 端口 3008
```

访问：http://localhost:3008

## SQLite 初始化说明

- 数据表由 `backend/scripts/init-db.js` 创建，包含：
  - `users` 用户
  - `tickets` 需求跟踪单主表
  - `ticket_modules` 三大业务模块（需求反馈 / 产品评审 / 发布回访）
  - `attachments` 附件
  - `process_records` 处理记录（含异常、版本、上一处理人意见）
  - `audit_notes` 审计备注
  - `import_batches` / `import_records` 批量导入离线台账（批次号、来源、差异）
- 数据库文件：`backend/data/app.db`，删除此文件后重新 `npm run init-db && npm run seed` 即可重置。

## 演示账号

所有账号密码统一：`123456`

| 账号 | 角色 | 姓名 |
| --- | --- | --- |
| `csm01` | 客户成功经理（CSM） | 张明 |
| `consultant01` | 交付顾问 | 李华 |
| `leader01` | 客户成功负责人 | 王芳 |

> 登录后可在右上角「切换角色」直接切换岗位视角用于演示。

## 四类演示单据

`npm run seed` 会写入 4 条覆盖不同测试场景的单据：

1. **正常流转示例-正常全流程**：三模块齐备，状态 `待核验`，当前角色 CSM。可完整走 `CSM 提交 → 交付顾问核验 → 负责人完成`。
2. **缺材料示例-缺需求反馈**：缺需求反馈模块，当前角色交付顾问。提交时触发「缺少必填模块材料」异常拦截，单据停原队列，异常原因同步至列表、详情、接口。
3. **核验失败示例-被退回**：已被退回补正，状态 `核验失败`，已逾期（`is_overdue=1`），异常原因 `产品评审证据不足，需要补正`。可在详情中补正产品评审后重提。
4. **状态冲突示例-已完成**：状态 `核验完成`，当前角色负责人。其它角色或重复提交会触发状态冲突拦截。

## 异常入口 & 接口校验能力

后端在 `POST /api/tickets/:id/action` 与批量接口 `POST /api/tickets/batch-action` 中统一执行以下拦截（见 [utils.js](backend/utils.js) `validateTicketAction`）：

| 场景 | 触发方式 | 返回 |
| --- | --- | --- |
| **越权** | 用 CSM 账号处理当前角色为顾问的单据 | 400，异常原因写入 `exception_reason` 与处理记录 |
| **重复提交** | 同一版本重复提交；或已 `核验完成` 再操作 | 状态冲突或越权 |
| **状态冲突** | 已 `核验完成` 的单据再流转 | 状态冲突 |
| **旧版本提交** | 前端详情页把版本号改小后提交（页面提示可故意改） | 版本冲突，包含当前版本与提交版本 |
| **缺证据请求** | 三大模块未齐全或模块无 `evidence` 字段时通过/完成 | 缺少必填模块材料 / XX 缺少证据材料 |

同时写入 `process_records` 的 `is_exception=1`、`exception_reason` 字段，刷新后列表与详情仍可看到异常原因。

## 批量导入（离线台账）

入口：前端左侧菜单「批量导入台账」。

- 每个导入批次生成唯一 `batch_no`，记录**来源**（Excel / CRM / 人工）与总数/成功/失败/冲突。
- **重复回填拦截**：相同 `code` 的单据在未勾选「覆盖模式」时判为冲突，记录差异 JSON。
- **线上线下冲突**：勾选覆盖后，若离线数据与在线不一致，生成 `diff` 字段并按离线覆盖，记为冲突覆盖。
- **覆盖请求安全**：开启覆盖时完全一致的重复数据记为 `duplicate`，不更新。
- **允许部分成功**：导入和批量处理均为逐条校验，每条返回成功/失败及原因。
- **失败重试与审计留痕**：批次明细可一键重试失败项，每次操作都写回 `import_records`。

## 状态流

```
待核验(pending_verify)
    │
    ├─ CSM 提交/通过 ──▶ 待核验(当前角色=顾问)
    │
    ├─ 顾问核验/通过 ──▶ 待核验(当前角色=负责人)
    │
    ├─ 负责人核验完成 ──▶ 核验完成(verify_done)
    │
    ├─ 顾问/负责人退回 ──▶ 核验失败(verify_failed，当前角色=顾问)
    │
    └─ 退回CSM补正 ──▶ 核验失败(verify_failed，当前角色=CSM)
```

任一环节材料缺失或证据不足都会被拦截在原状态，异常原因同步写回单据与处理记录。

## 常用接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/api/auth/login` | 登录：`{ username, password }` |
| GET  | `/api/auth/me` | 当前用户 |
| GET  | `/api/tickets` | 列表，支持 `status / keyword / role=mine / is_overdue / page / pageSize` |
| GET  | `/api/tickets/:id` | 详情（含模块、附件、处理记录、审计备注、上一处理人意见） |
| POST | `/api/tickets` | 新建单据 |
| PUT  | `/api/tickets/:id/modules` | 补正模块材料：`{ modules: [{ module_key, content, evidence, status }] }` |
| POST | `/api/tickets/:id/action` | 办理：`{ action, version, opinion, next_handler }` |
| POST | `/api/tickets/:id/notes` | 添加审计备注 |
| POST | `/api/tickets/batch-action` | 批量办理，逐条返回结果 |
| GET  | `/api/import/batches` | 导入批次列表 |
| GET  | `/api/import/batches/:id/records` | 批次明细 |
| POST | `/api/import/upload` | 批量导入：`{ rows, source, overwrite }` |
| POST | `/api/import/batches/:id/retry` | 重试失败项 |

穿透测试建议：

```bash
# 拿 leader01 登录，取 token
TOKEN=$(curl -s -X POST http://localhost:8008/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"username":"leader01","password":"123456"}' | python3 -c 'import sys,json;print(json.load(sys.stdin)["data"]["token"])')

# 越权：用 leader token 处理一个 CSM 单据
# 版本冲突：提交 version=999
# 状态冲突：处理已 verify_done 的单据
# 缺证据：把模块 evidence 置空后 complete
```
