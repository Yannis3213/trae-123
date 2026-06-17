# 酒店集团 - 批量导入后校验投诉处理单系统

> 围绕投诉处理单责任链展开的异常拦截协同系统：登记员 → 审核主管 → 复核负责人依次承担补正、办理、归档，确保补救措施逾期不打断主流程，住客投诉、补救措施、经理复盘三段可接续办理。

---

## 🚀 本地启动命令

> 统一端口：前端 **3009** ｜ 后端 **8009**

### 1. 启动后端 (Go + Gin + SQLite)

```bash
cd backend
go mod tidy
go run main.go
```

- 监听地址：`http://localhost:8009`
- 后端 API Base：`http://localhost:8009/api`
- SQLite 文件：`backend/complaint_system.db`（首次启动自动创建并 seed）

### 2. 启动前端 (Astro 4 + React Islands + SSR)

```bash
cd frontend
npm install
npm run dev
```

- 访问地址：`http://localhost:3009`
- `/api` 请求已通过 Vite 代理转发至后端 8009
- `/complaints/:id` 采用 **服务端动态渲染**（`@astrojs/node` adapter），支持任意 complaint_id 访问
- 如需生产构建：`npm run build` → `npm run preview`

---

## 🔐 CORS 白名单

后端已配置跨域白名单（见 [config.go](file:///Users/echo/Desktop/zqzl/yannis3213/trae-123-9/backend/config/config.go)）：

```
http://localhost:3009
http://127.0.0.1:3009
```

如需新增，修改 `CORSOrigins` 数组后重启后端即可。

---

## 👤 演示账号（密码均为：`123456`）

| 用户名      | 角色名称                | 职责说明                                                     |
| ----------- | ----------------------- | ------------------------------------------------------------ |
| `registrar` | 投诉处理登记员          | 批量导入、签收投诉单、异常补正（**补正入口**在详情页异常提醒栏） |
| `auditor`   | 投诉处理审核主管        | 办理补救措施、退回补正                                       |
| `reviewer`  | 酒店集团复核负责人      | 经理复盘、归档                                               |

### 补正入口位置

登录 `registrar` → 投诉处理单列表 → 点击「异常回传」单据 → 详情页顶部红色异常横幅 → **「✏️ 立即补正」**按钮。

---

## 📋 七类演示数据（SQLite Seed 自动注入）

首次启动后端时，以下数据会写入 SQLite（共 8 张投诉单 + 5 个批次）：

### 1️⃣ 正常流转（CP20240001）
- **状态**：签收完成（已归档）
- **阶段**：经理复盘
- **路径**：住客投诉 → 补救措施 → 经理复盘 → 归档（全链路通过）
- 对应 3 个阶段附件齐全，责任链角色已依次签名

### 2️⃣ 缺材料（CP20240002）
- **状态**：异常回传
- **异常类型**：`missing_material`
- **原因**：缺少投诉现场照片附件、客人书面确认材料
- **操作**：`registrar` 进入详情页 → 立即补正

### 3️⃣ 超时 / 逾期（CP20240003）
- **状态**：异常回传
- **异常类型**：`timeout`
- **原因**：补救措施办理超时，已超过补救截止日期 2 天，系统拦截并停回异常回传队列
- **标记**：`is_overdue = true`

### 4️⃣ 退回补正（CP20240004）
- **状态**：异常回传
- **异常类型**：`returned`
- **原因**：审核主管退回补正：投诉内容描述不清晰，需补充具体时间段和噪音来源
- **操作**：`registrar` 进入详情页 → 立即补正

### 5️⃣ 状态冲突（CP20240006）
- **状态**：异常回传
- **异常类型**：`status_conflict`
- **原因**：状态冲突：已在经理复盘阶段，不可再次办理补救措施（重复办理拦截）

### 6️⃣ 重复回填（CP20240007）
- **状态**：异常回传
- **异常类型**：`duplicate`
- **原因**：重复导入拦截：投诉单号 CP20240007 已存在（原批次 BATCH20240103），检测到字段差异
- **批次**：BATCH20240104（重复导入演示批次）

### 7️⃣ 完整补正闭环（CP20240008）⭐
- **状态**：签收完成（已补正恢复）
- **路径**：导入 → 签收 → 办理（缺附件拦截→异常回传）→ **登记员补正→恢复签收完成**
- 台账完整记录 `correct` 操作、`from_status=exception_back` → `to_status=signed`、`original_data`/`diff_data`
- **操作**：`auditor` 可继续办理补救措施

### 额外：待签收状态（CP20240005）
- **状态**：待签收
- **操作**：`registrar` 签收后进入审核主管办理队列

> 状态仅保留 **待签收 / 异常回传 / 签收完成** 三种，符合要求。

---

## 🔗 接口地址一览

Base URL：`http://localhost:8009/api`，所有接口（登录除外）需在 Header 携带：
```
Authorization: Bearer <token>
```
接口返回统一体现 `current_role`（当前责任角色）和 `required_actions`（当前角色可执行操作）。

### 认证

| 方法   | 路径       | 说明               |
| ------ | ---------- | ------------------ |
| `POST` | `/login`   | 登录，返回 token   |
| `GET`  | `/me`      | 获取当前登录用户   |

### 投诉处理单

| 方法   | 路径                                | 角色权限    | 说明                                               |
| ------ | ----------------------------------- | ----------- | -------------------------------------------------- |
| `GET`  | `/complaints`                       | 所有角色    | 列表（支持 `status` / `has_exception` / `batch_no` 过滤） |
| `GET`  | `/complaints/:id`                   | 所有角色    | 详情（含附件、台账时间线、当前责任角色、可执行动作） |
| `POST` | `/complaints/:id/sign`              | registrar   | 签收（待签收 → 签收完成）                           |
| `POST` | `/complaints/:id/return`            | auditor     | 退回补正（签收完成 → 异常回传，需 `reason`）         |
| `POST` | `/complaints/:id/handle`            | auditor     | 办理补救措施，校验阶段附件、自动检测逾期**（逾期/缺附件/状态冲突统一停回异常回传，不再办理成功）** |
| `POST` | `/complaints/:id/review`            | reviewer    | 经理复盘，校验补救阶段附件                           |
| `POST` | `/complaints/:id/archive`           | reviewer    | 归档，校验复盘阶段附件 + 无未处理异常                |
| `POST` | `/complaints/:id/correct`           | registrar   | **补正入口**（异常回传 → 签收完成，清除异常）         |

### 线下台账

| 方法  | 路径            | 说明                                                                       |
| ----- | --------------- | -------------------------------------------------------------------------- |
| `GET` | `/ledgers`      | 台账列表（可按投诉单号 / 批次号 / 操作类型 / 异常过滤），包含原文、Diff、重复单号 |
| `GET` | `/ledgers/:id`  | 单条台账详情                                                               |

### 批量导入

| 方法   | 路径                  | 角色权限  | 说明                                                         |
| ------ | --------------------- | --------- | ------------------------------------------------------------ |
| `POST` | `/import/batch`       | registrar | 批量导入，自动完成：批次管理 + 来源追踪 + 字段差异 Diff + 重复单号拦截 + 缺字段拦截 + **逾期拦截（停回 exception_back + is_success=false）** |
| `GET`  | `/import/batches`     | 所有角色  | 批次列表                                                     |
| `GET`  | `/import/batches/:id` | 所有角色  | 批次明细（含每条记录的异常原因、重复单号、Diff 内容）         |

#### 批量导入返回字段（异常单统一）
```json
{
  "batch": { "success_count": 0, "exception_count": 1, "duplicate_count": 1, "diff_count": 1 },
  "records": [
    {
      "is_success": false,
      "is_exception": true,
      "exception_type": "duplicate / timeout / missing_material",
      "exception_reason": "具体拦截原因",
      "complaint_id": 7,
      "complaint_no": "CP20240007",
      "original_data": "{原始导入JSON}",
      "diff_data": "{字段差异Diff}"
    }
  ],
  "complaints": [ /* 新建/拦截的投诉单对象，status=exception_back 或 pending_sign */ ]
}
```

---

## 🛡️ 异常拦截机制（状态变更时自动校验）

所有状态变更接口会同步校验以下三项，**任一不满足即拦截回原队列（status=exception_back 且终止办理）**，原因同步至页面和接口返回：

1. **当前角色权限**：责任链上只有对应角色可执行对应动作
2. **当前状态合法性**：状态机校验（`pending_sign → signed ↔ exception_back`）
3. **必填附件**：进入下一阶段前校验本阶段附件数量（住客投诉 / 补救措施 / 经理复盘 各阶段独立）

已实现的异常类型：
- `missing_material` - 缺材料（附件拦截）
- `timeout` - 超时 / 逾期（补救截止日判断）
- `returned` - 退回补正（审核主管主动回退）
- `status_conflict` - 状态冲突（状态机校验失败）
- `duplicate` - 重复导入（批量导入时拦截）

线下台账（`complaint_ledgers`）会记录每一次状态变更的：
- 操作前后状态 / 阶段（`from_status` / `to_status` / `from_phase` / `to_phase`）
- 操作人、角色
- 原文数据（`original_data`）
- 变更 Diff（`diff_data`）
- 异常类型与原因
- 重复单号引用（`duplicate_of`）
- `complaint_id` / `complaint_no` / `batch_no` / `source`

---

## 📁 项目结构

```
trae-123-9/
├── backend/                          # Go 1.21 + Gin 1.9 + GORM + SQLite
│   ├── main.go                       # 入口、路由、CORS（端口 8009）
│   ├── go.mod
│   ├── config/config.go              # 端口 / DB / JWT / CORS 白名单
│   ├── database/database.go          # SQLite 初始化 + 七类 Seed 演示数据
│   ├── models/models.go              # User/Complaint/Attachment/ComplaintLedger/ImportBatch/ImportRecord
│   ├── middleware/auth.go            # JWT + 责任链权限 + 状态机 + 附件校验
│   └── handlers/
│       ├── auth.go                   # 登录
│       ├── complaint.go              # 投诉单主流程（签收/退回/办理/复核/归档/补正）+ recordExceptionAndStop() 统一拦截
│       ├── ledger.go                 # 线下台账
│       └── import.go                 # 批量导入 + 重复/Diff/缺字段/逾期统一拦截
│
└── frontend/                         # Astro 4 + @astrojs/node SSR + React 18 Islands
    ├── astro.config.mjs              # output:'server' + @astrojs/node adapter + 端口 3009 + /api 代理到 8009
    ├── package.json                  # 依赖：astro ^4.0.0 / @astrojs/node ^7.0.0 / @astrojs/react ^3.0.0
    └── src/
        ├── layouts/BaseLayout.astro
        ├── styles/global.css
        ├── lib/
        │   ├── api.ts                # 所有 API 封装 + TypeScript 类型
        │   └── constants.ts          # 状态/阶段/角色/异常/Action 字典映射
        ├── components/               # React Islands（client:load）
        │   ├── LoginForm.tsx
        │   ├── AppShell.tsx          # 顶栏 + 侧边栏
        │   ├── ComplaintList.tsx     # 列表 + 统计卡片 + 过滤
        │   ├── ComplaintDetail.tsx   # 详情 + 异常横幅 + 三段内容 + 操作弹窗内联拦截提示 + 台账时间线
        │   ├── BatchImport.tsx       # 批量导入 + 批次列表 + 明细直达详情链接 + 拦截原因高亮
        │   └── LedgerList.tsx        # 线下台账全量检索
        └── pages/
            ├── login.astro
            ├── index.astro           # 投诉单列表
            ├── complaints/[id].astro # 投诉单详情（SSR 动态路由，支持任意 complaint_id）
            ├── import.astro          # 批量导入
            └── ledgers.astro         # 线下台账
```
