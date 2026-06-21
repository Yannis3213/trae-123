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
  - 7 条**借阅记录种子数据**（覆盖全部状态 + 1 条重复补录被拦截 + 1 条单字段缺失部分补正样例）及对应审计轨迹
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

系统已预置 **br001 ~ br010** 共 10 条借阅记录，覆盖所有场景：

| 借阅记录ID | 场景 | 当前状态 | info_incomplete | 缺失字段 / 说明 |
|---|---|---|---|---|
| **br001** | 正常登记（信息齐全） | `registered` 已登记 | ❌ 齐全 | 归还日期=2026-05-28，逾期天数=0，7 项必填全部齐全，无需逾期费用与缴费凭证 |
| **br002** | ⚠️ 多字段信息不齐，停在原队列 | `pending_correction` 待补正 | ✅ 不齐 | 缺 `return_date` + `overdue_fee_paid_proof`；借阅登记员已发起补正 |
| **br003** | 核验进行中（信息齐全，含缴费凭证） | `under_review` 核验中 | ❌ 齐全 | 逾期 8 天 / ¥4.00，已提供 `缴费凭证_br003.png` |
| **br004** | 已核验待归档（无逾期） | `reviewed` 已核验 | ❌ 齐全 | 逾期 0 天，无需缴费凭证，可切换 `archivist01` 归档 |
| **br005** | ✅ 全流程完成 | `archived` 已归档 | ❌ 齐全 | 已走完 登记→核验→归档 全链路 |
| **br006** | 🛑 重复补录被追溯拦截 | `pending_registration`（被拦截） | ❌ 齐全 | 与 br001 的 **读者证号 C2024001 + ISBN 978711100001 + 借阅日期 2026-05-01** 三要素完全一致，触发拦截 |
| **br007** | ⚠️ 单字段信息不齐（部分补正样例） | `pending_correction` 待补正 | ✅ 不齐 | 缺 `overdue_fee_paid_proof` 单字段；逾期 5 天 / ¥2.50，其他字段已齐，补完凭证即可流转 |
| **br008** | 🛑 办理核验被信息不齐拦截（留痕样例） | `under_review` 核验中（停原队列） | ✅ 不齐 | 缺 `return_date` + `overdue_fee_paid_proof`；李审核尝试办理，被拦截并写入审计轨迹 at009（from/to 均为 under_review），latest_evidence=信息不齐拦截确认单_br008.txt |
| **br009** | 🛑 复核被信息不齐拦截（留痕样例） | `reviewed` 已核验（停原队列） | ✅ 不齐 | 缺 `return_date` + `overdue_fee_paid_proof`；张复核尝试复核，被拦截并写入审计轨迹 at011（from/to 均为 reviewed） |
| **br010** | 🛑 归档被信息不齐拦截（留痕样例） | `reviewed` 已核验（停原队列） | ✅ 不齐 | 缺 `return_date` + `overdue_fee_paid_proof`；张复核尝试归档，被拦截并写入审计轨迹 at013（from/to 均为 reviewed） |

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

---

## 九、信息不齐闭环规则详解（借阅登记 / 逾期处理）

### 9.1 统一校验规则（前后端共用同一份逻辑）

后端唯一入口：`db.DetectMissingFields(r)`（`backend/internal/db/db.go`）
前端实时校验：`detectMissingFields(data)`（`frontend/lib/api.js`）

| 类别 | 字段 | 校验条件 | 对应示例 |
|---|---|---|---|
| 借阅基础（必填 7 项） | `reader_card_no` 读者证号 | 非空 | br001 ✅ |
| | `reader_name` 读者姓名 | 非空 | |
| | `book_isbn` 图书ISBN | 非空 | |
| | `book_title` 图书题名 | 非空 | |
| | `borrow_date` 借阅日期 | 非空 | |
| | `due_date` 应还日期 | 非空 | |
| | `return_date` 实际归还日期 | 非空 | br002 缺此项 → 停原队列 |
| 逾期闭环（逾期 > 0 天时追加 2 项） | `overdue_fee` 逾期费用金额 | `overdue_days > 0` 时必填且 > 0 | br007 不缺此项 |
| | `overdue_fee_paid_proof` 逾期费用缴纳凭证 | `overdue_days > 0` 时必填 | br002 / br007 缺此项 → 停原队列 |

> 📌 **逾期 0 天规则豁免**：若 `overdue_days = 0`（按时归还），则 `overdue_fee` 与 `overdue_fee_paid_proof` **不强制校验**（如 br004、br005）。

### 9.2 全链路拦截（5 个接口统一判定 + 重新计算回写）

> 📌 **关键机制**：办理/复核/归档/发起补正/补正 5 个接口在执行业务逻辑前，都会**调用 `db.RecalcAndWriteback(r)` 按 `return_date`、`overdue_fee_paid_proof` 等规则重新计算 `info_incomplete` / `info_missing_fields` 并回写 SQLite**，确保 DB 中的状态始终与最新口径一致，而非仅读历史标记。

| 接口 | 角色 | 拦截条件 | 拦截后行为 | 返回字段 |
|---|---|---|---|---|
| `POST /borrow-records`（登记） | registrar | 命中规则任一缺失字段 | 状态写入 `pending_registration`，停原队列不流转 | `info_incomplete: true`, `info_missing_fields: [...]` |
| `POST /borrow-records/request-correct`（发起补正） | registrar | 重新计算后仍命中缺失规则 | 状态写入 `pending_correction`，停原队列 | `info_missing_fields: [...]` |
| `POST /borrow-records/correct`（补正） | registrar | 补正后重新计算仍命中缺失规则 | 状态**续停** `pending_correction` | `stay_in_queue: true` |
| `POST /borrow-records/process`（办理） | reviewer | 重新计算后 `info_incomplete = true` | HTTP 400，状态**保持不变** | `stay_in_queue: true`, `info_missing_fields: [...]` |
| `POST /borrow-records/recheck`（复核） | archivist | 重新计算后 `info_incomplete = true` | HTTP 400，状态**保持不变** | `stay_in_queue: true` |
| `POST /borrow-records/archive`（归档） | archivist | 重新计算后 `info_incomplete = true` | HTTP 400，状态**保持不变** | `stay_in_queue: true` |

### 9.3 SQLite 持久化字段

`borrow_records` 表新增闭环字段：

| 列名 | 类型 | 说明 | 同步位置 |
|---|---|---|---|
| `overdue_fee_paid_proof` | TEXT NULL | 逾期费用缴纳凭证（文件名/收据号） | 登记 / 补正表单 |
| `info_incomplete` | INTEGER DEFAULT 0 | 1=信息不齐（停原队列），0=齐全 | 列表 / 详情 / 统计 / 追溯 |
| `info_missing_fields` | TEXT NULL | JSON 数组，缺失字段英文键 | 列表 / 详情 / 追溯（前端 FIELD_LABEL 映射中文） |
| `latest_evidence` | TEXT NULL | 最新操作证据（与最后一条审计轨迹同步）—— **办理/复核/归档被拦截时也回写** | 列表 / 详情 / 追溯 |
| `latest_exception_reason` | TEXT NULL | 最新异常原因（与最后一条审计轨迹同步）—— **办理/复核/归档被拦截时也回写** | 列表 / 详情 / 追溯 |
| `is_duplicate_blocked` | INTEGER DEFAULT 0 | 1=三要素重复被追溯拦截 | 列表 / 详情 / 追溯 |
| `block_reason` | TEXT NULL | 重复拦截完整说明 | 详情 / 追溯 |
| `historical_record_id` | TEXT NULL | 被重复覆盖的历史记录 ID | 详情 / 追溯 |
| `missing_fields_snapshot` | TEXT NULL（**borrow_audit_trails 表**） | 每次操作时刻的缺失字段 JSON 快照——用于审计轨迹时间线展示"当时缺什么"——**所有操作接口均写入** | 详情审计时间线 / 追溯审计明细 |

### 9.4 前端表单实时提示

- **登记表单（CreateModal）**：边输入边实时计算缺失项，高亮缺失输入框 + 顶部「仍缺 N 项 → 停原队列」提示；按钮文案动态显示「缺 N 项·停原队列」/「信息齐全·可流转」。
- **补正表单（ActionModal correct 模式）**：同样实时校验 + 高亮 + 提示；补完后仍缺 N 项则按钮显示「仍缺 N 项·停原队列」。
- **发起补正（ActionModal request_correct 模式）**：9 个字段可选勾选，已选数量实时显示。
- **办理 / 复核 / 归档**：若 `record.info_incomplete = true`，操作区按钮前置「信息不齐·无法办理 / 归档（停在原队列）」disabled 灰色按钮，并明确写出缺失字段中文。

### 9.5 同一份状态展示口径（5 个视图同步）

| 视图 | 展示内容 | 数据来源 |
|---|---|---|
| 借阅记录列表（`borrow-records/page.jsx`） | 状态徽章 + info_incomplete 列：缺失字段中文 + 最新证据 + 最新异常原因 + 逾期凭证 | `/borrow-records` 接口返回 borrow_records 主表 |
| 借阅记录详情（`[id]/page.jsx`） | 基础信息 16 列（含最新证据/异常/拦截原因）+ 信息不齐显眼提示（border-2 + 缺失字段中文标签）+ 证据/异常双栏展示 | `/borrow-records/:id` 接口 |
| 统计卡片（列表页顶部） | 「信息不齐（共）」「重复补录被拦截」2 张卡 | `/borrow-stats` 接口 |
| 历史追溯（`trace/page.jsx`） | 关联借阅记录表格新增：借阅/归还 / 信息是否齐全 / 重复拦截原因 / 最新证据与异常 | `/borrow-trace` 接口 |
| 审计轨迹时间线（详情 / 追溯） | 每条轨迹状态 from→to + 证据 + 异常原因 + 备注三栏并列展示 | `/borrow-records/:id/audit-trails` 与 borrow-trace 返回 |

> ✅ 以上 5 个视图均使用 borrow_records 主表与 borrow_audit_trails 审计表的同一份字段，无额外派生口径。

### 9.6 拦截留痕机制（办理/复核/归档被拦截时同样留痕）

**核心规则**：办理 / 复核 / 归档被信息不齐拦截时，**不仅返回 HTTP 200 + blocked:true**，还会**同步写入**：

| 写入位置 | 写入内容 |
|---|---|
| `borrow_records.latest_evidence` | 前端传入证据，或默认 `信息不齐拦截确认单_{id}.txt` |
| `borrow_records.latest_exception_reason` | 前端传入异常原因，或默认 `借阅登记、逾期处理信息不齐：缺失字段列表` |
| `borrow_records.remark` | `[拦截留痕] {操作人} 尝试 {办理/复核/归档}，因借阅登记/逾期处理信息不齐被拒绝，借阅记录停在原队列 {status}，缺失字段：{字段}` |
| `borrow_audit_trails` | **新增 1 条原状态→原状态轨迹**：`from_status = to_status = 当前状态`，`action_type = process/recheck/archive`，附带 `missing_fields_snapshot` 快照 |

**种子样例 br008**：借阅登记员漏填归还日期但直接提交核验 → 借阅审核主管李审核尝试办理 → 触发拦截 → 写入 latest_evidence=`信息不齐拦截确认单_br008.txt` + 审计轨迹 at009（`under_review → under_review`）。前端时间线会用琥珀色 ring 高亮该条拦截记录，显示 `🛑 办理核验（拦截·停原队列）`，并展示操作时刻缺失字段快照。

**前后端数据同源**：操作（成功 or 拦截）后，ActionModal 的 `onSuccess` 回调均调用 `load()` 重新拉取详情和审计轨迹数据；列表页 `onSuccess` 重新请求列表与统计——确保操作按钮、状态、缺失字段、证据、异常原因始终来自最新 DB 状态，与审计轨迹口径一致。

### 9.7 拦截可操作闭环（信息不齐时仍可打开弹窗提交留痕）

**目标**：借阅记录信息不齐时，按钮**不灰掉**，用户仍可点击打开「拦截留痕弹窗」，提交证据/原因 → 后端拦截并留痕 → 前端弹窗显示拦截结果 → 用户确认后自动刷新，形成完整可操作闭环。

**前端改造**：

| 组件 | 改造内容 |
|---|---|
| **列表页 `getPermittedActions`** | 移除 `info_incomplete` 时的 `disabled:true`；按钮文字改为「办理核验·信息不齐将拦截留痕」/「复核·信息不齐将拦截留痕」/「归档·信息不齐将拦截留痕」，样式切换为灰色 `btn-secondary` 提示风险 |
| **详情页 ActionArea** | 三分区按钮在 `info_incomplete` 时仍可点击（非当前身份区域仍 `disabled`）；hint 文案改为「信息不齐，点击后仍可提交证据/原因，系统会拦截并写入审计轨迹（原状态→原状态），借阅记录停在原队列」 |
| **ActionModal `submit()`** | 接收 API 返回值，检测 `blocked:true` 后**不关闭弹窗**，而是在弹窗顶部展示琥珀色拦截结果面板（含借阅记录ID、状态、缺失字段、已回写证据/异常原因、拦截说明）；底部按钮改为「知道了，刷新数据」，点击后调用 `onSuccess()` 刷新父组件数据再关闭 |
| **API 层 `request()`** | HTTP 200 且 `blocked:true` 时**不 throw 错误**，把完整响应数据返回给调用方；确保上层组件可正常处理拦截结果 |
| **追溯页样例** | 新增 br008（办理拦截）、br009（复核拦截）、br010（归档拦截）快捷样例；关联借阅记录表格展示最近异常、最新证据、缺失字段中文映射；审计时间线琥珀色 ring 高亮拦截记录，操作时刻 `missing_fields_snapshot` 以标签块形式展示 |

**后端响应统一结构**（HTTP 200 + blocked:true）：

```json
{
  "borrow_record_id": "br008",
  "status": "under_review",
  "error": "借阅登记、逾期处理信息不齐，借阅记录停在原队列，不能办理核验",
  "info_missing_fields": ["return_date", "overdue_fee_paid_proof"],
  "latest_evidence": "信息不齐拦截确认单_br008.txt",
  "latest_exception_reason": "借阅登记、逾期处理信息不齐：return_date、overdue_fee_paid_proof",
  "stay_in_queue": true,
  "blocked": true,
  "block_action": "process",
  "block_action_label": "办理核验",
  "info_incomplete": true,
  "remark": "[拦截留痕] 李审核 尝试 办理核验，因借阅登记/逾期处理信息不齐被拒绝，借阅记录停在原队列 under_review，缺失字段：return_date、overdue_fee_paid_proof",
  "updated_at": "2026-06-17T10:30:00Z"
}
```

**种子样例（3 类拦截全覆盖）**：

| 借阅记录ID | 拦截类型 | 当前状态 | 缺失字段 | 审计轨迹 |
|---|---|---|---|---|
| br008 | 办理核验拦截 | `under_review` | return_date、overdue_fee_paid_proof | at009 `under_review → under_review` |
| br009 | 复核拦截 | `reviewed` | return_date、overdue_fee_paid_proof | at011 `reviewed → reviewed` |
| br010 | 归档拦截 | `reviewed` | return_date、overdue_fee_paid_proof | at013 `reviewed → reviewed` |

**数据同源保证**：所有拦截响应返回的 `latest_evidence` / `latest_exception_reason` / `status` / `info_missing_fields` 均来自 `WriteIncompleteBlockTrace` 事务写入后即时读取的最新值；前端 onSuccess 回调统一重新拉取，确保列表、详情、追溯、审计轨迹四方数据完全一致。
