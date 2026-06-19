# 宠物医院 · 批量导入后校验寄养申请系统

> 从兽医师接手寄养申请的那一刻开始，系统就检查材料和时限。
> 前端：**SolidStart**（端口 3005）；后端：**Rust + Axum**（端口 8005）；数据落本地 **SQLite**。

---

## 🚀 快速启动

### 1. 启动后端（Rust + Axum）

```bash
cd backend
cargo run          # 首次编译会拉取依赖，稍慢
# 监听地址：http://127.0.0.1:8005
# 首次启动自动：创建 data/pet_foster.db → 建表 → seed 四类演示数据
```

### 2. 启动前端（SolidStart）

```bash
cd frontend
npm install        # 首次需要安装
npm run dev        # 启动开发服务器，端口 3005
# 访问地址：http://localhost:3005
```

### 3. 登录系统（见下表「演示账号」）

---

## 🎯 功能落地点

| 功能域 | 位置 | 说明 |
|---|---|---|
| **寄养申请登记** | 顶部导航「寄养申请登记」 | 新增申请、概览卡片、线索筛选、状态切换 Tab |
| **过程核验** | 顶部导航「过程核验」 | 按「逾期 / 待签收 / 异常回传」分区展示，直接跳转办理 |
| **复核归档** | 顶部导航「复核归档」 | 待复核 / 退回中 / 已归档 三段分区 |
| **寄养申请台账** | 顶部导航「寄养申请台账」 | 按「线索编号」筛选，追踪健康检查 + 接回确认核验状态，沉淀处理结果 |
| **批量导入** | 顶部导航「批量导入」 | 示例数据内含失败场景（重复线索、年龄超范围、手机号过短），部分成功 / 失败均可查 |
| **批量审计记录** | 顶部导航「批量审计记录」 | 每次批量导入审计留痕，点开可看每条明细和错误原因 |
| **补正入口** | 顶部导航「补正入口」 | 异常申请、补正请求、状态冲突日志三合一；补正后状态返回待签收 |
| **申请详情页** | `/application/:id` | 状态流转操作区 + 补正请求列表 + **证据链 / 异常原因审计时间轴** |
| **系统设置** | 顶部导航「系统设置」 | 端口/CORS/数据版本统一可见链路：展示 API 基址、前端来源、后端允许来源、匹配验证；**配置初始化审计（config_init）** 完整展示初始化时间、操作人、原因、配置快照 JSON |

---

## 🔐 演示账号

| 账号 | 密码 | 角色 | 对应操作人 | ID |
|---|---|---|---|---|
| `vet01` | `vet123456` | 兽医师 veterinarian | 张医师 | `u001` |
| `vet02` | `vet123456` | 兽医师 veterinarian | 李医师 | `u002` |
| `admin` | `admin123456` | 复核员 reviewer | 王复核员 | `u003` |
| `nurse` | `nurse123456` | 办理员 handler | 赵护士 | `u004` |

> 登录后，与当前角色相关的寄养申请会在过程核验中自动筛选（例如登录 `vet01` 只看分配给张医师的申请）。

---

## 🧪 四类演示数据（SQLite Seed）

数据库首次启动即自动 seed，对应四条寄养申请，**每条都包含从创建到当前状态的全过程审计记录**，覆盖全部关键流程：

### ① 顺利流程（线索-2026-0001 · FA001）
- **状态**：`签收完成（signed）`
- **全过程审计（6 条）**：创建登记 → 分配张医师 → 健康检查通过 → 李医师带前手结果复核 → 接回确认 → 签收归档
- **核验点**：健康检查已通过 / 接回确认已确认 / 证据链完整（疫苗证、体检报告、血常规报告、电子签名）
- **证据链 JSON**：已完整存入 `audit_logs.evidence`
- **用途**：演示正常签收归档全流程 + 多人接力办理模式

### ② 缺证据 + 已逾期（线索-2026-0002 · FA002）
- **状态**：`待签收（pending_sign）` + `is_overdue=1`（已逾期） + **状态冲突**
- **全过程审计（6 条）**：创建登记 → 分配李医师 → 材料初审（缺疫苗证） → 第一次催办 → 第二次催办 → 逾期标记冲突
- **核验点**：健康检查 = **缺证据（missing）**，时限已过 3 天
- **冲突信息（主表三字段）**：
  - `last_conflict_reason`：签收前校验失败，缺少：健康检查报告未通过、接回确认未完成、缺少证据链上传
  - `last_correction_target`：李医师(u002)（当前处理人）
  - `last_preserved_status`：pending_sign
- **补正请求（1 条）**：`conflict_type=missing_evidence`，待处理
- **用途**：演示缺证据 + 时限逾期 + 状态冲突三重异常

### ③ 退回补正（线索-2026-0003 · FA003）
- **状态**：`异常回传（abnormal_return）`
- **全过程审计（5 条）**：创建登记 → 分配张医师 → 健康检查未通过 → 尝试签收失败（冲突） → 王复核员退回
- **核验点**：健康检查 = **未通过（rejected）**
- **退回意见**（SQLite 落地）：退回补正：宠物健康检查报告中血常规指标异常，需要重新提交
- **补正请求（1 条）**：`conflict_type=return`，目标补正人=张医师(u001)（当前处理人），待处理
- **补正字段**：health_check_report / blood_test_report / recheck_certificate
- **用途**：演示退回补正 → 补正入口处理 → 恢复待签收的全流程

### ④ 状态冲突（线索-2026-0004 · FA004）
- **状态**：`待签收（pending_sign）` + **状态冲突**
- **全过程审计（4 条）**：创建登记 → 分配张医师 → 材料初审中 → 李医师并发操作冲突
- **冲突场景**：张医师（u001）正在办理，李医师（u002）并发尝试签收，**未提供上一处理人结果**
- **冲突处理**：后端保留原值（pending_sign），返回 `need_correction_from = 张医师(u001)`（指向当前处理人）
- **冲突信息（主表三字段）**：
  - `last_conflict_reason`：状态冲突：当前处理人张医师(u001)与操作人李医师(u002)不一致，进入签收前必须检查上一处理人张医师的处理结果，上一结果未提供
  - `last_correction_target`：张医师(u001)
  - `last_preserved_status`：pending_sign
- **补正请求（1 条）**：`conflict_type=handler_conflict`，目标补正人=张医师(u001)（当前处理人），待处理
- **用途**：演示并发操作下的处理人冲突检测与保留原值机制

### 冲突类型一览（`correction_requests.conflict_type`）
| 类型 | 触发场景 | 补正目标 |
|---|---|---|
| `return` | 正常退回补正 | 当前处理人 |
| `handler_conflict` | 签收时处理人不一致且未提供前手结果 | 当前处理人 |
| `missing_evidence` | 签收时材料/健康/接回校验未通过 | 当前处理人 |
| `return_no_opinion` | 退回时未填退回意见 | 操作人自己 |
| `correction_no_reason` | 补正恢复待签收时未填补正原因 | 操作人自己 |

### 额外演示 · 批量导入历史记录
- **批次**：`寄养申请批量导入_20260615.xlsx`，共 8 条
- **结果**：成功 6 条 / 失败 2 条
- **失败原因**（SQLite 落地 `batch_import_items.error_message`）：
  - 行 7：字段校验失败（宠物年龄 45 岁超出范围）
  - 行 8：线索编号重复（线索-2026-0002 已存在）

---

## 📍 补正入口在哪里？

两种方式进入补正：

1. **顶部导航 → 补正入口**：集中展示 **异常申请 / 补正请求 / 状态冲突日志** 三合一，可筛选「与我相关 / 待处理 / 已解决」
   - 异常申请列表：展示所有异常（逾期/退回/冲突），直接跳转办理
   - 补正请求明细表：来自 `correction_requests` 表，含 **冲突类型**（`conflict_type`）、目标补正人、需补正字段
   - 状态冲突日志：来自 `audit_logs.status_conflict=1`，展示保留原值、冲突原因、补正通知对象

2. **申请详情页 → 状态流转操作区 → 📝 记录补正**：单条申请内直接补正，需填写 **补正原因**（未填会触发状态冲突保留原值）

补正完成后：
- `correction_requests.status = resolved`，记录 `resolved_at`
- 寄养申请状态自动从 `异常回传` 恢复为 `待签收`
- 主表 `last_conflict_reason / last_correction_target / last_preserved_status` 三字段清空
- 审计日志追加「补正完成」记录（`action_type=correction_resolved`）

---

## 🧱 状态流转规则（后端硬校验）

**三种状态（仅此三种）**：
- `pending_sign` → 待签收
- `abnormal_return` → 异常回传
- `signed` → 签收完成

**四类冲突检测（按优先级）**：

| 优先级 | 冲突类型 | 触发条件 | 补正目标 | 冲突标签 |
|---|---|---|---|---|
| 1 | 处理人冲突 | 签收时，操作人 ≠ 当前处理人 且 未提供 `previous_handler_result` | 当前处理人 | `handler_conflict` |
| 2 | 材料缺失 | 签收时，健康检查未通过 / 接回确认未完成 / 证据链未上传 | 当前处理人 | `missing_evidence` |
| 3 | 退回无意见 | 改为异常回传时，未填写 `return_opinion` | 操作人自己 | `return_no_opinion` |
| 4 | 补正无原因 | 改为待签收时，未填写 `correction_reason` | 操作人自己 | `correction_no_reason` |

**状态冲突核心行为**：
1. 状态**保留原值**，`preserved_status` = 原值
2. 主表三字段更新：`last_conflict_reason` / `last_correction_target` / `last_preserved_status`
3. `audit_logs` 写入冲突记录：`status_conflict=1` + `action_type=conflict_*` + `preserved_status` + `previous_handler_id`
4. `correction_requests` 新增一条待处理补正请求：`conflict_type` + `target_handler_id`
5. 接口返回 `conflict=true` + `need_correction_from` + `preserved_status` + `conflict_reason`

**正常流转时**：主表三字段自动清空（`last_conflict_* = NULL`）

**`/api/applications/:id/status` 冲突响应示例**：
```json
{
  "code": 0,
  "message": "success",
  "data": {
    "success": false,
    "conflict": true,
    "message": "操作失败：状态冲突：当前处理人张医师(u001)与操作人李医师(u002)不一致...",
    "need_correction_from": "张医师(u001)",
    "preserved_status": "pending_sign",
    "conflict_reason": "状态冲突：当前处理人张医师(u001)与操作人李医师(u002)不一致..."
  }
}
```

---

## 🔗 端口 / CORS / API 基址

| 项目 | 值 |
|---|---|
| **前端 SolidStart 端口** | `3005`（vite + app.config.ts 双配置 `strictPort: true`） |
| **后端 Axum 端口** | `8005`（`main.rs` 中 `127.0.0.1:8005`） |
| **前端 API 基址** | `http://127.0.0.1:8005`（`src/lib/api.ts` → `API_BASE_URL`） |
| **CORS 白名单**（后端） | `http://localhost:3005` + `http://127.0.0.1:3005`（见 `backend/src/main.rs` → `CorsLayer::new().allow_origin(...)`，前端「系统设置」页面可实时验证匹配状态） |
| **SQLite 路径** | `backend/data/pet_foster.db`（`rusqlite + bundled`，无需系统安装 sqlite） |

### 系统设置读取字段（`/api/config` → data.config）

`GET /api/config` 返回完整的配置审计链路，结构为 `{ config, init_audit, cors_match }`：

| 字段 | 来源（system_config.key） | 说明 |
|---|---|---|
| `frontend_port` | `frontend_port` | 前端端口，默认 `3005` |
| `backend_port` | `backend_port` | 后端端口，默认 `8005` |
| `api_base_url` | `api_base_url` | API 基址，默认 `http://127.0.0.1:8005` |
| `allowed_origins` | `allowed_origins` | CORS 白名单（JSON 数组），默认 `["http://localhost:3005","http://127.0.0.1:3005"]` |
| `data_version` | `data_version` | 数据版本号，用于标识 seed 版本 |
| `db_path` | `db_path` | SQLite 数据库文件路径 |
| `initialized_at` | `initialized_at` | 数据库初始化时间戳 |

### 配置审计快照（`/api/config` → data.init_audit）

来自 `audit_logs` 表中 `action_type='config_init'` 的第一条记录，包含：
- 操作人（`operator_id / operator_name`）
- 初始化时间（`created_at`）
- 初始化原因（`reason`）
- **配置快照 JSON**（`evidence`）：完整记录初始化时的全部配置项，用于审计追溯

### CORS 匹配验证（`/api/config` → data.cors_match）

后端根据请求头 `Origin` 实时计算，返回：

| 字段 | 说明 |
|---|---|
| `request_origin` | 本次请求的来源（浏览器 Origin 头） |
| `is_allowed` | 是否在白名单中（`true` = 跨域正常 / `false` = 浏览器会阻止） |
| `matched_origin` | 匹配到的白名单条目（未匹配则为 null） |

前端「系统设置」页面同时展示：前端本地配置、后端确认配置、CORS 白名单逐条匹配、一致性验证，形成**完整可追溯的配置可见链路**。

### 幂等建表 / 补种逻辑

所有数据库操作均为**幂等**，已有库也能补齐配置与审计数据：

- **建表**：所有 7 张表 + 7 个索引均使用 `CREATE ... IF NOT EXISTS`，重复执行安全
- **Seed 数据**：仅在 `foster_applications` 表为空时才插入演示数据，已有数据不受影响
- **system_config 补种**：每次启动检测 `system_config` 表是否有 `frontend_port` 记录，没有则插入 7 条默认配置
- **config_init 审计补种**：每次启动检测 `audit_logs` 是否有 `action_type='config_init'` 记录，没有则插入一条配置初始化审计快照

**结论**：任何时候启动后端，数据库都会自动补到「可用 + 可审计」的完整状态。

---

## 🗄️ SQLite Schema（7 张表 + 扩展字段）

| 表名 | 作用 | 关键字段 |
|---|---|---|
| `users` | 演示账号 | `id, username, password, role, real_name` |
| `foster_applications` | 寄养申请主表（**台账**） | `clue_no`（线索编号，唯一索引）、`status`、`health_check_status`、`pickup_confirm_status`、`current_handler`、`current_handler_name`（姓名冗余）、`deadline`、`is_overdue`、**`last_conflict_reason`**、**`last_correction_target`**、**`last_preserved_status`**（冲突三字段，列表页直接展示） |
| `audit_logs` | **审计日志**（所有操作全留痕） | `action`、`action_type`（动作分类）、`from_status → to_status`、`reason`（异常原因）、`evidence`（证据链 JSON）、`correction_target`（补正通知对象）、`previous_handler_id`（上一处理人ID）、`previous_result`（上一处理人结果）、`status_conflict`、**`preserved_status`**（冲突时保留的原值） |
| `correction_requests` | **补正请求**（退回/冲突时创建） | `target_handler`（目标补正人）、**`target_handler_id`**（目标补正人ID）、`reason`（退回/异常原因）、`field_list`（需补正字段 JSON）、**`conflict_type`**（冲突类型：return/handler_conflict/missing_evidence/...）、`status`、`resolved_at` |
| `batch_imports` | 批量导入批次头 | `total_count / success_count / failed_count` |
| `batch_import_items` | 批量导入明细（含失败原因） | `row_index`、`clue_no`、`success`、`error_message` |
| **`system_config`** | **系统配置**（端口/CORS/版本） | `key`（配置键，主键）、`value`（配置值）、`description`（说明）、`updated_at`；`/api/config` 接口读取此表 |

**索引**：`idx_foster_handler`（foster_applications.current_handler）、`idx_audit_conflict`（audit_logs.status_conflict）、`idx_correction_status`（correction_requests.status）

所有「异常原因」**均写入后端 SQLite**（audit_logs.reason / correction_requests.reason / batch_import_items.error_message / foster_applications.last_conflict_reason），绝不会只存在前端状态。

---

## 🌐 后端 API 一览

| 方法 | 路径 | 作用 |
|---|---|---|
| GET | `/api/health` | 健康检查 |
| POST | `/api/auth/login` | 登录（演示账号） |
| GET | `/api/applications?clue_no=?&status=?&overdue_only=?&health_check_status=?&pickup_confirm_status=?` | 列表（支持线索筛选，即台账查询） |
| POST | `/api/applications` | 新增寄养申请登记 |
| GET | `/api/applications/:id` | 申请详情（含健康检查/接回确认状态） |
| PUT | `/api/applications/:id/status` | **状态流转 + 冲突校验核心接口**（见上表演示） |
| GET | `/api/applications/:id/audit` | 审计时间轴 |
| GET | `/api/applications/:id/corrections` | 补正请求列表 |
| PUT | `/api/corrections/:id/resolve` | 标记补正完成（状态恢复待签收） |
| POST | `/api/batch/import` | 批量导入（返回部分成功/失败） |
| GET | `/api/batch/records` | 批量审计列表 |
| GET | `/api/batch/records/:id` | 批量审计明细（错误原因） |
| GET | `/api/config` | **系统配置**（前端/后端端口、CORS 白名单、数据版本、数据库路径、初始化时间） |

所有 API 统一响应格式：
```json
{ "code": 0, "message": "success", "data": { ... } }
```
`code != 0` 表示失败，`message` 为错误说明。

---

## ✅ 建议的体验路径

1. 启动后端 → 启动前端 → 登录 `vet01 / vet123456`
2. 打开「**寄养申请台账**」→ 按线索 `线索-2026-0003` 过滤 → 查看退回补正案例 → 点详情
3. 在详情页 → 尝试「**✅ 办理签收完成**」但不填证据链 → 观察 **状态冲突保留原值** + 提示补正
4. 去顶部「**补正入口**」→ 看到 3 类异常：逾期 / 退回补正 / 状态冲突 → 点「去办理 / 补正」处理
5. 打开「**批量导入**」→ 直接「📥 执行批量导入」（示例数据已内置 2 条失败 + 4 条成功）→ 查看部分成功/失败结果 → 去「批量审计记录」查看历史

Enjoy! 🐾
