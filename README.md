# 航空地服 - 批量导入后校验特殊服务单系统

本系统用于航空地服场景下，将特殊旅客、服务预约和到达交接三类特殊服务单串成闭环，在批量导入后进行校验，重点验证补正、办理、复核三段动作。

## 技术栈

- **前端**: Lit + Vite + TypeScript
- **后端**: Rust + Axum (Tokio 异步)
- **数据库**: SQLite (rusqlite + bundled)

## 端口 & CORS 配置说明

| 服务 | 端口 | 说明 |
|------|------|------|
| 前端 | `3006` | Vite 开发服务器，通过 Vite 代理将 `/api` 转发到 `http://localhost:8006` |
| 后端 | `8006` | Axum HTTP 服务，CORS 白名单仅放行 `http://localhost:3006` |

### CORS 详细配置

**后端 CORS（[main.rs#L52-L56](file:///Users/echo/Desktop/zqzl/yannis3213/trae-123-6/backend/src/main.rs#L52-L56)）**：
```rust
let allowed_origin: HeaderValue = "http://localhost:3006".parse().unwrap();
let cors = CorsLayer::new()
    .allow_origin(AllowOrigin::exact(allowed_origin))
    .allow_methods(AllowMethods::any())
    .allow_headers(AllowHeaders::any());
```
- `allow_origin`：**仅允许 `http://localhost:3006`**，严格匹配（非全开放）
- `allow_methods` / `allow_headers`：允许任意 HTTP 方法和请求头，便于前后端调试

**前端代理（[vite.config.ts#L3-L11](file:///Users/echo/Desktop/zqzl/yannis3213/trae-123-6/frontend/vite.config.ts#L3-L11)）**：
```typescript
server: {
  port: 3006,
  proxy: {
    '/api': {
      target: 'http://localhost:8006',
      changeOrigin: true,
    },
  },
}
```
- API 基地址：前端所有接口调用使用相对路径 `/api/*`（[api.ts#L13](file:///Users/echo/Desktop/zqzl/yannis3213/trae-123-6/frontend/src/utils/api.ts#L13-L13)）
- 代理转发：`http://localhost:3006/api/*` → `http://localhost:8006/api/*`
- 同源策略：浏览器感知不到跨域，CORS 规则仅在直接访问后端 8006 端口时生效

**前端 API 基地址（[api.ts#L13](file:///Users/echo/Desktop/zqzl/yannis3213/trae-123-6/frontend/src/utils/api.ts#L13-L13)）**：
```typescript
const API_BASE = '/api';
```
无需配置后端地址，完全依赖 Vite 代理。

## 快速开始

### 1. 启动后端

```bash
cd backend
cargo run
```

后端服务启动后，会自动创建 SQLite 数据库并 **seed 演示数据**（当 `orders` 表为空时触发，逻辑见 [main.rs#L38-L48](file:///Users/echo/Desktop/zqzl/yannis3213/trae-123-6/backend/src/main.rs#L38-L48)）。

**配置位置**：
- 数据库文件目录：`backend/data/special_service.db`
- 建表 SQL：[db.rs#L58-L130](file:///Users/echo/Desktop/zqzl/yannis3213/trae-123-6/backend/src/db.rs#L58-L130)
- Seed 逻辑：[seed.rs](file:///Users/echo/Desktop/zqzl/yannis3213/trae-123-6/backend/src/seed.rs)，包含 3 个用户 + 4 条订单 + 附件 + 初始审计

如需强制重新 seed，请删除数据库目录后重启：

```bash
rm -rf backend/data && cd backend && cargo run
```

### 2. 启动前端

```bash
cd frontend
npm install
npm run dev
```

### 3. 访问系统

打开浏览器访问: http://localhost:3006

## 演示账号 & 权限矩阵

三个身份，默认密码均为 `123456`。登录入口：首页「模拟登录」选择账号，或通过 `/api/simulate-user` 直接获取 token。

| 账号 | 身份 | 职责 | 可执行动作（Action） | 可操作状态 | 前置条件：当前处理人角色 |
|------|------|------|------|------|------|
| `check_in_agent` | 值机员（李明） | 维护入口数据，执行补正 | 补正 (`correction`) | 核验失败 / 待核验 | `check_in_agent` |
| `baggage_supervisor` | 行李主管（王芳） | 核对过程，执行办理或退回 | 办理 (`processing`) / 退回 (`reject`) | 待核验 | `baggage_supervisor` |
| `station_manager` | 站点经理（张伟） | 确认结果，复核通过或退回 | 复核 (`review`) / 退回 (`reject`) | 待核验 | `station_manager` |

## 四类演示数据

**配置位置**：Seed 数据定义在 [seed.rs](file:///Users/echo/Desktop/zqzl/yannis3213/trae-123-6/backend/src/seed.rs)，启动时自动写入（orders 表为空时触发）。

**字段格式统一说明**：
- `difference_fields`：JSON 数组，如 `["wheelchair_type", "special_meal"]`
- `online_data` / `import_data`：JSON 对象，如 `{"wheelchair_type": "manual", "special_meal": true}`
- `current_handler_role`：角色枚举字符串，`check_in_agent` / `baggage_supervisor` / `station_manager`
- `last_action_phase`：动作阶段字符串，`correction` / `processing` / `review` / `reject`
- 所有时间字段：ISO8601 格式字符串（RFC3339），如 `"2024-06-15T10:30:00+08:00"`

系统预置了 4 条特殊服务单，覆盖不同状态、服务类型、当前处理人角色、及是否存在线上/导入差异：

### 1. SSO-2024-001 · 待核验（特殊旅客）

| 字段 | 值 | 数据格式示例 |
|------|-----|-------------|
| **状态** | 待核验 `pending_verification` | `status: "pending_verification"` |
| **服务类型** | 特殊旅客 | `service_type: "special_passenger"` |
| **优先级** | 高 | `priority: "high"` |
| **责任人 / 当前处理人** | 值机员-李明 / 值机员李明（当前处理人角色：`check_in_agent`） | `current_handler_role: "check_in_agent"` |
| **线上 vs 导入差异** | ✅ 存在 3 处差异：`wheelchair_type`（轮椅类型）、`special_meal`（特殊餐食）、`meal_type`（餐食类型） | `difference_fields: ["wheelchair_type", "special_meal", "meal_type"]` |
| **异常标签** | 轮椅旅客、无人陪伴 | `abnormal_tags: ["轮椅旅客", "无人陪伴"]` |
| **导入来源** | 批量导入-20240615批次 | `import_source: "批量导入-20240615批次"` |
| **最近动作** | 初始 seed（未执行任何动作） | `last_action_phase: null`, `last_action_by: null` |
| **版本号** | 初始版本 | `version: 1` |
| **演示场景** | 作为值机员登录 → 执行【补正】，流转至行李主管办理 | |

**online_data / import_data 示例**：
```json
{
  "online_data": {"wheelchair_type": "manual", "special_meal": true, "meal_type": "normal"},
  "import_data": {"wheelchair_type": "electric", "special_meal": false, "meal_type": "vegetarian"}
}
```

### 2. SSO-2024-002 · 待核验（服务预约）

| 字段 | 值 | 数据格式示例 |
|------|-----|-------------|
| **状态** | 待核验 `pending_verification` | `status: "pending_verification"` |
| **服务类型** | 服务预约（特殊餐食） | `service_type: "service_appointment"` |
| **优先级** | 中 | `priority: "medium"` |
| **责任人 / 当前处理人** | 行李主管-王芳 / 行李主管-待办理（当前处理人角色：`baggage_supervisor`） | `current_handler_role: "baggage_supervisor"` |
| **线上 vs 导入差异** | ✅ 数据完全一致，无差异字段 | `difference_fields: []` |
| **异常标签** | 无 | `abnormal_tags: []` |
| **导入来源** | 批量导入-20240615批次 | `import_source: "批量导入-20240615批次"` |
| **最近动作** | 初始 seed（未执行任何动作） | `last_action_phase: null`, `last_action_by: null` |
| **版本号** | 初始版本 | `version: 1` |
| **演示场景** | 作为行李主管登录 → 执行【办理】，流转至站点经理复核 | |

### 3. SSO-2024-003 · 核验失败（到达交接）

| 字段 | 值 | 数据格式示例 |
|------|-----|-------------|
| **状态** | 核验失败 `verification_failed` | `status: "verification_failed"` |
| **服务类型** | 到达交接（VIP 转机） | `service_type: "arrival_transfer"` |
| **优先级** | 高 | `priority: "high"` |
| **责任人 / 当前处理人** | 站点经理-张伟 / 值机员-待补正（当前处理人角色：`check_in_agent`） | `current_handler_role: "check_in_agent"` |
| **线上 vs 导入差异** | ✅ 存在差异：`vip_level`（VIP 等级）、`baggage_count`（行李件数） | `difference_fields: ["vip_level", "baggage_count"]` |
| **退回原因** | VIP等级与系统不符，请核实旅客会员等级信息 | `reject_reason: "VIP等级与系统不符..."` |
| **异常标签** | VIP旅客、转机时间紧 | `abnormal_tags: ["VIP旅客", "转机时间紧"]` |
| **导入来源** | 线上申请 | `import_source: "线上申请"` |
| **最近动作** | 初始 seed（模拟退回动作） | `last_action_phase: "reject"`, `last_action_by: "站点经理-张伟"` |
| **版本号** | 已退回一次 | `version: 2` |
| **演示场景** | 作为值机员登录 → 执行【补正】入口；或作为站点经理看最终审计 | |

**online_data / import_data 示例**：
```json
{
  "online_data": {"vip_level": "gold", "baggage_count": 2},
  "import_data": {"vip_level": "platinum", "baggage_count": 3}
}
```

### 4. SSO-2024-004 · 核验完成（特殊旅客）

| 字段 | 值 | 数据格式示例 |
|------|-----|-------------|
| **状态** | 核验完成 `verification_completed` | `status: "verification_completed"` |
| **服务类型** | 特殊旅客（盲人+导盲犬） | `service_type: "special_passenger"` |
| **优先级** | 低 | `priority: "low"` |
| **责任人 / 当前处理人** | 站点经理-张伟 / 已完成（当前处理人角色：`station_manager`） | `current_handler_role: "station_manager"` |
| **线上 vs 导入差异** | ✅ 数据完全一致 | `difference_fields: []` |
| **办理结果** | 核验通过，服务已安排妥当，导盲犬证明文件齐全 | `result: "核验通过，服务已安排妥当..."` |
| **异常标签** | 盲人旅客 | `abnormal_tags: ["盲人旅客"]` |
| **导入来源** | 批量导入-20240610批次 | `import_source: "批量导入-20240610批次"` |
| **最近动作** | 初始 seed（模拟复核通过） | `last_action_phase: "review"`, `last_action_by: "站点经理-张伟"` |
| **版本号** | 补正→办理→复核，共 3 次 | `version: 4` |
| **演示场景** | 查看审计轨迹 Tab，观察补正→办理→复核的完整闭环链路 | |

## 补正入口说明

值机员（`check_in_agent`）身份登录后，可以对 **核验失败** 或 **待核验且当前处理人角色为 check_in_agent** 的单据执行补正操作。

### 批量补正入口

1. 登录后进入【单据列表】Tab
2. 勾选需要补正的单据（列表 checkbox）
3. 点击顶部黄色 **【批量补正】** 按钮
4. 弹窗展示批量结果：每条单据含审计人、角色、动作阶段、差异字段快照

### 单笔补正入口

1. 在列表页每条单据操作列点击黄色 **【补正】** 按钮
2. 或进入详情页 → 右上角侧边栏点击 **【补正】** 按钮
3. 确认后写入审计备注，状态流转回「待核验」，当前处理人切换为行李主管

### 补正后的状态流转

补正后：`status = pending_verification`，`current_handler = 行李主管-待办理`，`current_handler_role = baggage_supervisor`，version +1，审计日志落库。

---

## 动作阶段 & 状态流转

### 四段动作（ActionPhase）

| 动作枚举值 | 中文名称 | 执行角色 | 目标状态 | 下一处理人 |
|------|------|------|------|------|
| `correction` | 补正 | 值机员 | `pending_verification` 待核验 | 行李主管 |
| `processing` | 办理 | 行李主管 | `pending_verification` 待核验 | 站点经理 |
| `review` | 复核 | 站点经理 | `verification_completed` 核验完成 | 已完成（结束） |
| `reject` | 退回 | 行李主管 / 站点经理 | `verification_failed` 核验失败 | 值机员 |

### 闭环流程图

```
[待核验] ──办理──▶ [待核验] ──复核──▶ [核验完成]  
    │                  │                  
    │                  └──退回─┐         
    └──退回─┐                ▼           
           ▼            [核验失败]           
      [核验失败]            │            
           │               │补正         
           └──补正──┐      │            
                    ▼      ▼            
                 [待核验]  ←─┘           
```

---

## 主要功能

### 1. 单据列表 Tab

- 顶部 4 张统计卡片：全部 / 待核验 / 核验失败 / 核验完成
- 筛选：状态、服务类型、优先级、关键字（单号/旅客/航班）
- 批量操作条：批量补正 / 批量办理 / 批量复核 / 批量退回（根据登录身份 + 当前处理人角色动态显示）
- 单行操作列：
  - 【详情】按钮
  - 角色化动作按钮：补正（黄）/ 办理（蓝）/ 复核（绿）/ 退回（红）（根据 角色+状态+当前处理人角色 三重校验）
- 当前处理人列：显示姓名 + 角色中文标签
- 分页：10 条/页

### 2. 批量操作历史 Tab

- 卡片式列表，显示批次号、动作阶段彩色 tag、操作人+角色、操作时间、成功/总数、失败数
- 点击卡片打开【批量操作详情弹窗】：
  - 头部：批次号、操作人、动作阶段 tag、成功/总数、时间、备注
  - 明细表格：单据号、状态（成功/失败 tag）、操作人+角色、差异字段黄色 tag、退回原因（红）、办理结果（绿）、失败信息

### 3. 详情页四大 Tab

| Tab | 展示内容 |
|------|------|
| **基本信息** | 旅客信息、服务类型、航班、优先级、状态横幅（最近动作+操作人+时间+当前处理人角色）、结果、退回原因、审计备注、**差异字段快照 tag** |
| **数据对比** | 线上数据 vs 导入数据双栏对比，差异字段黄色高亮背景 |
| **附件** | 文件名、类型、大小、上传人、上传时间 |
| **审计轨迹** | 完整链路：operator_id（8位 UUID）+ 操作人 + 角色 tag + **动作阶段彩色 tag** + 状态变更 + 处理人变更（old→new）+ **退回原因**（红）+ **办理结果**（绿）+ **差异字段快照 tag**（黄） |

详情页右侧边栏：角色化动作按钮（补正/办理/复核/退回），提交时通过 `Authorization: Bearer <token>` 携带真实身份。

---

## API 接口清单

所有接口前缀：`/api`。所有写操作（POST）均需携带 `Authorization: Bearer <login_token>`。

### 认证 & 用户

| 方法 | 路径 | 鉴权 | 说明 |
|------|------|------|------|
| POST | `/login` | ❌ | 账号密码登录，body: `{ username, password }`，返回 `{ user, token }` |
| POST | `/simulate-user` | ❌ | 演示环境模拟登录，body: `{ username }`，跳过密码 |
| GET | `/users` | ❌ | 获取 3 个演示账号列表，展示角色和 display_name |
| GET | `/health` | ❌ | 健康检查返回 "OK" |

### 单据 & 动作

| 方法 | 路径 | 鉴权 | 说明 |
|------|------|------|------|
| GET | `/orders` | ❌ | 单据列表分页，query: `page`, `page_size`, `status`, `service_type`, `priority`, `keyword` |
| GET | `/orders/:id` | ❌ | 单据详情（含 attachments 和 audit_logs 关联数组） |
| **POST** | **`/orders/:id/action`** | ✅ | **单个动作执行**。body: `{ action_type, remark?, reject_reason?, result? }`。`action_type` ∈ `correction` / `processing` / `review` / `reject`。权限不足返回 400，携带 操作人、状态、next_handler、version 信息 |
| **POST** | **`/orders/batch/action`** | ✅ | **批量动作执行**。body: `{ order_ids: [...], action_type, remark?, reject_reason?, result? }`。先校验外键再逐条落库 `batch_operations` + `batch_operation_items` |
| GET | `/orders/:id/audit-logs` | ❌ | 单据审计日志列表 |
| GET | `/orders/:id/attachments` | ❌ | 单据附件列表 |
| GET | `/orders/:id/diff-snapshot` | ❌ | **差异快照读取**：返回 `{ difference_fields, online_data, import_data }` 或审计日志中保留的差异快照 JSON |

### 批量历史

| 方法 | 路径 | 鉴权 | 说明 |
|------|------|------|------|
| GET | `/batch-operations` | ❌ | **批量操作历史列表**，按时间倒序，query: `page`, `page_size`。每条含批次号、操作人、动作阶段、成功/失败数量、备注 |
| GET | `/batch-operations/:id` | ❌ | **批量操作明细**：主记录 + 关联 items[]，每条 item 含单据号、status、reject_reason、process_result、difference_fields、真实审计人 |

### 统计

| 方法 | 路径 | 鉴权 | 说明 |
|------|------|------|------|
| GET | `/statistics` | ❌ | 统计 `{ total, pending, failed, completed }` |

---

## Token 认证 & 真实操作人写入

所有动作接口（`/orders/:id/action`、`/orders/batch/action`）均校验：

1. **Header 提取**：从 `Authorization: Bearer <token>` 提取 token 字符串
2. **auth_tokens 表校验**：查询 `auth_tokens` 表，判断 token 是否存在且未过期（24 小时有效期）
3. **真实操作人写入**：
   - `audit_logs.operator` / `operator_role` / `operator_id` 写入从 token 解析的用户信息
   - `special_service_orders.last_action_by` / `last_action_phase` / `last_action_at` 实时更新
   - `batch_operations.operator` / `operator_role`、`batch_operation_items.operator` 写入真实用户
4. **version 乐观锁**：每次执行 `version += 1`
5. **下一处理人自动计算**：根据动作类型切换 `current_handler_role`（check_in_agent ↔ baggage_supervisor ↔ station_manager ↔ 已完成）

---

## SQLite 数据库 Schema（8 张表）

### 1. `users` — 用户表

| 字段 | 类型 | 说明 |
|------|------|------|
| id | TEXT PK | UUID |
| username | TEXT UNIQUE | 登录账号 |
| password_hash | TEXT | bcrypt 哈希，演示账号密码 `123456` |
| role | TEXT | `check_in_agent` / `baggage_supervisor` / `station_manager` |
| display_name | TEXT | 中文名，如「值机员-李明」 |
| created_at | TEXT | ISO8601 |

### 2. `auth_tokens` — Token 表

| 字段 | 类型 | 说明 |
|------|------|------|
| id | TEXT PK | UUID |
| token | TEXT UNIQUE | `token-<uuid>` 格式 |
| user_id | TEXT FK → users | 所属用户 |
| username | TEXT | 冗余 |
| role | TEXT | 冗余角色 |
| display_name | TEXT | 冗余中文名 |
| created_at | TEXT | 创建时间 |
| expires_at | TEXT | 过期时间（24h） |

### 3. `special_service_orders` — 特殊服务单主表

**配置位置**：建表 SQL 见 [db.rs#L78-L99](file:///Users/echo/Desktop/zqzl/yannis3213/trae-123-6/backend/src/db.rs#L78-L99)，数据行映射见 [db.rs#L199-L237](file:///Users/echo/Desktop/zqzl/yannis3213/trae-123-6/backend/src/db.rs#L199-L237)。

核心字段：
- **主键**: `id` (TEXT, UUID)
- **基本信息**: `order_no`, `passenger_name`, `passenger_id`, `flight_no`, `flight_date`
- **业务**: `service_type` (`special_passenger` / `service_appointment` / `arrival_transfer`), `priority` (`high` / `medium` / `low`), `deadline`, `status` (`pending_verification` / `verification_failed` / `verification_completed`)
- **处理人 & 责任人**: `current_handler`（展示名）, `current_handler_role`（角色枚举，用于权限校验：`check_in_agent` / `baggage_supervisor` / `station_manager`）, `responsible_person`
- **异常**: `abnormal_tags` (JSON 数组，`["轮椅旅客", "无人陪伴"]`)
- **数据来源**: `import_source`, `online_data` (JSON 对象), `import_data` (JSON 对象), `difference_fields` (JSON 数组，`["wheelchair_type", "special_meal"]`)
- **结果字段**: `result`, `reject_reason`, `audit_remark`
- **最近动作**: `last_action_phase` (`correction` / `processing` / `review` / `reject`), `last_action_by` (真实操作人中文名), `last_action_at` (ISO8601 时间戳)
- **版本控制**: `version`（每次操作 +1，乐观锁）
- **时间戳**: `created_at`, `updated_at`

### 4. `order_attachments` — 附件表

id, order_id, file_name, file_type, file_size, uploaded_by, uploaded_at

### 5. `audit_logs` — 审计轨迹表

完整链路日志，字段：

| 字段 | 说明 | 数据格式 |
|------|------|----------|
| operator_id | 用户 UUID（取前 8 位展示） | TEXT |
| operator / operator_role | 中文名 + 角色 | TEXT |
| action_phase | `correction` / `processing` / `review` / `reject` | TEXT |
| old_status / new_status | 状态变更前后 | TEXT / NULL |
| old_handler / new_handler | **处理人变更前后**，体现角色流转 | TEXT / NULL |
| remark | 审计备注 | TEXT / NULL |
| reject_reason | 退回原因（红色展示） | TEXT / NULL |
| process_result | 办理/复核结果（绿色展示） | TEXT / NULL |
| **difference_fields_snapshot** | **差异字段 JSON 快照**（黄色 tag 展示） | **JSON 对象**：`{ difference_fields: string[], online_data: object, import_data: object, action_at: string }`；兼容历史数组格式 `string[]` |
| created_at | 操作时间 | TEXT (ISO8601) |

**返回格式（当前 API）**：API 返回时统一规范化为 JSON 对象（[db.rs#L166-L192](file:///Users/echo/Desktop/zqzl/yannis3213/trae-123-6/backend/src/db.rs#L166-L192)），无论数据库存的是数组还是对象。

### 6. `batch_operations` — 批量操作主记录

| 字段 | 说明 |
|------|------|
| id (PK) / batch_no | `BATCH-YYYYMMDDHHmmss-8位随机` 格式 |
| operator / operator_role | 真实操作人 |
| action_phase | 本次批量的动作类型 |
| new_status | 目标状态 |
| total_count / success_count / failed_count | 计数统计 |
| remark | 批量备注 |
| created_at | 时间戳 |

### 7. `batch_operation_items` — 批量操作明细

外键 `batch_id` → `batch_operations.id`（级联删除约束）。

每条单据明细字段：

- order_id / order_no
- status: `success` / `failed`
- message: 执行结果文案
- **reject_reason**: 对应批次动作的退回原因
- **process_result**: 对应批次动作的办理结果
- **difference_fields**: **差异字段数组**（`string[]` 或 `null`），读取时自动兼容 JSON 字符串 / 数组 / 对象三种历史格式（[db.rs#L148-L163](file:///Users/echo/Desktop/zqzl/yannis3213/trae-123-6/backend/src/db.rs#L148-L163)）
- **operator / operator_role / action_phase**: 真实审计人 + 角色 + 动作阶段
- created_at

---

## 目录结构

```
trae-123-6/
├── backend/                      # Rust 后端（Axum）
│   ├── src/
│   │   ├── main.rs              # 入口 + 路由注册（端口 8006，CorsLayer 仅放行 http://localhost:3006）
│   │   ├── models.rs            # 数据模型 + ActionPhase 权限矩阵映射
│   │   ├── db.rs                # SQLite 操作（8 张表建表 / 动作执行 / 批量历史 / 差异快照）
│   │   ├── handlers.rs          # HTTP Handler + Token 解析 + JSON 响应
│   │   └── seed.rs              # 3 用户 + 4 单据 + 附件 + 初始审计 seed
│   ├── Cargo.toml
│   └── data/                    # SQLite 数据库文件目录
│
└── frontend/                     # Lit 3 前端（Vite 5 + TS）
    ├── src/
    │   ├── main.ts              # 入口
    │   ├── app.ts               # 根组件：登录页 ↔ 列表页 ↔ 详情页路由 + token 持久化
    │   ├── pages/
    │   │   ├── login-page.ts         # 模拟登录（3 个角色卡片）
    │   │   ├── order-list.ts         # 【单据列表】 + 【批量操作历史】 双 Tab + 动作按钮
    │   │   └── order-detail.ts       # 详情页 4 Tab + 角色化动作侧边栏
    │   ├── utils/
    │   │   ├── api.ts                # API 客户端：自动注入 Bearer token
    │   │   └── types.ts              # 类型 + ACTION_PHASE_LABELS + canDoOrderAction() 统一权限函数
    │   └── styles/
    │       └── global.css            # 全局样式（卡片 / 按钮 / tag / 弹窗 / 表格）
    ├── index.html
    ├── vite.config.ts           # 代理：/api → http://localhost:8006
    ├── tsconfig.json
    └── package.json
```
