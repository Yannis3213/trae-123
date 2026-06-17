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
- SQLite 文件：`backend/complaint_system.db`（首次启动自动创建并 seed）

### 2. 启动前端 (Astro + React Islands)

```bash
cd frontend
npm install
npm run dev
```

- 访问地址：`http://localhost:3009`
- `/api` 请求已通过 Vite 代理转发至后端 8009

---

## 🔐 CORS 白名单

后端已配置跨域白名单（见 `backend/config/config.go`）：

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

登录 `registrar` → 投诉处理单列表 → 点击「异常回传」单据 → 详情页顶部黄色异常提示条 → **「立即补正」**按钮。

---

## 📋 四类演示数据（SQLite Seed 自动注入）

首次启动后端时，以下数据会写入 SQLite：

### 1️⃣ 正常流转（CP20240001）
- **状态**：签收完成 → 已归档
- **阶段**：经理复盘
- **路径**：住客投诉 → 补救措施 → 经理复盘 → 归档（全链路通过）
- 对应 3 个阶段附件齐全，责任链角色已依次签名

### 2️⃣ 缺材料（CP20240002）
- **状态**：异常回传
- **异常类型**：`missing_material`
- **原因**：缺少投诉现场照片附件、客人书面确认材料
- **操作**：`registrar` 进入详情页 → 立即补正

### 3️⃣ 超时 / 逾期（CP20240003）
- **状态**：签收完成
- **异常类型**：`timeout`（补救措施已超截止日 2 天）
- **阶段**：补救措施
- **标记**：`is_overdue = true`，补救截止日早于当前时间

### 4️⃣ 退回补正（CP20240004）
- **状态**：异常回传
- **异常类型**：`returned`
- **原因**：审核主管退回补正：投诉内容描述不清晰，需补充具体时间段和噪音来源
- **操作**：`registrar` 进入详情页 → 立即补正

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
| `POST` | `/complaints/:id/handle`            | auditor     | 办理补救措施，校验阶段附件、自动检测逾期             |
| `POST` | `/complaints/:id/review`            | reviewer    | 经理复盘，校验补救阶段附件                           |
| `POST` | `/complaints/:id/archive`           | reviewer    | 归档，校验复盘阶段附件 + 无未处理异常                |
| `POST` | `/complaints/:id/correct`           | registrar   | **补正入口**（异常回传 → 签收完成，清除异常）         |

### 线下台账

| 方法  | 路径          | 说明                                                                       |
| ----- | ------------- | -------------------------------------------------------------------------- |
| `GET` | `/ledgers`    | 台账列表（可按投诉单号 / 批次号 / 操作类型 / 异常过滤），包含原文、Diff、重复单号 |
| `GET` | `/ledgers/:id` | 单条台账详情                                                               |

### 批量导入

| 方法   | 路径                | 角色权限  | 说明                                                         |
| ------ | ------------------- | --------- | ------------------------------------------------------------ |
| `POST` | `/import/batch`     | registrar | 批量导入，自动完成：批次管理 + 来源追踪 + 字段差异 Diff + 重复单号拦截 + 缺字段拦截 |
| `GET`  | `/import/batches`   | 所有角色  | 批次列表                                                     |
| `GET`  | `/import/batches/:id` | 所有角色 | 批次明细（含每条记录的异常原因、重复单号、Diff 内容）         |

---

## 🛡️ 异常拦截机制（状态变更时自动校验）

所有状态变更接口会同步校验以下三项，**任一不满足即拦截回原队列**，原因同步至页面和接口返回：

1. **当前角色权限**：责任链上只有对应角色可执行对应动作
2. **当前状态合法性**：状态机校验（`pending_sign → signed ↔ exception_back`）
3. **必填附件**：进入下一阶段前校验本阶段附件数量（住客投诉 / 补救措施 / 经理复盘 各阶段独立）

已实现的异常类型：
- `missing_material` - 缺材料（附件拦截）
- `timeout` - 超时 / 逾期（补救截止日判断）
- `returned` - 退回补正（审核主管主动回退）
- `status_conflict` - 状态冲突（状态机校验失败）
- `duplicate` - 重复导入（批量导入时拦截）
- `data_diff` - 数据差异（重复导入时记录字段 Diff）

线下台账（`complaint_ledgers`）会记录每一次状态变更的：
- 操作前后状态 / 阶段
- 操作人、角色
- 原文数据（`original_data`）
- 变更 Diff（`diff_data`）
- 异常类型与原因
- 重复单号引用（`duplicate_of`）

---

## 📁 项目结构

```
trae-123-9/
├── backend/                          # Go + Gin + SQLite
│   ├── main.go                       # 入口、路由、CORS
│   ├── go.mod
│   ├── config/config.go              # 端口 / DB / JWT / CORS
│   ├── database/database.go          # SQLite 初始化 + Seed
│   ├── models/models.go              # 投诉单 / 用户 / 附件 / 台账 / 批次
│   ├── middleware/auth.go            # JWT + 责任链权限 + 状态机 + 附件校验
│   └── handlers/
│       ├── auth.go                   # 登录
│       ├── complaint.go              # 投诉单主流程（签收/退回/办理/复核/归档/补正）
│       ├── ledger.go                 # 线下台账
│       └── import.go                 # 批量导入 + 重复/Diff/缺字段拦截
│
└── frontend/                         # Astro 4 + React 18 Islands
    ├── astro.config.mjs              # 端口 3009 + /api 代理到 8009
    ├── package.json
    ├── tsconfig.json
    └── src/
        ├── layouts/BaseLayout.astro
        ├── styles/global.css
        ├── lib/
        │   ├── api.ts                # 所有 API 封装
        │   └── constants.ts          # 状态/阶段/角色/异常字典 + 格式化
        ├── components/               # React Islands
        │   ├── LoginForm.tsx
        │   ├── AppShell.tsx          # 顶栏 + 侧边栏
        │   ├── ComplaintList.tsx     # 列表 + 统计卡片 + 过滤
        │   ├── ComplaintDetail.tsx   # 详情 + 三段内容 + 操作区 + 台账时间线 + 4 类弹窗
        │   ├── BatchImport.tsx       # 批量导入 + 批次列表 + 明细 Diff
        │   └── LedgerList.tsx        # 线下台账全量检索
        └── pages/
            ├── login.astro
            ├── index.astro           # 投诉单列表
            ├── complaints/[id].astro # 投诉单详情
            ├── import.astro          # 批量导入
            └── ledgers.astro         # 线下台账
```
