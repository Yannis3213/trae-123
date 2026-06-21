# 图书馆-历史记录追溯借阅记录系统

> Next.js App Router（前端 3002） + Go + Echo（后端 8002） + 本地 SQLite
>
> 主线对象：**借阅记录（borrow_record）**。列表、详情、批量结果、审计轨迹、统计全部以此命名，状态口径唯一。

---

## 一、核心业务规则

1. **信息不齐停在原队列**：借阅登记、逾期处理信息缺失（如归还日期、逾期凭证）时，借阅记录**不进入下一流程**，停留在原状态（`pending_registration` 或 `pending_correction`），并在审计轨迹留痕。
2. **三类岗位权限**：
   | 岗位 | 身份标识 role | 可执行动作 |
   |---|---|---|
   | 借阅登记员 | `registrar` | 登记借阅记录；发起补正；补正信息 |
   | 借阅审核主管 | `reviewer` | 办理核验（信息不齐时被拦截，原队列停留） |
   | 图书馆复核负责人 | `archivist` | 复核；归档（信息不齐时被拦截，原队列停留） |
3. **列表 / 详情只露出当前身份可做的动作**：其他身份区域仅灰色展示，按钮禁用。
4. **补正 / 办理 / 复核必须同步留下**：目标状态、证据（文件名）、异常原因、备注，写入审计轨迹。
5. **状态回写唯一口径**：`borrow_records.status` 与 `borrow_audit_trails.from_status → to_status` 一一对应，可从审计轨迹完整追到每一次状态变化。
6. **历史追溯拦截（重复补录 / 覆盖写入）**：`读者证号 + ISBN + 借阅日期` 三要素相同的借阅记录，后录入者被标记 `is_duplicate_blocked=1`，状态停在原队列 `pending_registration`，并保存 `historical_record_id` 与完整 `block_reason`（含冲突记录 ID）。
7. **刷新页面保持同一状态**：所有列表、详情、统计、操作记录均实时从同一 SQLite 数据源读取，不另起缓存口径。

---

## 二、SQLite 初始化

本项目使用**本地 SQLite 文件**，**首次运行自动初始化**（无需手动执行 SQL）。

- 数据库文件位置：`backend/library_trace.db`
- 自动创建内容（`backend/internal/db/db.go`）：
  - 4 张表：`users`、`borrow_records`、`borrow_audit_trails`、`borrow_evidences`
  - 3 个演示账号
  - 6 条**借阅记录种子数据**（覆盖全部状态 + 1 条重复补录被拦截样例）及对应审计轨迹
- **如需重建初始化数据**：删除 `backend/library_trace.db` 后重启后端即可。

```bash
# （可选）强制重建演示数据
rm backend/library_trace.db
```

---

## 三、演示账号（三类岗位）

登录页底部提供**一键登录按钮**，也可手动输入：

| 岗位 | 用户名 | 密码 | 可做 |
|---|---|---|---|
| **借阅登记员** | `registrar01` | `registrar123` | 登记借阅记录、发起补正、补正信息 |
| **借阅审核主管** | `reviewer01` | `reviewer123` | 办理核验（正常→已核验；异常→待复核） |
| **图书馆复核负责人** | `archivist01` | `archivist123` | 复核（通过→已核验；不通过→退回）、归档 |

---

## 四、历史补录异常样例（内置种子数据）

系统已预置 **br001 ~ br006** 共 6 条借阅记录，覆盖所有场景：

| 借阅记录ID | 场景 | 当前状态 | 说明 |
|---|---|---|---|
| **br001** | 正常登记 | `registered` 已登记 | 刘小明借阅《Go语言编程》，资料齐全 |
| **br002** | ⚠️ **逾期处理信息不齐，停在原队列** | `pending_correction` 待补正 | 缺少 `return_date`、`overdue_fee_paid_proof`；借阅登记员已发起补正 |
| **br003** | 核验进行中 | `under_review` 核验中 | 借阅审核主管李审核正在办理 |
| **br004** | 已核验待归档 | `reviewed` 已核验 | 可切换 `archivist01` 身份进行归档 |
| **br005** | ✅ 全流程完成 | `archived` 已归档 | 已走完 登记→核验→归档 全链路 |
| **br006** | 🛑 **重复补录被追溯拦截** | `pending_registration`（被拦截） | 与 br001 的 **读者证号 C2024001 + ISBN 978711100001 + 借阅日期 2026-05-01** 三要素完全一致，触发拦截，保留审计轨迹 |

---

## 五、历史追溯入口

### 两种追溯方式（前端 URL 对应）

1. **按借阅记录ID追溯**：`/dashboard/trace?borrow_record_id=br006`
2. **按三要素追溯**：`/dashboard/trace?reader_card_no=C2024001&book_isbn=978711100001&borrow_date=2026-05-01`

### 追溯结果页包含 4 个区块

1. **追溯条件**：展示查询条件 + `duplicate_intercepted` 全局标识
2. **拦截原因说明**（若命中）：逐条列出 `intercept_reasons`，并可跳转冲突记录
3. **关联借阅记录列表**：按时间升序展示所有命中记录，有效记录高亮绿色，被拦截记录高亮红色
4. **借阅记录状态流转追溯**：从 `borrow_audit_trails` 渲染时间线，每一跳都含 **from_status → to_status + 审计ID + 操作人 + 时间**
5. **审计轨迹明细**：证据、异常原因、备注三条并列展示

> 📌 前端顶部「历史追溯入口」页面下方提供 **4 个一键体验样例按钮**，覆盖：正常已归档 / 信息不齐停原队列 / 重复补录被拦截 / 三要素追溯。

---

## 六、本地运行说明

### 前置依赖
- Go ≥ 1.21
- Node.js ≥ 18
- npm / pnpm / yarn

### 端口与 CORS 占位符配置

| 服务 | 端口占位符 | 说明 |
|---|---|---|
| 前端（Next.js） | `3002` | 访问地址：`http://localhost:3002` |
| 后端（Go + Echo） | `8002` | API 基础地址：`http://localhost:8002/api` |
| CORS 白名单 | 基于两端口 | 后端 `main.go` 内置：`http://localhost:3002`、`http://127.0.0.1:3002`；前端 `next.config.js` 内置允许源：`http://localhost:8002` |

如需调整，仅需修改以下 3 处**占位符**：

```go
// backend/cmd/server/main.go （L18-L19）
const FRONTEND_PORT = "3002"   // ← 修改前端端口占位符
const BACKEND_PORT  = "8002"   // ← 修改后端端口占位符
// CORS AllowOrigins 会自动引用 FRONTEND_PORT
```

```js
// frontend/next.config.js
env: {
  NEXT_PUBLIC_API_BASE: 'http://localhost:8002/api',  // ← 后端接口地址占位符
}
```

```jsonc
// frontend/package.json （scripts）
"dev":   "next dev -p 3002",    // ← 前端端口占位符
"start": "next start -p 3002",  // ← 前端端口占位符
```

---

### 步骤一：启动后端（端口 8002）

```bash
cd backend
go mod tidy           # 仅首次需要
go run ./cmd/server
```

看到以下日志即成功：

```
SQLite initialized at ./library_trace.db
图书馆-历史记录追溯借阅记录系统 后端启动于 :8002
CORS 白名单: http://localhost:3002
```

### 步骤二：启动前端（端口 3002）

```bash
cd frontend
npm install           # 仅首次需要
npm run dev
```

访问：**http://localhost:3002** → 自动跳转登录页 → 使用演示账号登录即可。

---

## 七、后端 API 接口一览（统一前缀 /api）

所有接口（除登录外）需携带请求头 `Authorization: Bearer <token>`。

| Method | Path | 权限角色 | 说明 |
|---|---|---|---|
| POST | `/login` | 公开 | 登录，返回 `{ token, user }` |
| GET | `/me` | 全部 | 当前登录用户 |
| GET | `/borrow-stats` | 全部 | 借阅记录统计（按状态分桶 + 信息不齐数 + 重复拦截数） |
| GET | `/borrow-records?status=&keyword=` | 全部 | 借阅记录列表（支持按状态 / 关键词过滤） |
| GET | `/borrow-records/:id` | 全部 | 借阅记录详情 |
| GET | `/borrow-records/:id/audit-trails` | 全部 | 借阅记录审计轨迹（按时间升序） |
| POST | `/borrow-records` | **registrar** | 登记借阅记录（自动查重拦截） |
| POST | `/borrow-records/request-correct` | **registrar** | 发起补正（信息不齐→停原队列 pending_correction） |
| POST | `/borrow-records/correct` | **registrar** | 补正信息（信息齐→registered，不齐→续停原队列） |
| POST | `/borrow-records/process` | **reviewer** | 办理核验（正常→reviewed；填异常→pending_recheck） |
| POST | `/borrow-records/recheck` | **archivist** | 复核（不填异常→reviewed；填异常→rejected） |
| POST | `/borrow-records/archive` | **archivist** | 归档（reviewed→archived，信息不齐被拦截） |
| GET | `/borrow-trace?borrow_record_id=` | 全部 | 按 ID 历史追溯 |
| GET | `/borrow-trace?reader_card_no=&book_isbn=&borrow_date=` | 全部 | 按三要素历史追溯 |

---

## 八、借阅记录状态流转图

```
pending_registration  ──(登记，信息齐)──▶  registered
       │                                      │
       │(信息不齐，停原队列)                  │(信息不齐→发起补正)
       ▼                                      ▼
pending_correction ◀───────────────────(借阅登记员发起补正)
       │
       │(补正齐全)
       ▼
   registered ──(借阅审核主管办理，无异常)──▶ under_review ──▶ reviewed ──(复核归档)──▶ archived
       │                                        │                  │
       │                                        │(有异常)          │(有异常→复核)
       │                                        ▼                  ▼
       │                                  pending_recheck ──(复核不通过)──▶ rejected
       │                                        │
       │                              (复核通过，无异常)
       └────────────────────────────────────────┘（回退到 reviewed，再次归档）
```

> 🚩 任何流转节点若**借阅登记 / 逾期处理信息不齐**，操作均被**驳回**并提示：借阅记录停在原队列，不可进入下一步。
