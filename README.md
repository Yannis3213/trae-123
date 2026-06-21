# 口腔连锁门诊-历史记录追溯治疗计划单系统

基于 **Solid.js + Vite**（前端，端口 3004）和 **Python Litestar + SQLite**（后端，端口 8004）的口腔连锁门诊治疗计划单追溯系统。
治疗计划与复诊提醒之间的链路打通，支持历史记录完整追溯（原始/补录分栏、审计轨迹、异常原因）。

---

## 🎯 核心角色与分工

| 角色 | 权限 | 操作范围 |
|------|------|----------|
| 前台顾问（reception） | 创建 + 补正 | 新建治疗计划单；当状态为「退回补正」时可补正并流转回「待接单」 |
| 口腔医生（doctor） | 处理 | 接单为「已接单」；处理流转至「验收通过/缺料/超时/退回补正」 |
| 门店院长（director） | 复核 | 复核按钮点击时校验①口腔医生是否已处理、②院长权限；通过则「验收通过」，不通过则退回补正并记录异常 |

> 复核校验失败时**停止原队列**，异常原因同步写入 SQLite `exception_reasons` 表，并通过接口返回给页面实时展示。

---

## 🔑 演示账号

启动后端后 SQLite seed 会自动初始化以下账号（密码均为 `123456`）：

| 账号 | 角色 | 姓名 | 门店 |
|------|------|------|------|
| `reception01` | 前台顾问 | 李前台 | 中心门店 |
| `doctor01` | 口腔医生 | 王医生 | 中心门店 |
| `director01` | 门店院长 | 张院长 | 中心门店 |

---

## 📋 四类演示数据（seed 自动写入）

| 计划编号 | 患者 | 场景 | 当前状态 | 说明 |
|----------|------|------|----------|------|
| `TP-2026-0001` | 陈顺利 | ✅ **顺利** | 验收通过 | 完整链路：创建→待接单→已接单→验收通过 |
| `TP-2026-0002` | 刘缺料 | 📦 **缺料** | 缺料 | 材料不足触发异常原因，等待补货后可流转回「已接单」 |
| `TP-2026-0003` | 赵超时 | ⏰ **超时** | 超时 | 患者超时未到，触发异常原因 |
| `TP-2026-0004` | 周补正 | ↩️ **退回补正** | 退回补正 | 前台可在此单详情页点击「✎ 前台补正」按钮进行补正 |
| `TP-2026-0005` | 孙冲突 | ⚠️ **状态冲突** | 状态冲突 | 演示异常场景下的队列停止与异常原因追溯 |

---

## 🚀 本地启动命令

### 1. 启动后端（端口 8004）

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python run.py
```

- 启动后自动创建 `backend/app/data/clinic.db` 并执行 seed（仅首次）。
- 清除数据后重新 seed：删除 `backend/app/data/clinic.db`，重启后端即可。

### 2. 启动前端（端口 3004）

```bash
cd frontend
npm install        # 或 pnpm install / yarn
npm run dev
```

浏览器访问 <http://localhost:3004>

---

## 🔌 CORS 白名单

后端已配置允许前端跨域请求（见 [backend/app/main.py](backend/app/main.py)）：

```
http://localhost:3004
http://127.0.0.1:3004
```

> 生产环境请移除 `*` 的 allow-headers，收紧白名单。

---

## 🌐 接口地址总览

基础地址：`http://localhost:8004/api`（前端已通过 Vite 代理到 `/api`）

| 方法 | 路径 | 权限 | 说明 |
|------|------|------|------|
| POST | `/auth/login` | 公开 | 登录，返回 `{ token, user }` |
| GET  | `/auth/me`    | 登录 | 获取当前用户 |
| GET  | `/plans/`     | 登录 | 列表（可选 `?status=待接单` 过滤） |
| GET  | `/plans/{id}` | 登录 | 详情（含原始/补录记录、审计轨迹、异常原因） |
| POST | `/plans/`     | 前台顾问 | 创建治疗计划单 |
| POST | `/plans/{id}/correct` | 前台顾问 | 补正（仅当状态=退回补正），填写补正原因 |
| POST | `/plans/{id}/process` | 口腔医生 | 处理流转，缺料/超时必须附 `exception_reason` |
| POST | `/plans/{id}/review`  | 门店院长 | 复核（校验医生已处理 + 院长权限），通过→验收通过；不通过→退回补正+记录异常 |

- OpenAPI 文档（启动后端后访问）：<http://localhost:8004/api/docs>
- 所有接口请求需携带 `Authorization: Bearer <token>`

---

## 🗂️ SQLite 数据表结构

| 表名 | 用途 | 关键字段 |
|------|------|----------|
| `users` | 账号（3角色） | username, password, name, role, store |
| `treatment_plans` | 治疗计划单主表 | plan_no, patient_*, diagnosis, treatment_content, estimated_fee, **status**, current_handler_role, doctor_processed |
| `original_records` | 原始记录分栏 | plan_id, field_name, old_value, new_value, source, submitted_by, submitted_at |
| `supplementary_records` | **补录记录分栏** | plan_id, field_name, old_value, new_value, source, **correction_reason**, submitted_by, submitted_at |
| `audit_trail` | 审计轨迹（处理顺序） | plan_id, from_status, to_status, audit_remark, action_role, action_by, action_at |
| `exception_reasons` | 异常原因追溯 | plan_id, reason, status, raised_by, raised_at |

> 每张记录表均包含 **来源(source)、时间、提交人** 三要素，详情页分栏展示。

---

## 🔁 状态流转规则（前后端校验口径一致）

```
待接单 ──▶ 已接单 / 退回补正
  ▲          │
  │          ├─▶ 验收通过
  │          ├─▶ 缺料 ──┐
  │          ├─▶ 超时 ──┤
  │          └─▶ 退回补正│
  │                     │
  └──── 补正后返回 ─────┘
```

- 状态冲突时抛出 `409`，异常原因写入 `exception_reasons` 表并在详情页高亮展示。
- 院长复核时若 `doctor_processed != 1`，立即停止流程并记录异常。

---

## 📍 补正入口位置

登录前台顾问账号 → 治疗计划单列表 → 打开「退回补正」状态的单据（如 TP-2026-0004 周补正）→ 详情页工具栏的 **✎ 前台补正** 按钮 → 填写补正原因和字段 → 提交后自动流转回「待接单」，同时写入 `supplementary_records` 表。

---

## 📦 目录结构

```
trae-123-4/
├── backend/
│   ├── requirements.txt
│   ├── run.py
│   └── app/
│       ├── __init__.py      # on_startup: init_db + seed_db
│       ├── main.py          # Litestar app + CORS + 异常处理
│       ├── db.py            # SQLite 连接与事务
│       ├── models.py        # 建表 SQL + seed 数据
│       ├── schemas.py       # Pydantic 模型 + 状态机常量
│       ├── auth.py          # Token 认证
│       ├── dependencies.py  # 角色守卫 + 当前用户注入
│       ├── controllers.py   # AuthController / PlanController
│       ├── services.py      # 业务逻辑（创建/补正/处理/复核）
│       └── data/
│           └── clinic.db    # 启动后自动生成
├── frontend/
│   ├── package.json
│   ├── vite.config.ts       # 端口 3004 + /api 代理
│   ├── tsconfig.json
│   ├── index.html
│   └── src/
│       ├── index.tsx        # 入口 + 路由
│       ├── App.tsx          # 布局（导航+用户信息）
│       ├── api.ts           # fetch 封装 + 类型定义
│       ├── store.ts         # 全局 auth store
│       ├── styles.css       # 全局样式
│       └── pages/
│           ├── Login.tsx
│           ├── PlanList.tsx
│           ├── CreatePlan.tsx
│           └── PlanDetail.tsx   # 原始/补录分栏 + 审计/异常 Tab + 角色操作按钮
└── README.md
```

---

## ✅ 典型演示流程

1. **前台顾问** `reception01` 登录 → 新建治疗计划单（状态自动设为「待接单」，写入 `original_records`）。
2. **口腔医生** `doctor01` 登录 → 列表筛选「待接单」→ 进入详情 → 点击「⚙ 医生处理」→ 选择「已接单」。
3. 医生再次处理 → 选择「验收通过」（或模拟异常：选「缺料」并填写异常原因）。
4. **门店院长** `director01` 登录 → 打开「已接单」的单据 → 点击「✓ 院长复核」→ 验收通过（若跳过医生处理直接复核，会触发 409 异常并停止队列）。
5. 在详情页切到「原始记录 / 补录记录 / 审计轨迹」Tab，完整追溯每一步的来源、时间、提交人和变更差异。
