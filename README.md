# 高校实验室-月底集中处理仪器借用单系统

## 系统概述

面向高校实验室月底集中办理场景的仪器借用单流程系统。

- **技术栈**：Qwik City (前端) + Node/Express (后端) + SQLite (本地数据库)
- **架构设计**：三角色审批流 + 四阶段证据链 + 后端强校验（非单纯前端按钮隐藏）
- **端口约定**：前端 `31010`，后端 `51010`（CORS 白名单、Vite 代理、启动脚本均统一此配置）

---

## 📦 环境要求

- Node.js ≥ 18
- npm ≥ 9

---

## 🚀 快速启动

### 第一步：启动后端 (51010)

```bash
cd backend
npm install
npm run init-db    # 仅首次执行：初始化 SQLite 数据库并插入演示数据
npm start          # 启动服务，监听 http://localhost:51010
```

启动后终端会打印：
```
🚀 后端服务已启动: http://localhost:51010
🌐 前端白名单: http://localhost:31010
💾 数据库文件: backend/data/lab-borrow.db
```

### 第二步：启动前端 (31010)

```bash
# 新开一个终端窗口
cd frontend
npm install
npm start          # 启动后自动打开 http://localhost:31010
```

### 第三步：登录演示账号

系统预置 3 类岗位角色，密码均为 `123456`。登录页提供快速切换按钮。

| 角色编码 | 用户名 | 岗位名称 | 职责范围 |
|---------|--------|---------|---------|
| `registrar` | `registrar` | **仪器借用登记员** | 发起借用单、补正修改、重新提交、上传使用登记记录 |
| `auditor` | `auditor` | **仪器借用审核主管** | 核验借用材料、通过/退回、办理归还验收 |
| `reviewer` | `reviewer` | **高校实验室复核负责人** | 复核归档、退回补正、全局视角查看所有环节记录 |

> 💡 **角色切换**：登录后顶部导航栏右侧可一键切换岗位角色，便于演示跨角色流转。

---

## 📋 五类演示单据（初始化后即存在）

| 单号 | 场景 | 当前状态 | 设计目的 |
|------|------|---------|---------|
| **BY2026060001** | ✅ **正常流转** | 待核验（审核主管办理） | 材料齐全，演示完整的"提交→核验→复核→使用→归还→归档"流程 |
| **BY2026060002** | 📭 **缺材料** | 待核验（审核主管办理） | 缺少「借用申请单」附件，测试后端缺证据拦截 + 补录后自动续办 |
| **BY2026060003** | 🔴 **逾期未补正** | 待复核（复核负责人办理） | 超期 5 天，**无逾期说明、无催还记录**，测试逾期强拦截与详情页补正引导 |
| **BY2026060005** | 🟢 **逾期已补正** | 待复核（复核负责人办理） | 超期 3 天，但**有逾期说明附件 + 有催还记录**，可直接推进办理 |
| **BY2026060004** | 🔄 **退回补正/状态冲突** | 待补正（登记员办理） | 审核主管已核验失败，测试补正→重新提交流程与状态冲突拦截 |

### 五类单据的详细演示路径

1. **正常流转 (BY2026060001)**：
   - auditor 登录 → 核验通过 → reviewer 复核通过 → registrar 提交使用登记 → auditor 归还验收 → reviewer 归档

2. **缺材料拦截 + 自动续办 (BY2026060002)**：
   - auditor 点击"核验通过" → 前端自动提示"缺借用申请证据，是否去上传" → 是 → 上传借用申请单 → 上传完成后自动弹出核验确认框（无需再次手动点击办理）
   - 后端 `POST /action` 返回 `{ code: 422, error_type: 'missing_evidence', evidence_stage: 'borrow' }`

3. **逾期未补正强拦截 + 补正闭环 (BY2026060003)**：
   - reviewer 尝试"复核通过" → 返回 `{ code: 422, error_type: 'overdue_block', missing_items: ['逾期说明附件','催还记录备注'], overdue_status: {has_attachment:false, has_reminder_note:false, fixed:false} }`
   - 详情页顶部红色「逾期办理提醒」卡片 → 点击"📄 上传逾期说明" → auditor 上传 → 再点"📌 快捷加催还记录" → auditor 添加 tag=overdue_reminder 备注
   - 补正完成 → 卡片变绿「🟢 逾期补正完成，可正常办理」→ 自动弹出"继续办理 review_pass"按钮
   - 点击后即可成功推进

4. **逾期已补正直接推进 (BY2026060005)**：
   - reviewer 复核通过 → 直接通过（补正状态已持久化：`overdue_fixed=1`）
   - 处理时间线显示 `exception_reason: 样本量突增导致逾期，已按流程完成补正`

5. **批量失败回跳 + 补正继续 (BY2026060003)**：
   - auditor/reviewer 在列表页批量勾选正常单+逾期单 → 批量核验/复核 → 跳转批量结果页
   - 失败项显示：「逾期拦截：请先补充逾期说明附件、催还记录备注」
   - 点失败单号 → 跳转详情 → 顶部红色「批量处理失败回跳通知」带错误类型 + 待办动作
   - 按提示补正 → 完成后自动继续之前的批量动作

6. **退回补正/状态冲突 (BY2026060004)**：
   - 时间线可查看：审核主管已退回（异常原因：附件不清晰+缺签字页）
   - registrar 登录 → 详情页可见"补正修改"与"重新提交审核"
   - 故意用旧版本号调 `/api/orders/:id/action` → 后端返回 409 版本冲突

---

## 🧪 异常场景校验清单（统一接入单条 & 批量接口）

所有校验均在**后端通过 `validateAll()` 统一执行**，单条 `/action` 和批量 `/batch-action` 输出完全一致的错误结构：

```json
{
  "code": 422,
  "error_type": "overdue_block | missing_evidence | version_conflict | role_unauthorized | status_conflict | handler_mismatch | invalid_transition | system_error",
  "message": "错误中文说明",
  "evidence_stage": "borrow | usage | return | null",
  "missing_items": ["逾期说明附件","催还记录备注"],
  "overdue_status": { "has_attachment": false, "has_reminder_note": false, "fixed": false },
  "current_status": "pending_reviewer_review",
  "current_version": 3,
  "order_no": "BY2026060003"
}
```

| 校验项 | error_type | 返回内容 |
|--------|-------|---------|
| 未登录 / Token 过期 | - | 401，前端自动跳登录页 |
| 角色越权 | `role_unauthorized` | 403 `角色越权：当前角色[auditor]无权执行动作[submit]` |
| 处理人不匹配 | `handler_mismatch` | 403 `处理人越权：当前角色应为[registrar]` |
| 单据不存在 | - | 404 `借用单[xxx]不存在` |
| 状态冲突 | `status_conflict` | 409 + `current_status` |
| 版本冲突 | `version_conflict` | 409 + `current_version` |
| 缺少必要证据 | `missing_evidence` | 422 + `evidence_stage`（borrow/usage/return） |
| **逾期未补正拦截** | `overdue_block` | 422 + `missing_items` + `overdue_status` |
| 删除他人上传附件 | - | 403 `仅上传者可删除附件` |
| 归档单据删除附件 | - | 409 `单据已完成，附件不可删除` |

> 💡 **逾期补正放行规则**：只有当 `attachments.stage='overdue'` **有记录** **AND** `audit_notes.tag='overdue_reminder'` **有记录** 时，`borrow_orders.overdue_fixed` 才会被置为 1，validateOverdue 返回 ok=true，允许推进动作。

---

## 🗂️ 数据存储（SQLite 表结构）

数据库文件位置：`backend/data/lab-borrow.db`（首次 init-db 后生成）

| 表名 | 用途 | 关键字段 |
|------|-----|---------|
| `users` | 演示账号 | id, username, password, **role**(registrar/auditor/reviewer) |
| `borrow_orders` | 借用单主表 | id, order_no, **status**, **version**, **current_handler_role**, **warning_level**, is_overdue, **overdue_fixed**, overdue_reason |
| `attachments` | 四阶段附件 | order_id, **stage**(borrow/usage/return/**overdue**), file_url, uploaded_by, note |
| `processing_records` | 处理时间线 | order_id, from_status, to_status, **action**, actor_role, **evidence_stage**, **exception_reason**, version_after |
| `audit_notes` | 审计备注 | order_id, note, **tag**(overdue_reminder/correction_note/general), **exception_reason**, created_by, created_at |

### 逾期补正判定逻辑（SQLite）

```sql
-- 是否有逾期说明附件
SELECT COUNT(*) FROM attachments WHERE order_id = ? AND stage = 'overdue';
-- 是否有催还记录
SELECT COUNT(*) FROM audit_notes WHERE order_id = ? AND tag = 'overdue_reminder';
-- 两者都存在 → overdue_fixed = 1
```

---

## 🔌 API 端口统一说明

所有组件均已对齐到以下端口（避免 TCP 端口越界报错）：

| 组件 | 端口 | 配置位置 |
|------|------|---------|
| **后端 API** | `51010` | `backend/src/server.js` / `package.json` start |
| **前端 Vite** | `31010` | `frontend/vite.config.ts` port/strictPort |
| **前端代理** | `/api → :51010` | `frontend/vite.config.ts` server.proxy |
| **CORS 白名单** | `http://localhost:31010` | `backend/src/server.js` app.use(cors({origin:['http://localhost:31010']})) |
| **前端请求基址** | `/api` | `frontend/src/api.ts` `API_BASE_URL` |
| **文档说明** | 见上方 | `README.md` 快速启动章节 |

刷新页面后：列表筛选、详情状态、统计卡片、操作时间线、审计备注完全一致。

---

## 🎯 角色视角说明

- **仪器借用登记员**：仅看到"待提交/待补正/待提交使用登记"的单据
- **仪器借用审核主管**：仅看到"待核验/待办理归还验收"的单据
- **高校实验室复核负责人**：**全局视角**，能看到登记员+审核主管待处理的所有单据（复核前可见，复核/归档时有权限）

页面右上角的 **角色切换器** 可在三角色间快速切换，列表数据同步刷新（因不同角色可见的单据范围不同）。

---

## 🔌 主要 API 清单

基础路径：`/api`（通过 Vite 代理转发到 `http://localhost:51010/api`，实际服务端口 `51010`）

请求头需携带：`Authorization: Bearer <token>`

| Method | Path | 说明 |
|--------|------|-----|
| POST | `/auth/login` | 登录，返回 token |
| GET | `/auth/me` | 获取当前用户 |
| GET | `/orders` | 借用单列表（按角色过滤，支持 keyword/status/warning_level/department/handler 筛选） |
| GET | `/orders/dashboard` | 统计卡片数据（按预警等级、按状态、按处理角色） |
| GET | `/orders/:id` | 借用单详情（含附件/处理记录/审计备注/允许的动作列表/逾期补正状态） |
| POST | `/orders` | 登记员创建借用单 |
| **POST** | **`/orders/:id/action`** | **核心：状态流转动作**，body 需传 `{ action, comment, version, exception_reason? }` |
| **POST** | **`/orders/batch-action`** | **批量处理**，body `{ ids: [{id,version}], action, comment }`，逐条校验并返回成功/失败明细 |
| POST | `/orders/:id/attachments` | 上传附件（`stage ∈ {borrow, usage, return, overdue}`，按 stage 校验所属角色权限） |
| DELETE | `/attachments/:id` | 删除附件（仅本人上传+未归档） |
| POST | `/orders/:id/notes` | 添加审计备注（支持 `tag ∈ {overdue_reminder, correction_note, general}` 和 `exception_reason`） |

---

## 🔗 四阶段证据链联动

状态机强制证据与动作联动，`attachments.stage` / `processing_records.evidence_stage` ∈ `{borrow, usage, return, overdue}`：

| 证据阶段 | 负责角色 | 对应动作 | 缺少时 |
|---------|---------|---------|-------|
| **借用申请** `stage=borrow` | 仪器借用登记员 | submit / resubmit / verify_pass / review_pass | 后端 422 `missing_evidence` 拦截 |
| **使用登记** `stage=usage` | 仪器借用登记员 | submit_usage | 后端 422 `missing_evidence` 拦截 |
| **归还验收** `stage=return` | 仪器借用审核主管 | submit_return / archive 前 | 后端 422 `missing_evidence` 拦截 |
| **逾期补正** `stage=overdue` + 催还备注 `tag=overdue_reminder` | 审核主管 / 复核负责人 | 任何逾期单据的推进动作前 | 后端 422 `overdue_block` 拦截 + 返回 `missing_items` 和 `overdue_status` |

> 💡 逾期补正判定 = **存在 `stage=overdue` 的附件** **AND** **存在 `tag=overdue_reminder` 的审计备注**。满足后 `borrow_orders.overdue_fixed=1`，动作正常放行。

---

## ⏰ 到期预警分组

列表页默认按「逾期 → 临期 → 正常」排序，顶部 6 个统计卡片可点击筛选：

- 🟥 **逾期（已过预计归还日）**：按预计归还日自动计算，责任人 = 当前处理角色，批量推进时单条拦截。
- 🟨 **临期（3 天内到期）**：黄色高亮，提示优先办理。
- 🟩 **正常（距到期 >3 天）**：正常分组。

预警等级在每次调用 `/api/orders` 或 `/api/orders/:id` 时自动刷新。

---

## 📝 演示用例建议（验收清单）

1. ✅ 三角色分别登录，确认可见列表符合岗位范围
2. ✅ 走通正常单据（BY2026060001）完整 6 步流程，每步刷新看列表/详情/时间线一致
3. ✅ 直接用 curl/postman 绕开前端调 `/api/orders/o_normal/action`，验证权限/状态/版本拦截
4. ✅ 批量选择 3 张单（含 1 张逾期），验证批量结果页 2 成功 1 失败，失败理由明确
5. ✅ 逾期单据点击失败结果单号跳转详情，补正附件和备注后单独推进成功
6. ✅ 来回切换顶部角色，列表筛选同步刷新，统计卡片数值一致
7. ✅ SQLite 中查询 `processing_records` 确认每步流转都有审计记录
8. ✅ 退回补正单据 (BY2026060004) 完成补正并重新提交，时间线显示完整回写链

---

## 📂 项目结构

```
trae-123-10/
├── backend/
│   ├── package.json
│   ├── src/
│   │   ├── server.js          # Express 主服务，监听 51010
│   │   ├── db.js              # SQLite 初始化 (better-sqlite3)
│   │   ├── init-db.js         # 种子数据（5类演示单据 + 3个用户 + 四阶段附件 + 时间线 + 审计备注）
│   │   ├── constants.js       # 角色/状态/动作/状态机
│   │   └── middleware.js      # JWT 鉴权 + 权限/状态/版本/证据校验
│   └── data/lab-borrow.db     # 首次 init-db 后生成
└── frontend/
    ├── package.json
    ├── vite.config.ts         # 端口 31010 + /api 代理到 51010
    ├── tsconfig.json
    └── src/
        ├── api.ts             # 统一 API 封装 + localStorage 鉴权
        ├── global.css         # 全局样式 / 卡片 / 表格 / 时间线 / 徽章
        ├── root.tsx, entry.ssr.tsx, entry.dev.tsx, entry.preview.tsx
        ├── components/
        │   ├── router-head.tsx
        │   └── AppShell.tsx    # 顶部导航（角色切换器、退出、返回）
        └── routes/
            ├── layout.tsx     # 全局 Context（用户/列表/筛选/Toast）
            ├── index.tsx      # 登录页
            ├── 404.tsx
            ├── orders/
            │   ├── index.tsx  # 列表页（筛选/统计/批量操作）
            │   └── [id]/index.tsx  # 详情页（证据链+时间线+办理动作）
            └── batch-result/index.tsx  # 批量结果页（逐条明细+跳转补正）
```

---

## 🛠️ 维护说明

- **重置演示数据**：删除 `backend/data/lab-borrow.db` 与 `backend/data/lab-borrow.db-*`，然后执行 `cd backend && npm run init-db`
- **查看 SQLite 数据**：使用 [DB Browser for SQLite](https://sqlitebrowser.org/) 或 `sqlite3 backend/data/lab-borrow.db`
- **改端口**：需同步修改 4 处：`backend/src/server.js` 的 PORT/FRONTEND_URL → `frontend/vite.config.ts` 的 server.port/proxy target → `frontend/package.json` 的 `dev`/`start` 命令（合法端口范围 0-65535）

---

📞 系统命名：**高校实验室-月底集中处理仪器借用单系统**
