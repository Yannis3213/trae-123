# 财务共享中心 - 月底集中处理预算调整单系统

一套用于月底集中处理预算调整单的演示系统，涵盖**预算调整**、**部门确认**、**预算调整单登记**三大处理节点，支持批量推进、审计轨迹追溯、到期预警、退回补正全流程管理。

---

## 一、技术栈

| 层 | 技术 | 端口 |
|----|------|------|
| 前端 | Next.js 14 (App Router) + React 18 + TypeScript + TailwindCSS | **3002** |
| 后端 | Rust + Actix Web 4 + SQLx (SQLite) | **8002** |
| 数据库 | SQLite（文件型，项目内自动创建 `data.db`） | - |
| 认证 | JWT (Bearer Token, HS256) | - |
| 接口代理 | Next.js rewrites，`/api/*` → `http://localhost:8002/api/*` | 同端口 3002 |
| CORS | 后端仅允许 `http://localhost:3002` 跨域访问 | - |

> **接口请求与 CORS 统一说明**：前端请求统一走 `/api`（即同端口 3002），经 Next.js rewrites 代理至后端 8002，避免浏览器端直接跨域；后端同时保留 CORS 白名单 `http://localhost:3002` 作为兜底。

---

## 二、启动命令

### 2.1 后端 (Rust)
```bash
cd backend
cargo run          # 首次运行会自动建表 + SQLite seed
# 监听地址: http://0.0.0.0:8002
# 健康检查:  curl http://localhost:8002/health
```

首次启动自动完成三件事：
1. 初始化 SQLite 连接池（文件路径 `backend/data.db`）
2. 自动创建 `users / budget_adjustments / audit_trails / attachments` 四张表
3. **SQLite Seed**：若 `users` 表为空，自动写入 4 个演示账号 + 12 条预算调整单（详见第三节、第四节）

---

### 2.2 前端 (Next.js)
```bash
cd frontend
npm install        # 首次需安装依赖
npm run dev        # 绑定端口 3002
# 访问地址: http://localhost:3002
```

生产构建：
```bash
cd frontend
npm run build
npm start          # 同样绑定 3002
```

---

## 三、SQLite Seed 与演示账号

### 3.1 演示账号（密码统一 `123456`）

| 用户名 | 角色标识 | 中文角色 | 姓名 | 所属部门 | 主要权限 |
|--------|----------|----------|------|----------|----------|
| `adjuster01` | `budget_adjuster` | 预算调整员 | 张三 | 财务处 | 处理"待预算调整"单据，填写调整意见/证据/异常原因 |
| `confirmer01` | `dept_confirmer` | 部门确认人 | 李四 | 科研处 | 处理"待部门确认"单据，填写部门确认意见/证据/异常原因 |
| `registrar01` | `registrar` | 登记员 | 王五 | 党政办 | 处理"待登记"单据，填写登记意见/证据/异常原因 |
| `admin` | `admin` | 管理员 | 管理员 | 信息中心 | 全部权限 + 最终审批生效（registered → approved） |

> **切换角色**：登录后顶栏"**角色切换**"下拉可在四种角色间切换，用于演示不同处理视角。

### 3.2 Seed 数据结构
- 4 个用户写入 `users` 表（bcrypt 哈希密码）
- 12 条预算调整单写入 `budget_adjustments` 表，覆盖全部状态与预警类型
- 单据号规则：`BA` + 年份 + 4 位流水号（如 `BA20260001`）

---

## 四、四类演示数据说明

系统 Seed 预置四类典型场景数据，可直接演示各功能链路：

### 🔘 类别一：正常流程（`warning_status = normal`）
到期日距今 ≥ 3 天，流程按节点推进。

| 单据号 | 当前状态 | 说明 |
|--------|----------|------|
| BA20260006 | `approved`（审批生效） | 全流程走完的已完成单据，查看审计轨迹最佳示例 |
| BA20260001 | `registered`（已登记待审批） | 管理员视角可演示「审批生效」 |
| BA20260008 | `registered` | 同上，可批量审批 |
| BA20260004 | `submitted_pending_adjust`（待预算调整） | 预算调整员视角演示「预算调整」处理 |
| BA20260011 | `submitted_pending_adjust` | 同上，可批量调整 |
| BA20260010 | `draft`（草稿） | 演示「提交」操作 |

### ⚠️ 类别二：临期预警（`warning_status = expiring_soon`）
到期日距今 ≤ 3 天，列表显示**橙色**预警徽标，详情页顶部显示"临期提醒"。

| 单据号 | 当前状态 | 到期日 | 责任人节点 |
|--------|----------|--------|------------|
| BA20260002 | `dept_confirmed_pending_register`（待登记） | 3 天内 | 登记员 王五 |
| BA20260003 | `adjusted_pending_dept`（待部门确认） | 1 天内 | 部门确认人 李四 |
| BA20260009 | `adjusted_pending_dept` | 2 天内 | 部门确认人 李四 |

### ❌ 类别三：逾期（`warning_status = overdue`）
到期日已过，列表显示**红色**逾期徽标，详情页顶部醒目显示"已逾期"。

| 单据号 | 当前状态 | 到期日 | 超时责任人 |
|--------|----------|--------|------------|
| BA20260005 | `overdue` | 已过 3 天 | 调整员→确认人链路 |
| BA20260012 | `overdue` | 已过 10 天 | 调整员 张三 |

> **节点超时落到责任人**：详情页"处理人信息"区域展示每个节点的处理人、处理时间、停留时长，并对超时节点做红字标注。

### 🔧 类别四：待补正（`status = rejected`）
被前序节点退回、带异常原因的单据。

| 单据号 | 退回节点 | 异常原因 | 补正入口 |
|--------|----------|----------|----------|
| BA20260007 | 部门确认（dept_exception 有值） | "材料不充分，退回补正"+ 需补充设备故障记录和维修报价明细 | 详情页 → **「退回补正」醒目卡片** → 点击「发起补正」 → 弹窗选择回到哪个节点 |

---

## 五、核心功能与交互

### 5.1 三大处理功能区（均可改状态、证据、异常原因）
详情页按处理顺序排列三个 **ProcessPanel** 处理面板：

| 功能区 | 触发状态 | 操作角色 | 写入字段 | 状态流转（通过 → 退回） |
|--------|----------|----------|----------|------------------------|
| **① 预算调整** | `submitted_pending_adjust` | adjuster01 / admin | `adjust_opinion`、`adjust_evidence`、`adjust_exception` | `adjusted_pending_dept` → `rejected` |
| **② 部门确认** | `adjusted_pending_dept` | confirmer01 / admin | `dept_opinion`、`dept_evidence`、`dept_exception` | `dept_confirmed_pending_register` → `rejected` |
| **③ 预算调整单登记** | `dept_confirmed_pending_register` | registrar01 / admin | `register_opinion`、`register_evidence`、`register_exception` | `registered` → `rejected` |

每个面板都支持：
- **查看上一处理人的意见 / 附件 / 审计备注**（只读区）
- **操作表单**（当前节点轮到你处理时）：意见（必填）、证据链接、异常原因（退回时必填）、通过 / 退回 双按钮
- 状态变更**直接回写到预算调整单本身**（对应 `adjust_* / dept_* / register_*` 字段 + `status`），并同步写入 `audit_trails`

### 5.2 列表筛选与批量推进
- **筛选**：状态多选、部门下拉、关键词（搜单据号/标题/部门）、到期预警状态
- **批量操作**：列表多选 → 顶栏出现批量操作条 → 选择动作（批量调整/批量确认/批量登记/批量审批/批量提交）→ 弹出 `BatchActionModal` → 填写意见 → 执行
- **失败原因落到具体单据**：批量返回结构 `{ success_count, failed: [{id, doc_no, reason}] }`，失败项会在弹窗中逐条列出，并写入该单据的审计轨迹

### 5.3 审计轨迹（时间线）
- 位置：详情页底部「审计轨迹」时间线
- 持久化来源：100% 以 `audit_trails` 表为准
- 每条轨迹字段：操作人、角色、动作（含 `from_status → to_status` 流转）、备注、证据链接、操作时间
- 所有写操作（创建/提交/调整/确认/登记/审批/退回/补正/批量失败）**均自动写入审计轨迹**

### 5.4 附件管理
- 位置：详情页「附件」区域
- 支持：上传（填写文件名/URL/类型）、删除
- 持久化：`attachments` 表，与 `budget_adjustments` 关联
- 轨迹：新增/删除附件同样写入审计轨迹

### 5.5 补正入口（四类待补正数据演示）
当 `status = rejected` 时，详情页顶部出现**红色醒目补正条**：
1. 列示所有节点的异常原因（哪个节点退回的、原因是什么）
2. 点击「发起补正」→ 弹出 `CorrectModal`
3. 选择回到哪个节点：
   - `resubmit` → 回到 `submitted_pending_adjust`（从头走）
   - `adjust` → 回到 `adjusted_pending_dept`（重新走部门确认）
   - `dept` → 回到 `dept_confirmed_pending_register`（重新走登记）
4. 提交后清除对应节点的 `*_exception` 字段，写入审计轨迹

### 5.6 统计看板
- 位置：`/dashboard/stats` 或仪表盘顶部卡片
- 数据来源：**不另算一套**，全部基于 `budget_adjustments` 实表 + `audit_trails` 本月轨迹
- 维度：
  - 各 `status` 数量
  - 各 `warning_status`（normal / expiring_soon / overdue）数量
  - 各部门数量
  - 本月处理量（基于审计轨迹 `created_at` 当月筛选）

### 5.7 到期预警
- 自动计算逻辑（后端 `/api/docs` 列表实时返回）：
  - `due_date == null` → `normal`
  - `due_date < today` → `overdue`
  - `due_date - today ≤ 3天` → `expiring_soon`
  - 否则 → `normal`
- 列表中 `WarningBadge` 三档颜色：绿 / 橙 / 红
- 筛选条支持「仅看临期」「仅看逾期」

---

## 六、状态机全图

```
          [创建草稿]
              │
              ▼
         draft (草稿) ──提交──► submitted_pending_adjust (待预算调整)
                                      │
                          ┌───────────┴───────────┐
                          ▼ 预算调整通过          ▼ 预算调整退回(写adjust_exception)
              adjusted_pending_dept (待部门确认)   rejected (被退回)
                          │                                 │
              ┌───────────┴───────────┐                     │ 发起补正(correct)
              ▼ 部门确认通过          ▼ 部门确认退回        ▼
  dept_confirmed_pending_register     rejected  ◄──────────┘
  (待登记)                              │
              │                         │
  ┌───────────┴───────────┐             │
  ▼ 登记通过             ▼ 登记退回     │
  registered (已登记)   rejected        │
        │                               │
        ▼ admin审批生效                 │
     approved (审批生效)                │
        │                               │
        ▼ (逾期未推进)                  │
     overdue (逾期)  ◄──────────────────┘
```

---

## 七、项目结构

```
.
├── backend/
│   ├── Cargo.toml
│   ├── .env                    # DATABASE_URL=sqlite:data.db?mode=rwc
│   ├── data.db                 # 首次运行自动创建（已加入.gitignore）
│   └── src/
│       ├── main.rs             # Actix入口，绑定0.0.0.0:8002
│       ├── lib.rs
│       ├── db/
│       │   ├── mod.rs          # SQLite连接池
│       │   ├── schema.rs       # 模型定义 + 建表SQL
│       │   └── seed.rs         # 演示账号 + 12张单据 seed
│       ├── models/mod.rs       # 请求/响应 DTO
│       └── handlers/mod.rs     # 20个API处理器
│
└── frontend/
    ├── package.json            # dev/start 均 -p 3002
    ├── next.config.js          # rewrites /api/* → :8002/api/*
    ├── tsconfig.json
    ├── tailwind.config.js
    └── app/
    │   ├── layout.tsx          # 挂载 AuthProvider + RoleProvider
    │   ├── page.tsx
    │   ├── login/page.tsx
    │   └── dashboard/
    │       ├── layout.tsx      # 主布局（导航 + 角色切换 + 退出）
    │       ├── page.tsx        # 仪表盘：统计卡 + 快捷入口 + 最近单据
    │       ├── stats/page.tsx  # 统计分析
    │       └── docs/
    │           ├── page.tsx           # 列表：筛选 + 批量 + 分页
    │           └── [id]/page.tsx      # 详情：三大处理区 + 补正 + 附件 + 轨迹
    ├── lib/
    │   ├── api.ts              # axios封装，baseURL=/api 走代理
    │   ├── types.ts
    │   ├── utils.ts            # 中文映射/金额日期格式化/预警计算
    │   ├── auth-context.tsx
    │   └── role-context.tsx
    └── components/             # StatusBadge/WarningBadge/ProcessPanel/DocTable/AuditTimeline 等10个组件
```

---

## 八、演示流程速查

| 场景 | 操作步骤 |
|------|----------|
| **演示预算调整** | 登录 `adjuster01` → 仪表盘「待预算调整」卡片 → 进入 BA20260004 → 在①预算调整区填意见 → 通过 → 查看状态变更 + 审计轨迹 |
| **演示部门确认** | 顶栏切 `dept_confirmer` → 打开 BA20260003 → 在②部门确认区填证据 → 通过 |
| **演示登记处理** | 切 `registrar01` → 打开 BA20260002 → 在③登记区填凭证 → 通过 |
| **演示审批生效** | 切 `admin` → 打开 BA20260001 → 「审批生效」区点击审批 |
| **演示退回补正** | 调整员处理 BA20260004 选「退回」并填异常 → 状态变 rejected → 详情页顶出现补正条 → 发起补正选择回到 adjust |
| **演示批量推进** | 切 `adjuster01` → 单据列表勾选 BA20260004 + BA20260011 → 顶栏点「批量调整」→ 填统一意见 → 查看成功/失败明细 |
| **演示临期/逾期** | 列表筛选条「预警」选「临期」→ 看橙标；选「逾期」→ 看红标 → 点进详情看超时责任人标注 |
| **演示审计轨迹** | 打开 BA20260006 → 底部时间线查看从创建到审批生效的完整链路 |

---

## 九、常见问题

**Q: 删除 `data.db` 后如何重新 Seed？**
A: 删除 `backend/data.db` → 重新 `cargo run` → 首次启动检测到空表自动执行 seed。

**Q: 前端 3002 访问 `/api/*` 返回 500/502？**
A: 请先确认后端 8002 已启动（`curl http://localhost:8002/health` 返回 OK）。

**Q: 演示账号登录失败？**
A: 检查后端启动日志是否有 `seed` 成功输出，或删除 `data.db` 重启后端重新 seed。
