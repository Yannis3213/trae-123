# 社区卫生服务中心 · 批量导入后校验签约服务单系统

> 家庭医生签约 / 服务计划 / 履约确认 三段证据全流程校验系统
>
> 前端 Fresh（Deno + Preact）· 后端 Node + Hono · 数据本地 SQLite

---

## 📋 功能概览

### 主流程（三段证据联动）

```
导诊护士录入/批量导入
        ↓
  ┌─────────────┐
  │ 1️⃣ 家庭医生签约 │  ← 签约表扫描件 / 电子签名
  └─────────────┘
        ↓  提交
  ┌─────────────┐
  │ 2️⃣ 服务计划   │  ← 个性化服务方案（慢病管理/上门频次等）
  └─────────────┘
        ↓  全科医生审核办理
  ┌─────────────┐
  │ 3️⃣ 履约确认   │  ← 每次履约记录/居民确认
  └─────────────┘
        ↓  医务科主任复核
    签约服务单完成归档
```

### 角色队列

| 角色 | 账号 | 可见队列 | 操作权限 |
|------|------|----------|----------|
| 导诊护士 | `nurse01` | 待提交 / 已退回 / 重新提交 | 录入、批量导入、补正、提交、批量提交 |
| 全科医生 | `doctor01` | 医生处理中 / 重新提交 | 审核三段证据、标记冲突、上传履约确认、退回 |
| 医务科主任 | `director01` | 医生已审核 / 主任复核中 | 复核、通过/退回、解除证据冲突、批量标记逾期 |

### 状态流转

```
pending_submit(待提交)
    └─提交→ doctor_processing(医生处理中)
                 ├─退回→ returned(已退回) ─补正─┐
                 └─审核→ doctor_approved(医生已审核) ──┐
   resubmitted(重新提交) ←──重新提交──┘                   │
        └───────重新进入医生队列───────────────────────┘
                                                       ↓
                                          director_reviewing(主任复核中)
                                               ├─退回→ returned
                                               └─通过→ director_approved → completed(已完成)

⚠️ 异常状态：overdue(逾期) / has_evidence_conflict(证据冲突)
```

---

## 🚀 启动指南

### 0. 环境要求

- **Node.js ≥ 20**（后端）
- **Deno ≥ 1.40**（前端 Fresh 框架）：<https://deno.land/#installation>
  - macOS 安装：`brew install deno` 或 `curl -fsSL https://deno.land/install.sh | sh`

### 1. 后端（端口 8010）

```bash
cd backend

# 安装依赖
npm install
# 如遇 better-sqlite3 编译失败，可单独安装最新版：
#   npm install better-sqlite3@latest

# 🔴 初始化数据库（首次运行必须执行！会创建演示数据）
npm run init-db

# 启动后端服务（监听 0.0.0.0:8010）
npm run start
# 或开发模式（文件变更自动重启）：npm run dev
```

**健康检查**：访问 http://localhost:8010/api/health 返回 `{"status":"ok"}`

### 2. 前端（端口 3010）

新开一个终端窗口：

```bash
cd frontend

# 🔴 首次启动会自动下载 Fresh 及 Preact 依赖（Deno 原生缓存）
# 启动开发服务器（端口固定 3010）
deno task start
```

**访问地址**：http://localhost:3010

> 前端通过 CORS 请求后端 `http://localhost:8010/api`，前后端端口配套配置已完成。

---

## 👤 演示账号

密码统一为：**`123456`**

| 账号 | 姓名 | 角色 | 典型场景 |
|------|------|------|----------|
| `nurse01` | 导诊护士-王芳 | 导诊护士 | 提交签约单、处理退回补正 |
| `nurse02` | 导诊护士-李静 | 导诊护士 | 社区网格/家庭病床批量导入 |
| `doctor01` | 全科医生-张伟 | 全科医生 | 审核慢病人群签约 |
| `doctor02` | 全科医生-刘敏 | 全科医生 | 审核居家养老/家庭病床 |
| `director01` | 医务科主任-陈刚 | 医务科主任 | 最终复核、异常处理 |

> 💡 登录页有「快速选择演示账号」按钮，一键切换角色体验。

---

## 📊 演示数据场景说明

系统初始化后共 **16 条签约服务单**，覆盖以下业务场景：

### 按筛选状态组织

| 筛选条件 | 单号示例 | 说明 |
|----------|----------|------|
| 📝 **待提交** | QD20260610001、QD20260610005、QD20260612001、QD20260612005、QD20260614001 | 新录入待提交护士队列 |
| ↩️ **已退回** | QD20260610002、QD20260612003、QD20260614003 | 医生/主任退回，护士可补正 |
| 🔄 **重新提交** | QD20260610003、QD20260612002 | 补正后重新提交，等待医生处理 |
| ⚕️ 医生待审 | 处理中/重新提交队列 | 全科医生端可见 |
| 🎖️ 主任复核 | QD20260610004、QD20260612004、QD20260614004 | 主任端可见 |
| ✅ 已完成 | QD20260610007、QD20260614002 | 全流程走完归档 |

### 典型异常场景

| 异常类型 | 单号 | 详情入口可见 |
|----------|------|--------------|
| ❌ **缺证据** | QD20260610006、QD20260612001 | 服务计划从未上传 / 网格员反馈未找到纸质件 |
| ⏰ **逾期** | QD20260610006 | 超过 7 个工作日未处理，系统自动标记 |
| ↩️ **退回补正** | QD20260610002、QD20260610003 | 签约日期空白、服务频次不匹配、中医辨证缺失等 |
| ⚠️ **状态冲突** | QD20260610005、QD20260614004 | 签约日期 vs 服务计划起始日矛盾；签约笔迹 vs 履约签名不一致 |
| 🔁 **重复回填** | QD20260612005 | 线下台账记录重复检测到 5 月已签同套餐 |
| 📝 **多轮补正** | QD20260610003、QD20260612002 | 详情页【操作日志】完整追溯每轮修改 |

---

## 💾 数据库设计（SQLite）

数据库文件位置：`backend/data/chc-sign.db`

### 核心表

| 表名 | 用途 | 关键字段 |
|------|------|----------|
| `users` | 账号 | `role` ∈ nurse/doctor/director |
| `batches` | 批次 | `batch_no`、`source`、`import_time` |
| `sign_orders` | 签约服务单（主表） | `status`、`queue_status`、`is_overdue`、`has_evidence_conflict` |
| `evidences` | **三段证据** | `evidence_type` ∈ sign/service_plan/fulfillment, `status` |
| `operation_logs` | **操作回溯** | 补正/退回/办理/复核/异常的完整流水 |
| `offline_ledgers` | **线下台账** | original_content / diff_content / is_duplicate / 拦截标记 |
| `exceptions` | **异常管理** | 6 种异常类型 + 严重程度 + 处理状态 |

### 重置数据

```bash
cd backend
rm -f data/chc-sign.db*   # 删除旧库
npm run init-db           # 重新生成含演示数据的新库
```

---

## 🔧 常见异常 FAQ

### Q1: 启动后端报 `Cannot find module 'better-sqlite3'`
A: 重新执行 `cd backend && npm install`。若 Node v26 编译失败，执行：
```bash
npm install better-sqlite3@latest
```

### Q2: 前端访问白屏或网络请求失败
A: 确认：
- 后端在 8010 端口运行：`curl http://localhost:8010/api/health`
- 前端在 3010 端口（CORS 配置只放行 3010）
- Deno 网络权限：Fresh 开发模式默认 `-A`（全权限）

### Q3: 数据看不到列表 / 列表为空
A: 先执行 `npm run init-db` 初始化演示数据，刷新前端页面。

### Q4: 切换角色后队列没变？
A: 不同角色看到的队列：
- **护士**：待提交、已退回（可补正再提交）
- **医生**：重新提交、医生处理中（可审核退回）
- **主任**：医生已审核、主任复核中（可通过/退回）

### Q5: 证据冲突如何解除？
A: 医务科主任账号：
- 批量操作栏 → 解除证据冲突
- 或详情页【异常记录】Tab → 单条处理

### Q6: 逾期是怎么产生的？
A: 系统超时未处理自动标记；主任也可【批量标记逾期】。逾期后进入异常队列，可处理异常后恢复流转。

### Q7: Fresh 首次启动慢？
A: Deno 首次会拉取 Fresh / Preact CDN 资源，后续启动秒级完成。

### Q8: 线下台账和原文有什么区别？
A: 线下台账不只是存储原文快照，还额外记录：
- 批次号、来源渠道（手工/网格/病床）
- 差异对比内容：`原字段→修正后字段`
- 重复回填检测：原单号链接
- 拦截记录：触发拦截的具体规则

---

## 🔌 API 速查

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/auth/login` | 登录 |
| GET | `/api/orders?role=nurse&filter_type=pending_submit` | 角色队列列表（支持 keyword/batch_id/page） |
| GET | `/api/orders/stats?role=nurse` | 顶部卡片统计 |
| GET | `/api/orders/:id` | 详情（含证据/日志/台账/异常） |
| POST | `/api/orders` | 录入签约单（护士） |
| POST | `/api/orders/:id/submit` | 护士提交 |
| POST | `/api/orders/:id/correct` | 护士补正（不改变状态） |
| POST | `/api/orders/:id/doctor-process` | 全科医生审核（含证据校验/冲突标记） |
| POST | `/api/orders/:id/director-review` | 主任复核（{action: approve/reject}） |
| POST | `/api/orders/:id/return` | 医生/主任退回 |
| POST | `/api/orders/batch` | 批量：submit / mark_overdue / resolve_conflict / export |
| POST | `/api/evidences/:id` | 更新单条证据 |
| POST | `/api/exceptions/:id/resolve` | 异常标记已解决 |

---

## 📂 目录结构

```
trae-123-10/
├── backend/                  # Node + Hono
│   ├── package.json
│   ├── data/
│   │   └── chc-sign.db       # SQLite 数据文件（init-db 后生成）
│   └── src/
│       ├── db.js             # 数据库连接
│       ├── initDb.js         # 建表 + 演示数据脚本
│       └── index.js          # Hono 全部 API + CORS
├── frontend/                 # Deno + Fresh
│   ├── deno.json             # Deno 配置（端口 3010）
│   ├── dev.ts                # Fresh 开发入口
│   ├── main.ts               # 生产入口
│   ├── fresh.config.ts
│   ├── static/
│   │   └── styles.css        # 全局样式
│   ├── utils/
│   │   └── api.ts            # 前端请求封装 + 常量
│   ├── islands/              # 客户端交互组件
│   │   ├── LoginIsland.tsx
│   │   ├── LayoutIsland.tsx
│   │   ├── OrdersListIsland.tsx   # 列表（筛选/批量/角色视图）
│   │   └── DetailIsland.tsx       # 详情（三段证据/补正办理复核/异常）
│   └── routes/               # 服务端路由
│       ├── _app.tsx
│       ├── login.tsx
│       ├── index.tsx              # 列表页
│       └── orders/
│           └── [id].tsx           # 详情页
└── README.md                 # 本文档
```

---

## ✅ 快速验证清单

1. ✅ 后端启动：`cd backend && npm run init-db && npm run start` → 8010
2. ✅ 前端启动：`cd frontend && deno task start` → 3010
3. ✅ 登录：用 nurse01 / 123456 登录，看到【待提交/已退回】队列
4. ✅ 列表：顶部统计卡片点击切换筛选、搜索、批次过滤、多选批量操作
5. ✅ 详情：打开任意单号 → Tab 切换【三段证据】【异常记录】【操作日志】【线下台账】
6. ✅ 角色联动：切到 doctor01 处理，切到 director01 复核通过
7. ✅ 状态流转：完成后单号状态变为【已完成】，操作日志形成完整时间线
8. ✅ 异常场景：打开 QD20260610006（逾期缺证据）、QD20260614004（证据冲突）验证异常处理流程
