# 旅行社-历史记录追溯旅游订单系统

线路报价驱动的「旅行社-历史记录追溯旅游订单」处理工作台，按 Qwik City + Go Chi 框架交付，本地 SQLite 存储。

## ✨ 功能总览

| 模块 | 说明 |
|------|------|
| **主流程三段** | 线路报价 → 报名确认 → 出团审核，状态联动推进 |
| **三种状态** | 待派发、处理中、已关闭 |
| **三种角色** | 计调专员（创建/补正）、导游主管（办理）、运营负责人（复核/派发/推进/关闭） |
| **台账沉淀** | 处理结果写入 SQLite，支持按线路报价线索筛选 |
| **核验追溯** | 可追踪到报名确认、出团审核的核验状态 |
| **操作能力** | 角色切换、筛选列表、进入详情、批量推进 |
| **失败追溯** | 失败/退回原因落到具体单据 |
| **记录分栏** | 详情页原始记录 / 补录记录分栏呈现，来源·时间·提交人不缺 |

## 📁 项目结构

```
trae-123-4/
├── backend/                          # Go + Chi + SQLite 后端
│   ├── cmd/api/main.go               # 入口（端口 8004）
│   ├── internal/
│   │   ├── db/db.go                  # SQLite 初始化 + CRUD + Seed
│   │   ├── handlers/handlers.go      # API 路由处理
│   │   ├── middleware/middleware.go  # CORS + 角色鉴权
│   │   └── models/models.go          # 数据模型
│   └── data/travel_agency.db         # 运行时生成的 SQLite 文件
└── frontend/                         # Qwik City 前端（端口 3004）
    ├── src/
    │   ├── api.ts                    # API base、角色/权限工具
    │   ├── global.css                # 全局样式
    │   ├── root.tsx                  # Qwik Root
    │   ├── entry.ssr.tsx / entry.dev.tsx / entry.preview.tsx
    │   └── routes/
    │       ├── layout.tsx            # 全局 Layout
    │       ├── index.tsx             # 登录页
    │       └── orders/
    │           ├── index.tsx         # 订单工作台（列表+筛选+批量）
    │           └── [id]/index.tsx    # 订单详情（三段 + 记录分栏）
    ├── vite.config.ts                # 端口 3004 + API_BASE
    └── qwikCity.config.ts
```

## 🔌 服务端口 & 跨域配置

| 服务 | 地址 | 说明 |
|------|------|------|
| 前端 | `http://localhost:3004` | Qwik City dev server |
| 后端 | `http://localhost:8004` | Go Chi server（健康：`/health`） |

**CORS 白名单**（后端已配置）：
- `http://localhost:3004`
- `http://127.0.0.1:3004`

**前端 API 基址**（`frontend/src/api.ts`）：
```ts
export const API_BASE = "http://localhost:8004";
```
Vite 配置 `vite.config.ts` 中也通过 `define` 注入：
```ts
define: {
  'import.meta.env.VITE_API_BASE': JSON.stringify('http://localhost:8004'),
},
```

## 🚀 快速启动

### 1. 启动后端（8004）

```bash
cd backend
go run ./cmd/api            # 或 go build -o bin/api ./cmd/api && ./bin/api
```

启动时自动：
1. 初始化 `backend/data/travel_agency.db`（本地 SQLite）
2. 执行 Seed：写入**演示账号** + **四类演示数据**（首次启动，已有数据则跳过）

### 2. 启动前端（3004）

```bash
cd frontend
npm install                 # 首次执行
npm run dev                 # 启动后打开 http://localhost:3004
```

### 3. 登录系统

打开 `http://localhost:3004`，使用下方演示账号登录。

---

## 🔑 演示账号（密码统一：`123456`）

| 账号 | 角色 | 姓名 | 权限说明 |
|------|------|------|----------|
| `jizhang` | 计调专员 (planner) | 张计调 | 创建订单；补正线路报价/报名确认/出团审核 |
| `daoli` | 导游主管 (guide_chief) | 李导游主管 | 办理：提交报名确认、出团审核；补正各阶段；标记异常 |
| `wangyun` | 运营负责人 (operator) | 王运营负责人 | 派发；复核三段；批量推进；关闭订单；标记异常 |
| `admin` | 运营负责人 (operator) | 超级管理员 | 同王运营负责人权限 |

> 顶部"角色切换条"可模拟不同角色，方便单账号快速体验全流程。

---

## 📊 四类演示数据（SQLite Seed）

首次启动自动 seed 的 4 张代表性订单：

| 订单号 | 线路 | 状态 | 当前阶段 | 演示目的 |
|--------|------|------|----------|----------|
| `TO202606001` | 云南昆大丽6日5晚经典游 | **待派发** | 线路报价 | 体验「运营派发」流程 |
| `TO202606002` | 桂林山水甲天下4日游 | **处理中** | 报名确认 | 体验「导游主管提交报名+运营复核」 |
| `TO202606003` | 三亚亲子5日纯玩游 | **处理中** | 出团审核 | 体验「出团审核提交+复核」 |
| `TO202606004` | 北京故宫长城5日深度游 | **已关闭** | 出团审核 | 演示完整闭环、台账已沉淀 |

每张订单均已生成**原始记录**与**补录记录**，用于在详情页查看历史追溯分栏。

---

## 🧭 补正入口

补正 = 某阶段内容有遗漏/被退回时，重新编辑补录并追加一条"补录记录"。

| 阶段 | 入口位置 | 可操作角色 |
|------|----------|------------|
| 线路报价补正 | 订单详情页 → 第1段卡片 →「✏️ 补正报价」按钮 | 计调专员、导游主管 |
| 报名确认补正 | 订单详情页 → 第2段卡片 →「✏️ 补正确认」按钮 | 计调专员、导游主管 |
| 出团审核补正 | 订单详情页 → 第3段卡片 →「✏️ 补正审核」按钮 | 计调专员、导游主管 |

> 每次补正都会在**历史记录**里追加一条「🟠 补录/补正记录」，带失败/退回原因、来源、时间、提交人，可从详情回溯。

---

## 🧩 API 速览

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| POST | `/api/login` | 登录 | 公开 |
| GET  | `/api/users` | 用户列表 | 公开 |
| GET  | `/api/orders/` | 订单列表（支持 `status`/`stage`/`route_name`/`created_by`/`assigned_to` 查询） | 登录 |
| POST | `/api/orders/` | 创建订单（即创建线路报价） | 计调专员 |
| GET  | `/api/orders/{id}` | 订单详情（含三段嵌套） | 登录 |
| GET  | `/api/orders/{id}/records` | 历史追溯记录列表 | 登录 |
| POST | `/api/orders/assign` | 批量派发订单 | 运营负责人 |
| POST | `/api/orders/batch-advance` | 批量推进下一阶段 | 运营负责人 |
| POST | `/api/orders/{id}/exception` | 标记异常 | 运营/导游主管 |
| POST | `/api/orders/{id}/close` | 关闭订单 | 运营负责人 |
| POST | `/api/orders/quotation/update` | 补正线路报价 | 计调/导游主管 |
| POST | `/api/orders/quotation/verify` | 复核线路报价 | 运营负责人 |
| POST | `/api/orders/enrollment/submit` | 首次提交报名确认 | 导游主管 |
| POST | `/api/orders/enrollment/update` | 补正报名确认 | 计调/导游主管 |
| POST | `/api/orders/enrollment/verify` | 复核报名确认 | 运营负责人 |
| POST | `/api/orders/departure/submit` | 首次提交出团审核 | 导游主管 |
| POST | `/api/orders/departure/update` | 补正出团审核 | 计调/导游主管 |
| POST | `/api/orders/departure/verify` | 复核出团审核 | 运营负责人 |

鉴权方式：请求头携带 `X-User-ID`、`X-User-Role`、`X-Username`、`X-Real-Name`（前端登录后自动注入）。

---

## 🗄️ SQLite 数据表一览

| 表 | 用途 |
|----|------|
| `users` | 账号（id/username/password/role/real_name） |
| `travel_orders` | 订单主表 + 状态/阶段/派发/关闭 |
| `route_quotations` | 第1段：线路报价 + 核验状态 |
| `enrollment_confirms` | 第2段：报名确认 + 核验状态 |
| `departure_reviews` | 第3段：出团审核 + 核验状态 |
| `order_records` | 历史追溯记录（原始/补录 + 阶段 + 来源 + 提交人 + 失败原因） |

数据库文件：`backend/data/travel_agency.db`，如需重置：
```bash
rm backend/data/travel_agency.db
# 重启后端即自动重建并重新 seed
```

---

## 📘 使用指引（演示闭环流程）

1. **以 jizhang 登录** → 创建一张新的线路报价订单（订单进入「待派发」）
2. **切换为 wangyun** → 勾选订单 → 派发 → 批量推进（报价通过后进入报名确认）
3. **切换为 daoli** → 进入详情 → 提交报名确认
4. **切换为 wangyun** → 复核报名确认 → 批量推进进入出团审核
5. **切换为 daoli** → 提交出团审核
6. **切换为 wangyun** → 复核出团审核 → 关闭订单

过程中可随时尝试运营"不通过"退回补正 → 计调/导游主管在详情页点击补正 → 失败原因会沉淀到追溯记录。
