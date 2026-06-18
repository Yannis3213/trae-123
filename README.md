# 水务营业厅-月底集中处理抢修工单系统

💧 水务抢修工单全流程办理系统：**报漏报修 → 抢修派单 → 用户回访 → 复核归档**

---

## 📐 技术栈

| 层   | 技术                           | 端口  |
| ---- | ------------------------------ | ----- |
| 前端 | TanStack Start + Vite + React 18 + TS | 3002  |
| 后端 | Python 3.11 + FastAPI          | 8002  |
| 存储 | SQLite（本地文件，零依赖部署） | -     |
| 样式 | Tailwind CSS                   | -     |
| 状态 | Zustand + TanStack Query       | -     |

---

## 🧭 职责与状态流转

### 三种角色（队列按职责拆分）

| 角色           | 职责队列                                         | 对应页面                  |
| -------------- | ------------------------------------------------ | ------------------------- |
| **窗口人员**   | 录入报漏报修数据 → 抢修完成后用户回访 → 提交复核 | 草稿 / 抢修完成 / 退回队列 |
| **抄表主管**   | 派单责任人 / 班组 → 抢修过程管理 → 过程核对     | 待派单 / 已派单 / 抢修中 |
| **营业经理**   | 最终复核（证据齐全/流程合规/费用合理）→ 归档或退回 | 待复核 / 已归档 / 退回   |

### 状态流转

```
草稿 ──→ 待派单 ──→ 已派单 ──→ 抢修中 ──→ 抢修完成
  ↑                   ↓           ↑
  │                   └───────────┘
  │                      ↑
  │ （补正后重新提交）   │  ← 退回
  │                      │
已归档 ←── 待复核 ←── 回访完成
```

### 筛选条件中保留的关键状态
- **草稿** — 窗口人员录入补正入口
- **待复核** — 营业经理最终复核入口
- **已归档** — 办结、可审计查询

### 到期预警（区分三级）
| 级别   | 触发条件          | 责任人           | 样式  |
| ------ | ----------------- | ---------------- | ----- |
| 正常   | 距离截止 > 24 小时 | assigned_to_id    | 绿色  |
| 临期   | 距离截止 ≤ 24 小时 | assigned_to_id    | 黄色  |
| 逾期   | 已超过截止时间    | assigned_to_id    | 红色  |

节点超时直接落实到 `assigned_to_id` 责任人，列表 / 详情 / 工作台统计保持一致。

---

## 🚀 快速开始

### ① 启动后端（端口 8002）

```bash
cd backend
bash start.sh
```

该脚本会依次：
1. 创建虚拟环境 `venv/`
2. `pip install -r requirements.txt`
3. 初始化 SQLite `water_repair.db` 并 **执行 seed**
4. 启动 `uvicorn app.main:app --reload --port 8002`

如果只需要重建数据库：

```bash
cd backend
source venv/bin/activate
python seed.py
```

### ② 启动前端（端口 3002）

```bash
cd frontend
npm install
npm run dev
```

打开浏览器访问 **http://localhost:3002**

---

## 🔐 CORS 白名单 & API 基址 & 端口约定

### 端口约定（3002 / 8002）

| 服务     | 端口 | 配置文件                           |
| -------- | ---- | ---------------------------------- |
| 前端 dev | 3002 | `frontend/vite.config.ts`、`.env`  |
| 后端 dev | 8002 | `backend/app/config.py`、`start.sh` |

### 后端 CORS 配置（白名单）

- 代码位置：[`backend/app/config.py`](backend/app/config.py)
- 配置项：`BACKEND_PORT=8002`、`FRONTEND_URL=http://localhost:3002`
- 默认白名单：
  ```
  http://localhost:3002
  http://127.0.0.1:3002
  ```
如需修改，编辑 `backend/.env` 或直接改 `CORS_ORIGINS`。

### 前端 API 基址配置

- 代码位置：[`frontend/src/api/client.ts`](frontend/src/api/client.ts)
- 环境变量：[`frontend/.env`](frontend/.env) → `VITE_API_BASE=http://localhost:8002`
- 前端端口：`VITE_PORT=3002`

---

## 👤 演示账号（seed 内置，密码统一 `123456`）

对应 `seed.py` 中 `users_data` 列表，关键字段：`username` / `full_name` / `role` / `phone`。

| username     | full_name          | role         | phone        | 用途                       |
| ------------ | ------------------ | ------------ | ------------ | -------------------------- |
| `window01`   | 张小窗（窗口人员） | window_staff | 13800000001  | 录入报漏、做回访           |
| `window02`   | 赵服务（窗口人员） | window_staff | 13800000004  | 第二窗口，便于演示多创建人 |
| `meter01`    | 李抄表（抄表主管） | meter_supervisor | 13800000002 | 派单、抢修过程管理       |
| `manager01`  | 王营业（营业经理） | business_manager | 13800000003 | 复核 / 归档 / 退回       |

登录页已内置 **一键切换演示账号** 按钮。

---

## 🗂️ 四类演示数据（seed 生成）

对应 `seed.py` 中 `make_order()` 函数字段：`order_no` / `status` / `priority` / `deadline` / `user_name` / `leak_type` 等。

| 类别                             | 典型 status                          | 覆盖角色队列       |
| -------------------------------- | ------------------------------------ | ------------------ |
| **① 草稿 / 待派单**（入口数据） | `draft`、`pending_dispatch`          | 窗口人员           |
| **② 派单 / 抢修中**（过程核对） | `dispatched`、`repairing`            | 抄表主管           |
| **③ 回访 / 待复核**（跨阶段衔接）| `repair_completed`、`visit_completed`、`pending_review` | 多角色 |
| **④ 退回 / 已归档**（结果确认） | `returned`、`archived`               | 营业经理           |

seed 代码：[`backend/seed.py`](backend/seed.py)  
执行后控制台会打印：用户数、工单数、证据数、操作记录数。

---

## ❌ 四类失败样例

在批量处理和详情页的状态流转中，覆盖以下错误场景（对应 `seed.py` 中 `abnormal_reason`、`return_reason`、`deadline` 等字段）：

| 失败类型           | 错误标签 `error_type`      | 触发方式                                                              |
| ------------------ | -------------------------- | --------------------------------------------------------------------- |
| **缺材料**         | `missing_materials`        | 草稿 `user_phone=''` / `user_address=''`，提交派单或批量归档时触发 |
| **逾期**           | `overdue`                  | `deadline` 为负（已逾期 2~10 小时），红色高亮责任人 `assigned_to_id` |
| **退回**           | `returned`                 | 营业经理复核不通过，`return_reason` + `abnormal_reason`，窗口/抄表主管队列可见 |
| **并发冲突**       | `conflict`                 | 详情页使用 `X-Expected-Version` 头做 `version` 校验（HTTP 409），弹出冲突模态框 |

批量处理结果页会 **按错误类型分组** 统计，并提供跳转到对应工单详情的补正入口。

---

## 🔧 功能区（三功能区可编辑 + 可核验）

| 功能区       | 页面/组件                                   | 典型操作                                           |
| ------------ | ------------------------------------------- | -------------------------------------------------- |
| **报漏报修** | `RepairSection` / 新建工单页                | 来源、用户、位置、描述、异常原因                   |
| **抢修派单** | `DispatchSection`                           | 指派责任人、班组、材料、结果、费用                 |
| **用户回访** | `VisitSection`                              | 回访结果、满意度、备注                             |
| **复核归档** | `ReviewSection`（仅经理可见）               | 复核备注、通过归档、退回原因                       |

每个区域独立标记 **可编辑 / 核验区**，基于 `status × role` 判定，刷新或重新进入后：
- 列表、详情、统计、操作记录 **版本一致**（靠 `version` 字段 + `X-Expected-Version` 头）
- 操作记录、证据阶段、状态流转 **互不打架**

---

## 📦 项目结构

```
.
├── README.md                       # 本文件
├── backend/                        # Python 后端
│   ├── start.sh                    # 一键启动（依赖+seed+服务）
│   ├── seed.py                     # SQLite seed（演示账号+四类数据）
│   ├── requirements.txt
│   ├── .env.example
│   └── app/
│       ├── main.py                 # FastAPI 入口（端口 8002，CORS）
│       ├── config.py               # CORS 白名单 + 环境变量
│       ├── database.py             # SQLAlchemy + SQLite
│       ├── models.py               # 用户/工单/证据/操作记录 模型
│       ├── schemas.py              # Pydantic schema
│       ├── auth.py                 # JWT 认证 + 角色校验
│       ├── services.py             # 核心业务：状态流转、预警、批量、版本冲突
│       └── routers/
│           ├── auth.py             # /api/auth/*
│           ├── orders.py           # /api/orders/*（含 /batch /stats）
│           └── users.py            # /api/users
│
└── frontend/                       # TanStack Start + Vite 前端（SSR）
    ├── vite.config.ts              # Vite 配置（端口 3002，@tanstack/react-start/plugin/vite 插件，srcDirectory=app）
    ├── package.json
    ├── tsconfig.json               # include: app + src
    ├── tailwind.config.js
    ├── .env                        # VITE_API_BASE=http://localhost:8002, VITE_PORT=3002
    ├── app/                        # 应用入口（TanStack Start 约定目录）
    │   ├── router.tsx              # 路由工厂：getRouter() + Register 类型声明
    │   ├── client.tsx              # 客户端入口：hydrateRoot + RouterProvider
    │   ├── ssr.tsx                 # SSR 入口：createStartHandler + defaultStreamHandler
    │   ├── ssr-template.html       # SSR HTML 模板
    │   ├── routeTree.gen.ts        # 路由树（插件自动生成）
    │   └── routes/                 # 基于文件的路由
    │       ├── __root.tsx          # 根布局（HTML 文档 + HeadContent + Scripts + 侧边栏+顶栏）
    │       ├── login.tsx           # 登录页（含演示账号切换）
    │       ├── index.tsx         # 工作台（统计/预警/失败样例）
    │       ├── batch.tsx         # 批量处理（失败样例分组展示）
    │       └── orders/
    │           ├── index.tsx       # 工单列表（多筛选+队列拆分+复选）
    │           ├── create.tsx      # 新建工单（窗口人员）
    │           └── $id.tsx         # 详情页（三功能区可编辑/核验）
    └── src/                        # 共享代码（通过 ~/ 别名引用）
        ├── api/                    # API 客户端（VITE_API_BASE，导出所有 TS 类型）
        ├── store/                  # Zustand（auth）
        ├── hooks/                  # useRequireAuth
        ├── components/             # Sidebar / TopBar / Badges
        ├── utils/                  # 日期、cls
        ├── types/                  # 全局 TS 类型
        └── styles/globals.css      # Tailwind + 组件类
```

---

## 🔗 补正入口

失败样例不会被隐藏，而是提供明显的 **补正入口**：

| 失败类型     | 补正入口                                                   |
| ------------ | ---------------------------------------------------------- |
| 缺材料       | 批量结果分组中点击工单编号 → 详情页补正对应功能区          |
| 逾期         | 列表页红色高亮 → 详情页「抢修派单」区 → 标记逾期补录完成 |
| 退回         | 列表筛选「已退回」→ 窗口/抄表主管队列补正 → 重新提交      |
| 并发冲突     | 冲突模态框「加载最新版本」→ 重新编辑后提交                |

---

## ✅ 验收清单

- [x] 抢修工单不只有最终状态，按角色拆分为窗口人员、抄表主管、营业经理动作
- [x] 功能区（报漏报修、抢修派单、用户回访）均可改状态、证据、异常原因
- [x] 队列按职责拆分：窗口入口、抄表过程、经理结果
- [x] 筛选条件保留「草稿 / 待复核 / 已归档」
- [x] 列表支持责任人、优先级、截止时间、状态四维筛选
- [x] 详情页把三功能区字段放进「可编辑 / 核验区」
- [x] 围绕抢修工单串起筛选 → 办理 → 批量处理
- [x] 失败样例覆盖：缺材料、逾期、退回、并发冲突
- [x] 到期预警三档（正常 / 临期 / 逾期），超时落到责任人
- [x] 刷新后列表 / 详情 / 统计 / 操作记录一致
- [x] 技术栈：TanStack Start + Vite 前端 + FastAPI + SQLite 后端（本地）
- [x] README 说明：SQLite seed、演示账号、四类演示数据、补正入口
- [x] 端口约定：前端 3002、后端 8002
- [x] CORS 白名单 & API 基址同步填写
