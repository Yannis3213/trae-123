# 眼科诊所 - 历史记录追溯配镜订单系统

> 配镜订单全流程在线处理系统：验光师创建 → 眼科医生处理 → 运营主管复核办结，
> 带完整历史追溯、重复补录拦截、批量处理和审计留痕。

## 一、系统概述

### 1.1 技术栈

| 层级 | 技术选择 | 端口 |
|------|---------|------|
| 前端 | React 18 + Vite + Ant Design 5 + Zustand | 3005 |
| 后端 | Rust + Rocket 0.5 + r2d2 + rusqlite | 8005 |
| 数据库 | 本地 SQLite（`clinic_orders.db`，自动初始化） | — |
| 接口协议 | RESTful + JWT，CORS 全开（127.0.0.1） | — |

### 1.2 角色与职责

| 角色 | 职责边界 | 可操作动作 |
|------|---------|-----------|
| **验光师** (optometrist) | 创建订单、补正信息、提交复核 | 新建 / 补正 / 提交复核 |
| **眼科医生** (ophthalmologist) | 检查复核、通过或退回 | 通过处理 / 拒绝处理 / 退回补正 |
| **运营主管** (operations_manager) | 最终办结、确认取镜 | 办结 / 退回补正 |

> **状态流转主链路：**
> ```
> 待补正 (pending_correction)
>        │  验光师提交复核
>        ▼
> 复核中 (under_review)
>        │  眼科医生通过 ─┐
>        │                │  运营主管确认取镜通知
>        ▼                ▼
> 办结 (completed) ◄──────┘
>        │                ▲
>        │  拒绝/退回     │  验光师补正
>        ▼                │
> 已退回 (rejected) ──────┘
>        │
>        └── 可回到「待补正」重新补正
> ```

### 1.3 核心工作台（Dashboard）

围绕配镜订单三大阶段推进，点击直接跳转对应列表：

- **验光档案** → 待补正订单，需验光师完善验光参数
- **镜片订购** → 复核中订单，需医生审核、运营主管确认取镜
- **取镜通知** → 已办结订单，查看历史处理记录

辅助入口：通知中心（角色流转推送）、统计导出（CSV）、历史追溯。

## 二、快速开始（本地运行）

### 2.1 环境要求

- **Rust** 工具链 ≥ 1.75（`rustup default stable`，需 `cargo` 可用）
- **Node.js** ≥ 18（含 `npm` / `pnpm` 任一）
- 无需全局安装任何数据库软件（SQLite 已打包）

### 2.2 启动后端（端口 8005）

```bash
cd backend

# 首次构建较慢（Rocket 依赖较多）
cargo build --release

# 运行
cargo run --release
# 或直接运行构建产物：
# ./target/release/clinic-order-backend
```

**启动后自动完成：**
1. 在 `backend/` 目录创建 `clinic_orders.db`（SQLite 数据库文件）
2. 创建全部数据表（用户、订单、附件、处理记录、审计备注、异常记录、通知）
3. 自动初始化 **5 个演示账号** + **5 条示例配镜订单**（无需手动 seed）

验证后端启动成功：
```bash
curl -X POST http://127.0.0.1:8005/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"optometrist1","password":"opt123456"}'
# → {"success":true,"data":{"token":"...","user":{...}}}
```

### 2.3 启动前端（端口 3005）

```bash
cd frontend

# 安装依赖
npm install

# 启动开发服务器
npm run dev
```

打开浏览器访问 **http://127.0.0.1:3005** 即可。

Vite 代理已配置：`/api/*` → `http://127.0.0.1:8005`，无需额外配置 CORS。

## 三、演示账号

所有账号密码均已**内置**，首次启动数据库时自动插入。

### 验光师（创建 / 补正订单）

| 账号 | 密码 | 姓名 | 说明 |
|------|------|------|------|
| `optometrist1` | `opt123456` | 张明 | 默认演示主账号 |
| `optometrist2` | `opt123456` | 李芳 | 辅助演示 |

### 眼科医生（复核处理）

| 账号 | 密码 | 姓名 | 说明 |
|------|------|------|------|
| `doctor1` | `doc123456` | 王医生 | 默认演示主账号 |
| `doctor2` | `doc123456` | 陈医生 | 辅助演示 |

### 运营主管（最终办结）

| 账号 | 密码 | 姓名 | 说明 |
|------|------|------|------|
| `manager1` | `mgr123456` | 刘主管 | 演示办结操作 |

## 四、SQLite 数据结构（自动初始化）

数据库文件位置：`backend/clinic_orders.db`

### 4.1 核心表

| 表名 | 关键字段 | 说明 |
|------|---------|------|
| `users` | id, username, password_hash, real_name, role, created_at | 5 个演示用户 |
| `glasses_orders` | id, order_no, patient_*, exam_record(JSON), lens_order(JSON), pickup_notification(JSON), status, version, created_* | 配镜订单主表，含**乐观锁版本号** |
| `attachments` | id, order_id, file_name, file_type, file_data(BLOB), category | 证据材料附件 |
| `processing_records` | id, order_id, processed_*, action, previous_status, new_status, notes, processed_at | 每一步操作的审计时间线 |
| `audit_notes` | id, order_id, author, content, created_at | 跨角色沟通备注 |
| `exception_records` | id, order_id, exception_type, reason, operation, operator, created_at | 所有异常拦截的完整留痕 |
| `notifications` | id, user_id, order_id, title, content, is_read | 状态流转时的站内通知 |

### 4.2 JSON 字段说明

后端使用 rusqlite 存储 `TEXT` 格式的 JSON：

- `exam_record`：`{ left_sphere, left_cylinder, left_axis, right_*, pd, notes }`
- `lens_order`：`{ left_lens_type, left_lens_material, right_*, frame_model, frame_color, order_deadline, ordered_at, supplier_name }`
- `pickup_notification`：`{ notified_at, notification_method, notification_evidence, picked_up_at, recipient_* }`

### 4.3 重置数据库

```bash
cd backend
rm -f clinic_orders.db clinic_orders.db-*
cargo run --release   # 重新启动会再次自动初始化 + seed
```

## 五、接口校验与异常处理

### 5.1 状态流转前强制校验

每个操作在批量或单条执行时，都会进行以下校验，**不满足则只能补正或退回，不允许悄悄推进**：

| 操作 | 触发角色 | 校验项 | 失败类型 |
|------|---------|--------|---------|
| **提交复核** | 验光师 | ① 验光档案（JSON 非空）<br>② 勾选"验光档案材料已齐全" | 缺证据 `missing_evidence` |
| **通过处理** | 眼科医生 | ① 镜片订购 JSON 非空<br>② `order_deadline` 未超时<br>③ 勾选"订购时限符合要求" | 超时 `deadline_exceeded`<br>缺证据 `missing_evidence` |
| **办结** | 运营主管 | ① 取镜通知 JSON 非空<br>② 勾选"取镜通知证据齐全" | 缺证据 `missing_evidence` |
| **所有操作** | 全部角色 | ① 版本号匹配（乐观锁）<br>② 当前状态允许此动作<br>③ 角色权限匹配 | 旧版本 `version_conflict`<br>状态冲突 `status_conflict`<br>越权 `permission_denied` |

### 5.2 批量处理部分成功机制

**POST /api/orders/batch-process**

输入：一批 `{ order_id, expected_version }` + 统一动作 + 备注

输出：
```json
{
  "total": 10,
  "success_count": 7,
  "failed_count": 3,
  "success_ids": ["order_001", "order_002", "..."],
  "failures": [
    { "order_id": "order_003", "exception_type": "missing_evidence",   "reason": "缺少验光档案记录" },
    { "order_id": "order_004", "exception_type": "version_conflict",   "reason": "版本冲突：期望1，当前2" },
    { "order_id": "order_005", "exception_type": "permission_denied",  "reason": "权限不足" },
    { "order_id": "order_006", "exception_type": "status_conflict",    "reason": "仅待补正状态可提交复核" }
  ]
}
```

**关键特性**：
- ✅ **保留部分成功结果**：成功的订单已完成状态流转
- ✅ **失败项分四类**：`缺证据`（橙）、`越权`（红）、`旧版本`（紫）、`状态冲突`（蓝）
- ✅ **异常留痕**：每条失败自动写入 `exception_records` 表
- ✅ **前端分组展示**：成功用绿色 Check 标识，失败按类型分颜色 Tag

### 5.3 异常样例（前端可见）

#### 样例 1：验光师对「复核中」订单做补正 → 状态冲突

操作：用 `optometrist1` 登录，直接对 `order_002`（复核中）发起补正

结果：
- HTTP 409
- 订单详情页出现**异常记录卡片**，类型：`状态冲突`
- 原因：「当前订单状态不允许补正操作，仅待补正或已退回状态可补正」

#### 样例 2：用旧版本提交（模拟并发冲突）→ 旧版本（版本冲突）

操作：两个人同时打开同一订单详情页，一个人先提交补正，另一个人再提交

结果：
- HTTP 409
- 提示：「订单已被他人修改，请刷新后重试」
- `exception_records` 写入：`exception_type=version_conflict, reason="版本冲突：期望版本1，当前版本2"`

#### 样例 3：医生办结订单（越权）→ 越权

操作：用 `doctor1`（眼科医生）对某订单执行「办结」操作（仅运营主管可办结）

结果：
- HTTP 403
- 「权限不足：当前角色无此操作权限」

#### 样例 4：缺少验光档案直接提交 → 缺证据

操作：验光师新建订单，**不填验光数据**，直接点「提交复核」

结果：
- HTTP 422
- 「缺少验光档案记录，无法提交复核」
- `exception_records` 留痕

## 六、历史追溯与重复补录拦截

### 6.1 追溯入口

**POST /api/history/trace**，查询条件（任一即可）：
- `order_no`（模糊）
- `patient_name`（精确）
- `patient_phone`（精确）
- `patient_id_card`（精确，**推荐**，可触发重复检测）

### 6.2 重复补录拦截规则

**同一患者在未办结状态下，只允许存在 1 条配镜订单：**

| 匹配方式 | 说明 |
|---------|------|
| 身份证号匹配（高优） | `patient_id_card` 相同，且存在 `pending_correction` / `under_review` 的订单 |
| 姓名 + 手机号组合 | 未提供身份证号时，按 `patient_name + patient_phone` 组合匹配 |

**被拦截时的返回：**
```json
{
  "duplicate_block": {
    "blocked": true,
    "reason": "检测到重复补录拦截：患者赵小明（身份证号：110101199001011234）已存在处于[待补正]状态的配镜订单（订单号：ORD202506010001），同一患者在未办结前不允许重复创建新订单，请在历史追溯中查找并处理已有订单。",
    "existing_order_id": "order_001",
    "existing_order_no": "ORD202506010001"
  },
  "exception_count": 3,
  "conflict_exceptions": [
    { "id": "exc_xxx", "exception_type": "duplicate_record", "reason": "...", "created_at": "..." },
    ...
  ]
}
```

前端展示效果：橙色告警条 + "查看已有订单"按钮 + 历史拦截时间线。

### 6.3 覆盖写入防护

系统使用**乐观锁（version 字段）**，每次修改自增。若前端提交的 `expected_version` ≠ 数据库当前 `version`，直接返回 `版本冲突` 异常，**不做静默覆盖**。

### 6.4 追溯演示样例

在「历史追溯」页面输入：

| 输入条件 | 预期结果 |
|---------|---------|
| 身份证号 `110101199001011234` | 命中「赵小明」订单 + **触发重复补录告警**（因该身份证对应订单仍未办结） |
| 姓名 `孙小红` | 返回 1 条复核中订单，可查看详情 |
| 手机号 `13700137003` | 返回「周小华」已办结订单，状态正常 |
| 订单号 `ORD202506010005` | 精确命中订单 `order_005` |

## 七、持久化与数据一致性

SQLite 使用 **WAL 模式** + **外键约束**：

```sql
PRAGMA journal_mode = WAL;     -- 读写并行，性能更好
PRAGMA foreign_keys = ON;      -- 附件/记录/备注 必须关联到有效订单
```

重新打开系统后：
- 列表页显示的订单与数据库 `glasses_orders` 完全一致
- 详情页的处理时间线、审计备注、异常记录均从各表真实读取
- 版本号、状态均基于实际数据，不会因重启丢失

## 八、目录结构

```
trae-123-5/
├── backend/                     # Rust + Rocket 后端
│   ├── Cargo.toml
│   ├── Rocket.toml             # port=8005 配置
│   ├── clinic_orders.db        # SQLite 数据库（启动后自动生成）
│   └── src/
│       ├── main.rs             # Rocket 启动 + CORS + DB fairing
│       ├── models.rs           # 全部数据模型 / 枚举（OrderStatus, UserRole 等）
│       ├── db.rs               # SQLite 建表 + seed 演示数据 + 连接池
│       ├── auth.rs             # JWT 认证 / 角色校验
│       └── routes.rs           # 20+ API 路由：订单/批量/追溯/导出/附件/通知
│
├── frontend/                    # React + Vite 前端
│   ├── package.json
│   ├── vite.config.js          # port=3005 + /api 代理到 8005
│   ├── index.html
│   └── src/
│       ├── main.jsx
│       ├── App.jsx             # 路由 + Sider 菜单 + Header 通知
│       ├── types/index.js      # 前端常量（状态/角色 Label, Color）
│       ├── services/api.js     # axios 实例 + 各模块 API 封装
│       ├── store/auth.js       # Zustand 登录状态
│       ├── styles/index.css
│       └── pages/
│           ├── LoginPage.jsx
│           ├── WorkbenchPage.jsx   # 工作台三卡片 + 最近订单 + 统计
│           ├── OrdersListPage.jsx  # Tabs 分组：全部/待补正/复核中/办结
│           ├── OrderDetailPage.jsx # 三模块(验光/镜片/取镜) + 时间线 + 异常
│           ├── CreateOrderPage.jsx # 分步向导：患者→验光→镜片→取镜
│           ├── BatchProcessPage.jsx# 批量选择 + 分类失败原因 + 结果展示
│           ├── HistoryTracePage.jsx# 追溯查询 + 重复拦截 + 异常时间线
│           └── StatisticsPage.jsx  # 状态统计 + 完整度仪表板 + CSV 导出
│
└── README.md                   # 本文件
```

## 九、常见问题

### Q1: 后端 `cargo build` 很慢？
首次构建 Rocket、rusqlite(bundled)、bcrypt 等依赖需要编译 C 代码，
请耐心等待；后续增量构建会快很多。也可以加 `--release` 跳过 debug 符号。

### Q2: 端口被占用？
```bash
# 查 8005 / 3005
lsof -i :8005
lsof -i :3005
# kill PID
kill -9 <PID>
```

### Q3: 如何修改端口？
- 后端：`backend/Rocket.toml` 中的 `port`，同时改 `frontend/vite.config.js` 的 `proxy.target`
- 前端：`frontend/vite.config.js` 中的 `server.port`

### Q4: 想清空所有数据？
```bash
cd backend
rm -f clinic_orders.db clinic_orders.db-shm clinic_orders.db-wal
cargo run --release   # 会重新初始化 + seed
```

### Q5: 演示数据有哪些？
- 5 条订单：`order_001`（待补正，有验光+镜片）、`order_002`（复核中）、`order_003`（办结）、`order_004`（待补正，全空）、`order_005`（复核中）
- 身份证号 `110101199001011234` 等 3 个，可用于测试重复补录拦截
