# 知识产权代理所-批量导入后校验年费缴纳单系统

围绕知识产权代理所真实岗位协作设计的年费缴纳单校验系统，覆盖批量导入、三方角色流转、复核意见、异常补正全流程。前端基于 Next.js App Router，后端基于 Rust + Axum + SQLite，本地一键运行。

---

## 一、角色边界与权限矩阵

| 角色 | 账号 | 密码 | 页面/接口权限 | 操作入口 |
|---|---|---|---|---|
| 年费缴纳登记员 (registrar) | `registrar` | `password` | 发起登记 / 批量导入 / 查看所有单据 / 对「异常回传」提交补正 | 首页队列 → 详情页（状态为异常回传时出现【提交补正】按钮）；左侧「批量导入」导航 |
| 年费缴纳审核主管 (supervisor) | `supervisor` | `password` | 办理签收 / 退回补正 / 查看所有单据 | 详情页（状态为待签收时出现【办理签收】与【退回补正】按钮） |
| 知识产权代理所复核负责人 (reviewer) | `reviewer` | `password` | 复核归档 / 查看所有单据 | 详情页（状态为签收完成时出现【复核归档】按钮） |

> **越权保护**：详情页操作区按 `角色 × 状态` 矩阵做双重判定，不满足条件的组合统一显示「当前角色无操作权限」，无任何隐藏入口。

---

## 二、状态限定

系统只允许三种状态，其余中间结果通过 `processing_traces` 轨迹追踪：

| 状态值 | 中文名 | 说明 |
|---|---|---|
| `pending_signoff` | 待签收 | 登记完成后初始状态；被退回补正后又恢复 |
| `exception_return` | 异常回传 | 主管退回后进入，等待登记员补正 |
| `signoff_completed` | 签收完成 | 主管办理签收后进入，等待复核归档 |

状态流转图：
```
[登记/导入] → pending_signoff
     ↓主管办理签收
signoff_completed → [复核归档]
     ↓主管退回补正
exception_return → [登记员提交补正] → pending_signoff
```

---

## 三、五类演示场景（SQLite Seed 自动注入）

首次启动后端时 `run_seed` 会清空并插入 **5 条年费缴纳单**，覆盖全部业务场景，便于演示流转：

| # | 单号 (order_no) | 场景 scenario | 状态 status | 说明 |
|---|---|---|---|---|
| 1 | AF-YYYYMM-0001 | `smooth` 顺利 | `signoff_completed` | 流程完整、凭证齐全、金额对平 — 演示"复核归档"入口 |
| 2 | AF-YYYYMM-0002 | `missing_evidence` 缺证据 | `pending_signoff` | 证据数量 < 阈值，主管需判断是否退回 |
| 3 | AF-YYYYMM-0003 | `overdue` 逾期 | `pending_signoff` | 缴费日已超过截止日，带滞纳金，异常高亮 |
| 4 | AF-YYYYMM-0004 | `return_correction` 退回补正 | `exception_return` | 已被主管退回，登记员视角可演示【提交补正】 |
| 5 | AF-YYYYMM-0005 | `status_conflict` 状态冲突 | `pending_signoff` | 系统状态与外部记录不一致，`latest_exception_note` 备注冲突原因 |

同时 Seed 写入：
- 1 个 `import_batches` 批次（`BATCH-2026-001`，add 模式，5/5 成功）
- 5 条 `processing_traces` 对应每单的创建/导入轨迹
- 1 条 `correction_records` 用于场景 4（退回补正单）
- 2 条 `attachments` 模拟缴费凭证附件
- 2 条 `failure_records` 用于场景 3/5 的失败原因入库

---

## 四、SQLite Seed 与 数据落库

- **数据库文件**：`backend/data/app.db`（首次启动自动创建）
- **Schema**：`backend/src/schema.sql`，含以下表：

| 表名 | 用途 | 关键字段 |
|---|---|---|
| `users` | 用户与角色 | `role` ∈ {registrar, supervisor, reviewer} |
| `annual_fee_orders` | 年费缴纳单主表 | `status` 三态 + `scenario` 五场景 + `import_batch_id` + `latest_exception_note` |
| `import_batches` | 批量导入批次 | `mode` (add/overwrite/conflict_check) + `retry_of_batch_id` (重试关联) |
| `import_batch_items` | 批量导入明细 | `result` (success/fail/conflict) + `action_taken` + `fail_reason` + `original_batch_item_id` (重试溯源) |
| `processing_traces` | 处理轨迹 | `action` (create/import/signoff/return/correct/review/archive/reject) + `opinion` + `audit_note` + `handler_name` |
| `correction_records` | 补正记录 | `correction_reason` + `correction_deadline` + `correction_content` |
| `review_records` | 复核归档 | `review_opinion` + `review_result` (pass/reject/archive) + `archived` |
| `attachments` | 附件入库 | `category` (voucher/evidence/correction/review) |
| `failure_records` | 失败原因入库 | `failure_type/reason/detail` + `retry_count` + `resolved` + 关联 order_id 或 batch_item_id |

> **统计口径保证一致**：首页摘要卡片、队列筛选计数、详情页各区块计数均直接从上述表聚合查询，无重复口径。

---

## 五、补正入口指引

以 **退回补正 (return_correction)** 场景为例演示完整链路：

1. 登录 → 账号 `registrar` / 密码 `password`
2. 首页 → 状态筛选 Tab 切到「异常回传」→ 点击单号进入详情
3. 详情页底部操作区出现红色【提交补正】按钮（**只有登记员 + 异常回传状态**才会出现）
4. 弹出框填写：
   - 补正内容（必填）
   - 补正截止日（默认 3 天后，可改）
   - 凭证号 / 缴费日期 / 缴费金额（选填）
   - 附件分类（模拟）
5. 提交成功后，状态自动回到「待签收」，轨迹新增一条 `correct` 动作，附处理意见

> **主管退回**：用 `supervisor` 登录 → 打开任意「待签收」单 → 【退回补正】按钮 → 填写退回原因 + 补正截止日 + 处理意见 → 状态流转为「异常回传」。

> **复核归档**：用 `reviewer` 登录 → 打开场景 1（smooth，已签收完成）→【复核归档】→ 选 pass/reject + 复核意见 → 记录入库。

---

## 六、批量导入：新增 / 覆盖 / 冲突

左侧导航「批量导入」（仅 registrar 可见）：

### 导入模式
- **新增 (add)**：已存在单号 → 跳过并标为 fail，返回原因"单号已存在"
- **覆盖 (overwrite)**：已存在单号 → 更新，action_taken=update；不存在 → 插入
- **冲突检测 (conflict_check)**：已存在单号 → 仅标为 conflict，不做任何写入

### 逐条结果
导入接口 `POST /api/orders/batch-import` 返回 `ImportResultRow[]`，前端按三 Tab 展示：

| Tab | 过滤条件 | 显示列 |
|---|---|---|
| 全部 | - | 行号 / 单号 / 专利号 / 结果(success/fail/conflict) / 动作 / 失败原因 |
| 成功 | result=success | - |
| 失败 | result=fail | 高亮显示失败原因，可勾选后【重试勾选的失败项】 |
| 冲突 | result=conflict | 提示"切换到覆盖模式" |

### 失败重试记录不丢失
- 点击【重试勾选的失败项】后，`import_batches.retry_of_batch_id` 指向源批次
- `import_batch_items.original_batch_item_id` 追溯到首次失败的明细行
- 重试次数写入 `failure_records.retry_count`

### CSV 模板
```
order_no,patent_no,patent_name,applicant,fee_year,fee_amount,due_date,scenario
AF-2026-DEMO-001,CN202310123456.7,一种图像识别方法,北京智慧科技有限公司,4,1200,2026-07-15,smooth
AF-2026-DEMO-002,CN202220987654.3,节能空调控制系统,深圳绿色能源集团,5,1800,2026-07-20,missing_evidence
```

---

## 七、本地运行说明

### 端口占位符
| 模块 | 端口 | 地址占位符 |
|---|---|---|
| 前端 Next.js | **3005** | `http://localhost:3005` |
| 后端 Axum | **8005** | `http://localhost:8005` |

> CORS 白名单已在后端硬编码为 `http://localhost:3005` 和 `http://127.0.0.1:3005`；前端 `NEXT_PUBLIC_API_BASE` 默认 `http://localhost:8005`。

### 步骤 1：启动后端（Rust 1.74+）

```bash
cd backend
cargo run
# 首次会自动：
#   - 创建 backend/data/app.db
#   - 执行 schema.sql 建表
#   - 执行 run_seed 插入演示账号与数据
# 监听 0.0.0.0:8005
```

访问健康检查（无鉴权）：
```bash
curl http://localhost:8005/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"username":"registrar","password":"password"}'
```

### 步骤 2：启动前端（Node 18+）

```bash
cd frontend
npm install
npm run dev
# 准备就绪 → http://localhost:3005
```

### 步骤 3：跑通演示流转（按此顺序体验）

1. 打开 `http://localhost:3005/login` → 点击【年费缴纳登记员】一键登录
2. 首页「年费提醒 / 缴费确认 / 凭证回写」三张摘要卡片可点击跳详情
3. 状态切到「异常回传」→ 点开 #4 单 → 详情页底部【提交补正】→ 填写后提交
4. 顶部「切换角色(演示)」→ 切到【年费缴纳审核主管】
5. 打开 #2 单（缺证据，待签收）→ 【退回补正】→ 填原因 + 截止日
6. 打开 #3 单（逾期）→ 【办理签收】→ 填处理意见
7. 切角色到【知识产权代理所复核负责人】
8. 打开 #1 单（已签收完成）→ 【复核归档】→ 选 pass + 复核意见
9. 切回登记员 → 左侧「批量导入」→ 选冲突检测 → 粘贴两行包含已有单号的数据 → 查看逐条结果 → 勾选失败项重试

---

## 八、接口清单

所有接口前缀 `http://localhost:8005/api`，请求头 `Authorization: Bearer <token>`（除登录外）。

| Method | Path | 角色 | 说明 |
|---|---|---|---|
| POST | `/auth/login` | 公开 | 登录，返回 `{token, user}` |
| GET | `/auth/me` | 已登录 | 获取当前用户信息 |
| GET | `/orders` | 全员 | 年费缴纳单队列（?status=pending_signoff 过滤） |
| GET | `/orders/summary` | 全员 | 摘要：年费提醒 / 缴费确认 / 凭证回写 |
| POST | `/orders` | registrar+ | 新建缴纳单 |
| POST | `/orders/batch-import` | registrar+ | 批量导入，返回逐条结果 |
| GET | `/orders/:id` | 全员 | 缴纳单详情（聚合） |
| POST | `/orders/:id/signoff` | supervisor 唯一 | 办理签收 → status=signoff_completed |
| POST | `/orders/:id/return` | supervisor 唯一 | 退回补正 → status=exception_return + 写入 correction_records |
| POST | `/orders/:id/correct` | registrar 唯一 | 提交补正 → status=pending_signoff |
| POST | `/orders/:id/review` | reviewer 唯一 | 复核归档 → 写入 review_records |
| GET | `/orders/:id/traces` | 全员 | 该单处理轨迹（按时间轴显示） |
| GET | `/orders/:id/failures` | 全员 | 该单失败原因列表 |
| GET | `/batches/:id/items` | 全员 | 导入批次明细（含重试关联） |

---

## 九、审计字段核验

演示时可在详情页「处理轨迹」区块核对以下审计字段：

- **责任人 handler_name**：每条轨迹记录操作人的真实姓名（非 username）
- **截止时间 correction_deadline**：退回补正 & 提交补正都强制关联截止日
- **处理意见 opinion**：办理签收 / 退回补正 / 复核归档 三步必填
- **审计备注 audit_note**：选填字段，轨迹中独立列展示，不与 opinion 混用
- **失败原因 fail_reason**：批量导入逐条入库 + 重试次数

---

© 知识产权代理所年费缴纳单校验系统 · Next.js App Router + Rust Axum + SQLite
