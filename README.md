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

数据库首次启动即自动 seed，对应四条寄养申请，覆盖全部关键流程：

### ① 顺利流程（线索-2026-0001 · FA001）
- **状态**：`签收完成（signed）`
- **核验点**：健康检查已通过 / 接回确认已确认 / 证据链完整（疫苗证、体检报告、血常规报告、电子签名）
- **审计日志**：含完整证据链 JSON
- **用途**：演示正常签收归档流程

### ② 缺证据 + 已逾期（线索-2026-0002 · FA002）
- **状态**：`待签收（pending_sign）` + `is_overdue=1`（已逾期）
- **核验点**：健康检查 = **缺证据（missing）**，时限已过 1 天
- **异常原因**（已落地 SQLite，不仅存前端）：`缺少宠物疫苗接种证明原件照片`
- **审计日志**：含「逾期标记」记录，催办次数=2
- **用途**：演示缺证据 + 时限逾期双重异常

### ③ 退回补正（线索-2026-0003 · FA003）
- **状态**：`异常回传（abnormal_return）`
- **核验点**：健康检查 = **未通过（rejected）**，存在 `correction_requests` 补正请求
- **退回意见**（SQLite 落地）：`退回补正：宠物健康检查报告中血常规指标异常，需要重新提交`
- **补正字段**：`health_check_report` / `blood_test_report`
- **目标补正人**：李医师（u002）
- **用途**：演示退回补正 → 补正入口处理 → 恢复待签收的全流程

### ④ 状态冲突（线索-2026-0004 · FA004）
- **状态**：`待签收（pending_sign）` + `status_conflict=1`
- **冲突场景**：张医师（u001）和李医师（u002）**同时操作**同一申请
- **冲突处理**：后端保留张医师原值，返回 `need_correction_from = 李医师(u002)`，提示李医师需等待并补正上一处理人结果
- **异常原因**（落地 SQLite）：`状态冲突：张医师和李医师同时操作，保留张医师的签收未完成状态，李医师需等待补正`
- **用途**：演示并发操作下的状态冲突检测与保留原值

### 额外演示 · 批量导入历史记录
- **批次**：`寄养申请批量导入_20260615.xlsx`，共 8 条
- **结果**：成功 6 条 / 失败 2 条
- **失败原因**（SQLite 落地 `batch_import_items.error_message`）：
  - 行 7：字段校验失败（宠物年龄 45 岁超出范围）
  - 行 8：线索编号重复（线索-2026-0002 已存在）

---

## 📍 补正入口在哪里？

两种方式进入补正：

1. **顶部导航 → 补正入口**：集中展示异常申请 / 补正请求 / 状态冲突日志，可筛选「与我相关 / 待处理 / 已解决」
2. **申请详情页 → 状态流转操作区 → 📝 记录补正**：单条申请内直接补正，需填写 **补正原因**（未填会触发状态冲突保留原值）

补正完成后：
- `correction_requests.status = resolved`，记录 `resolved_at`
- 寄养申请状态自动从 `异常回传` 恢复为 `待签收`
- 审计日志追加「补正完成」记录

---

## 🧱 状态流转规则（后端硬校验）

**三种状态（仅此三种）**：
- `pending_sign` → 待签收
- `abnormal_return` → 异常回传
- `signed` → 签收完成

**进入下一步前的后端校验**：
| 目标状态 | 强制校验项 | 校验不通过时的行为 |
|---|---|---|
| **异常回传**（退回） | 必须填写 `return_opinion` 退回意见 | 状态冲突：保留原值，提示「退回意见必填」 |
| **待签收**（补正后恢复） | 必须填写 `correction_reason` 补正原因 | 状态冲突：保留原值，提示「补正原因必填」 |
| **签收完成** | ① 健康检查=已通过 ② 接回确认=已确认 ③ `evidence` 证据链已上传 ④ 多人操作时需 `previous_handler_result` 上一处理人结果确认 | 状态冲突：保留原值，提示「需要谁补正」（need_correction_from） |

**状态冲突核心行为**：`/api/applications/:id/status` 返回
```json
{
  "success": false,
  "conflict": true,
  "message": "操作失败：状态冲突/校验未通过，原值已保留",
  "need_correction_from": "李医师(u002)",
  "preserved_status": "pending_sign"
}
```
同时：
- `audit_logs.status_conflict = 1`（异常原因落地 SQLite）
- `preserved_status` 始终等于原值，**绝对不会被覆盖**

---

## 🔗 端口 / CORS / API 基址

| 项目 | 值 |
|---|---|
| **前端 SolidStart 端口** | `3005`（vite + app.config.ts 双配置 `strictPort: true`） |
| **后端 Axum 端口** | `8005`（`main.rs` 中 `127.0.0.1:8005`） |
| **前端 API 基址** | `http://127.0.0.1:8005`（`src/lib/api.ts` → `API_BASE_URL`） |
| **CORS 白名单**（后端） | `http://localhost:3005` + `http://127.0.0.1:8005`（见 `backend/src/main.rs` → `CorsLayer::new().allow_origin(...)`） |
| **SQLite 路径** | `backend/data/pet_foster.db`（`rusqlite + bundled`，无需系统安装 sqlite） |

---

## 🗄️ SQLite Schema（6 张表）

| 表名 | 作用 | 关键字段 |
|---|---|---|
| `users` | 演示账号 | `id, username, password, role, real_name` |
| `foster_applications` | 寄养申请主表（**台账**） | `clue_no`（线索编号，唯一索引）、`status`、`health_check_status`、`pickup_confirm_status`、`current_handler`、`deadline`、`is_overdue` |
| `audit_logs` | **审计日志**（所有操作全留痕） | `action`、`from_status → to_status`、`reason`（异常原因）、`evidence`（证据链 JSON）、`correction_target`（补正通知对象）、`previous_result`（上一处理人结果）、`status_conflict` |
| `correction_requests` | **补正请求**（退回时创建） | `target_handler`（目标补正人）、`reason`（退回/异常原因）、`field_list`（需补正字段 JSON）、`status`、`resolved_at` |
| `batch_imports` | 批量导入批次头 | `total_count / success_count / failed_count` |
| `batch_import_items` | 批量导入明细（含失败原因） | `row_index`、`clue_no`、`success`、`error_message` |

所有「异常原因」**均写入后端 SQLite**（audit_logs.reason / correction_requests.reason / batch_import_items.error_message），绝不会只存在前端状态。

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
