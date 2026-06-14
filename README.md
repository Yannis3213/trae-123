# 畜牧养殖场免疫记录管理系统（试用版）

## 📋 系统概述

闭环式免疫记录全流程管理系统，支持：
- **免疫计划 ↔ 免疫记录 ↔ 接种登记 ↔ 异常复查** 四单据联动
- **三级角色流程**：饲养员发起 → 兽医主管处理 → 场长确认
- **审计留痕**：每一步操作可反推责任，审计备注追踪「待核验/核验失败/核验完成」
- **权限校验**：状态变更时后端拦截重复提交、跨角色操作、不符合顺序流转、版本冲突、缺证据越权
- **批量能力**：CSV 批量导入（含离线台账+冲突检测）、批量状态变更（部分成功+重试）

---

## 🔌 端口约定（前后端统一，请勿修改）

| 服务 | 端口 | 地址 |
|------|------|------|
| 前端 Remix | **3007** | http://localhost:3007 |
| 后端 Flask | **8007** | http://localhost:8007 |

所有配置均已统一：
- 后端监听端口：`0.0.0.0:8007`（[run.py](backend/run.py#L7)）
- 后端 CORS 白名单：`http://localhost:3007`（[config.py](backend/config.py#L12)）
- 前端请求地址：`http://localhost:8007/api`（[api.ts](frontend/app/utils/api.ts#L18)）
- 前端启动端口：`3007`（[package.json](frontend/package.json#L8-L9)）

---

## 🚀 快速启动（三步）

### 第 1 步：后端初始化

```bash
cd backend

# 1.1 安装依赖
pip3 install -r requirements.txt
# 或手动: pip3 install Flask Flask-SQLAlchemy Flask-CORS PyJWT Werkzeug

# 1.2 初始化 SQLite 数据库 + 演示数据
python3 seed_data.py

# 1.3 启动后端（端口 8007）
python3 run.py
```

### 第 2 步：前端启动

```bash
cd frontend

# 2.1 安装依赖
npm install

# 2.2 启动开发模式（端口 3007）
npm run dev
```

### 第 3 步：浏览器访问

打开 http://localhost:3007

---

## 👥 演示账号（密码同用户名）

| 角色 | 用户名 | 密码 | 姓名 | 可执行操作 |
|------|--------|------|------|-----------|
| 🧑‍🌾 饲养员 | `breeder01` | `breeder01` | 李饲养员 | 创建记录、上传接种登记附件、提交核验、退回重提 |
| 👨‍⚕️ 兽医主管 | `vet01` | `vet01` | 王兽医 | 核验通过/退回、上传兽医复核意见、标记异常 |
| 👨‍💼 场长 | `manager01` | `manager01` | 张场长 | 最终确认/退回、查看统计看板、批量导入权限 |

---

## 🧪 四类演示免疫记录（试用样例）

初始化 `seed_data.py` 后 SQLite 中预置以下样例，对应你要测试的四种场景：

| 记录编号 | 当前状态 | 角色可见 | 场景说明 |
|----------|----------|----------|----------|
| `IM-NORMAL-001` | **待核验 (pending_verify)** | 兽医 | ✅ **正常流转样例**：已上传接种登记附件 + 兽医意见；兽医可直接「核验通过」→ 自动流转到场长「待确认」 |
| `IM-EVIDENCE-001` | **待核验 (pending_verify)** | 兽医 | ❌ **缺材料样例**：**没有接种登记附件**；兽医点击「核验通过」会被后端拦截：`缺少必填证据：必须上传接种登记附件` |
| `IM-OVERDUE-001` | **待提交 (pending_submit)** | 饲养员 | ⏰ **超期样例**：deadline 已过 7 天，`overdue_flag=1`；列表整行浅红背景 + ⚠️ 标记 |
| `IM-CONFLICT-001` | **核验失败 (verify_reject)** | 饲养员 | 🔁 **退回补正样例**：兽医已退回（理由：接种登记图片不清晰）；饲养员可修改后重提 → 再次进入 pending_verify |

---

## 📁 SQLite 数据落库清单

| 表名 | 说明 | 关键字段 |
|------|------|----------|
| `users` | 用户表 | username, password_hash, role, name |
| `immune_plans` | 免疫计划表 | plan_no, animal_type, vaccine_name, plan_date, dose |
| `immune_records` | 免疫记录表 (核心) | record_no, ear_tag, vaccine_name, **status**, **version**, **current_handler**, overdue_flag, reject_reason, abnormal_reason |
| `attachments` | 附件证据表 | record_id/plan_id, **type(plan/record/recheck)**, **evidence_type(plan_evidence/inoculate_registry/abnormal_recheck)**, file_path |
| `process_logs` | 处理记录表 (反推责任) | record_id, action, from_status, to_status, **operator, operator_role, handler_after, comment, ip, created_at** |
| `audit_notes` | 审计备注表 (核验追踪) | record_id, auditor, auditor_role, **audit_status(pending_check/check_failed/check_completed)**, comment, evidence_checked |
| `import_batches` | 批量导入台账 | **batch_no**, source, file_name, total/success/fail_count, status |
| `import_records` | 导入明细 (留痕) | batch_id, record_no, **duplicate_flag, conflict_flag, override_flag**, error_msg |

> 数据库文件位置：`backend/data/immune.db`

---

## 🔒 后端状态流转校验（核心拦截规则）

### 状态流转图

```
pending_submit (饲养员)
    │ 提交 (必须有接种登记附件)
    ▼
pending_verify (兽医)
    │ 核验通过              │ 核验退回 (填 reject_reason)
    ▼                      ▼
vet_pass ──自动流转──▶ verify_reject (饲养员重提)
    │                      │
    ▼                      ▼
pending_confirm (场长)     pending_verify (兽医)
    │ 确认通过    │ 确认退回
    ▼             ▼
confirm_pass  confirm_reject (兽医)
 (终态)
```

### 所有拦截均返回清晰中文错误

| 拦截类型 | 触发条件 | 返回示例 |
|----------|----------|----------|
| **重复提交** | target_status == current_status | `重复提交：目标状态与当前状态相同` |
| **顺序错误** | 状态不在允许流转路径上 | `状态流转不合法：不允许从 pending_verify 变更到 confirm_pass` |
| **越权操作** | 角色不对 / 不是 current_handler | `越权操作：当前状态需要角色 vet 处理` / `越权操作：您不是当前处理人` |
| **版本冲突** | 提交的 version ≠ 数据库 version | `版本冲突：数据已被他人修改，请刷新后重试`（409 状态码）|
| **缺证据** | pending_verify 前无接种登记附件等 | `缺少必填证据：必须上传接种登记附件` |
| **Token 失效** | 过期/伪造 | `Token无效或已过期`（401 状态码）|
| **导入重复** | CSV 中 record_no 已存在且未开覆盖 | `记录编号 IM-XXX-001 已存在，未启用覆盖模式` |
| **导入冲突** | ear_tag + vaccine + inoculate_date 组合重复 | `耳标 PIG-001 + 疫苗 X + 接种日期 2024-01-01 冲突` |

> 以上拦截均在后端执行，前端即使通过 DOM 编辑强行触发按钮也会被后端拒绝。

---

## 📡 核心 API 清单（前缀 `/api`）

### 认证

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/auth/login` | `{username, password}` → `{token, user}` |
| GET  | `/auth/me` | 当前用户信息 |

### 免疫记录

| 方法 | 路径 | 说明 | 校验点 |
|------|------|------|--------|
| GET | `/records` | 列表（按角色权限过滤 + summary 计数） | 角色数据范围 |
| POST | `/records` | 创建记录 | breeder 角色 |
| GET | `/records/<id>` | 详情（含附件/处理日志/审计/计划） | 角色数据范围 |
| PUT | `/records/<id>/status` | **状态变更核心** | 角色+处理人+顺序+版本+证据 **五重校验** |
| GET | `/plans` | 免疫计划列表 | - |

### 附件证据

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/attachments/upload` | form-data：file + record_id/plan_id + type + evidence_type |
| GET  | `/attachments/<id>/download` | 下载 |
| GET  | `/attachments/record/<id>` | 某记录所有附件 |

### 审计备注

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/records/<id>/audit` | 添加审计备注（含 audit_status: pending_check/check_failed/check_completed） |
| GET  | `/records/<id>/audits` | 审计备注列表 |

### 批量导入（离线台账）

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/batch/import` | CSV 上传：**三重校验**（record_no 重复 / 耳标+疫苗+日期 冲突 / override 开关） |
| GET  | `/batch/imports` | 导入批次列表（离线台账） |
| GET  | `/batch/imports/<id>` | 批次详情 + 差异明细 + 各标记 flag |

CSV 表头示例（保存为 UTF-8）：
```csv
record_no,animal_type,ear_tag,vaccine_name,inoculate_date,inoculator,batch_no,next_date,plan_no
IM-TEST-001,生猪,PIG-TEST-001,猪瘟活疫苗,2024-06-10,李饲养员,BATCH-TEST-001,2024-12-10,PLAN-2024-001
```

### 批量变更（部分成功）

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/batch/update` | 每条独立事务独立校验，结果逐条返回成功/失败原因，失败可后续单条重试 |
| GET  | `/batch/audits` | 批量操作审计留痕（所有 `batch_*` 动作的 ProcessLog） |

### 统计

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/stats/summary` | 按角色返回：todo_count, overdue_count, abnormal_count, 各状态计数等 |

---

## 🖥️ 前端页面导航

| 路径 | 页面 | 角色权限 |
|------|------|----------|
| `/_login` | 登录页 | 公开 |
| `/` | 第一屏主界面：**免疫记录队列 (70%) + 证据摘要侧边栏 (30%)** | 所有登录用户 |
| `/records/<id>` | 详情办理页：5 Tab（基本信息/证据/办理/处理记录/审计） | 对应角色 |
| `/batch/import` | 批量导入：上传区 + 差异预览 + 导入历史台账 | vet/manager |
| `/batch/update` | 批量变更：目标状态选择 + 逐条备注 + 批量审计留痕 | 对应处理人 |
| `/stats` | 统计看板：数字卡片 + 状态分布 + 7 日趋势 + 疫苗/畜禽维度 | manager 优先 |

> 顶部 Navbar 支持 **角色模拟切换**：切换后列表过滤条件、可操作按钮、统计数字同步刷新（但后端仍按实际登录角色做二次校验）。

---

## ✅ 试用测试点 CheckList

### 🔄 正常流转
1. breeder01 登录 → 看到 IM-OVERDUE-001、IM-CONFLICT-001
2. vet01 登录 → 看到 IM-NORMAL-001、IM-EVIDENCE-001
3. 打开 IM-NORMAL-001 → 「核验通过」→ 状态变为 pending_confirm → version+1
4. manager01 登录 → 确认 → 变为 confirm_pass ✅
5. 全程查看「处理记录时间线」和「审计备注」可追踪全流程

### ❌ 缺材料拦截
1. vet01 打开 IM-EVIDENCE-001 → 直接「核验通过」
2. 后端返回：`缺少必填证据：必须上传接种登记附件` ❌
3. 先上传 inoculate_registry 类型附件 → 再操作可通过 ✅

### ⏰ 超期/逾期
1. breeder01 看 IM-OVERDUE-001：行标红 + ⚠️ + overdue_flag=1
2. 统计看板 overdue_count 计数正确
3. 提交核验后状态变化但超期标记仍保留（历史标记可追溯）

### 🔁 退回补正/状态冲突
1. breeder01 打开 IM-CONFLICT-001（verify_reject 状态）
2. 查看 reject_reason + 处理日志中的兽医退回意见
3. 上传新附件 → 重新提交 → 状态回到 pending_verify，version+1
4. 直接打接口用旧 version 提交 → 返回 409 版本冲突

### 🔓 越权验证（直接 curl 接口）
```bash
# 获取 token
TOKEN=$(curl -s -X POST http://localhost:8007/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"breeder01","password":"breeder01"}' | python3 -c "import sys,json; print(json.load(sys.stdin)['data']['token'])")

# 饲养员越权 尝试核验通过 → 返回越权错误
curl -X PUT http://localhost:8007/api/records/1/status \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"target_status":"vet_pass","version":2}'
```

### 📦 批量导入
1. manager01 登录 → 批量导入页
2. 上传 CSV + 不勾选覆盖 → 若有 record_no 重复会被标红拦截
3. 勾选覆盖后 → override_flag=1 的记录会被更新
4. 「导入历史」中可看到批次号、来源、成功/失败计数

### 👥 批量变更
1. 列表多选 → 跳批量变更页
2. 部分选已超权限状态 → 执行后部分成功部分失败
3. BatchResultModal 中逐条显示失败原因，失败的可回列表单条重试
4. `/batch/audits` 中留痕所有 batch_* 操作日志

---

## 📁 项目结构

```
trae-123-7/
├── backend/
│   ├── run.py                 # 入口: 0.0.0.0:8007
│   ├── config.py              # SECRET_KEY, SQLite路径, CORS:3007
│   ├── seed_data.py           # 初始化演示数据
│   ├── requirements.txt
│   ├── data/immune.db         # SQLite 数据文件
│   ├── uploads/               # 附件存储
│   └── app/
│       ├── __init__.py        # Flask factory, CORS, 蓝图, 超期自动检测
│       ├── models.py          # 8 个 SQLAlchemy 模型
│       ├── utils.py           # 登录/角色/状态流转/版本/证据校验工具
│       └── routes/            # 7 个 API 蓝图模块
│           ├── auth.py, records.py, attachments.py
│           ├── audit.py, batch_import.py, batch_update.py, stats.py
│
├── frontend/
│   ├── package.json           # dev/start 端口 3007
│   ├── remix.config.js        # Remix Classic Router
│   ├── tailwind.config.js
│   └── app/
│       ├── root.tsx           # AppContext (useApp hook), Navbar, Outlet
│       ├── entry.client.tsx / entry.server.tsx
│       ├── tailwind.css
│       ├── utils/
│       │   ├── api.ts         # API_BASE=8007/api, snakeToCamel 转换层, showToast
│       │   ├── auth.ts        # token管理, canTransition, getStatusActions
│       │   └── types.ts       # 全局 TypeScript 类型 (camelCase)
│       ├── components/
│       │   ├── Navbar.tsx, StatusBadge.tsx, RoleGate.tsx
│       │   ├── RecordQueue.tsx, EvidenceSidebar.tsx
│       │   ├── RecordDetail.tsx, UploadEvidence.tsx
│       │   └── BatchResultModal.tsx
│       └── routes/
│           ├── _login/index.tsx
│           ├── index.tsx          # 第一屏：队列 + 证据摘要
│           ├── records.$id.tsx    # 详情办理页
│           ├── batch.import.tsx   # 批量导入
│           ├── batch.update.tsx   # 批量变更
│           └── stats.index.tsx    # 统计看板
│
└── README.md
```

---

## 🐛 常见问题

**Q: 前端登录后跳转回登录页？**
A: 后端未启动或 8007 端口不通。请确认 `python3 run.py` 正常运行。

**Q: 上传附件时报错？**
A: 请确认 `backend/uploads/` 目录存在且可写。

**Q: 数据库想重置？**
A: 删除 `backend/data/immune.db`，重新运行 `python3 seed_data.py`。

**Q: CSV 导入中文乱码？**
A: 请将 CSV 另存为 UTF-8 with BOM 格式（Excel 保存时选「CSV UTF-8」）。

---

**试用版本 · 畜牧养殖场免疫记录闭环系统**
