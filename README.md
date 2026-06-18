# 燃气服务公司-月底集中处理换表申请系统

基于 **Remix (React) + Rust Actix Web + SQLite** 构建的气表更换处理工作台系统。核心围绕气表更换、施工派单、验收确认推进换表申请，通知、统计和导出作为辅助入口。

---

## 目录结构

```
trae-123-5/
├── backend/          # Rust Actix Web 后端
│   ├── src/
│   │   ├── main.rs       # 主入口
│   │   ├── db.rs         # 数据库初始化与种子数据
│   │   ├── models.rs     # 数据模型
│   │   ├── auth.rs       # JWT 认证
│   │   └── handlers/     # API 处理函数
│   ├── schema.sql        # 数据库建表脚本
│   ├── .env              # 环境变量配置
│   └── Cargo.toml
├── frontend/         # Remix 前端
│   ├── app/
│   │   ├── routes/       # 页面路由
│   │   ├── components/   # 组件
│   │   ├── styles/       # 样式
│   │   ├── types/        # 类型定义
│   │   └── utils/        # 工具函数
│   └── package.json
└── README.md
```

---

## 快速开始

### 环境要求

- Node.js >= 18
- Rust 工具链（stable）
- SQLite（后端使用 bundled 版本，无需单独安装）

### 1. 启动后端（端口 8005）

```bash
cd backend

# 首次运行会自动创建 SQLite 数据库并导入演示数据
cargo run
```

后端服务将在 `http://localhost:8005` 启动。

数据库文件位置：`backend/gas_service.db`

### 2. 启动前端（端口 3005）

```bash
cd frontend
npm install
npm run dev
```

前端服务将在 `http://localhost:3005` 启动。

---

## 演示账号

所有账号密码均为 `123456`

| 用户名 | 角色 | 角色说明 |
|--------|------|----------|
| `admin` | 管理员 | 拥有全部权限 |
| `cs_zhang` | 客服专员 | 受理申请、补正通知、异常记录 |
| `cs_li` | 客服专员 | 同上 |
| `construct_wang` | 施工主管 | 派单施工、完成施工、补正通知、异常记录 |
| `construct_zhao` | 施工主管 | 同上 |
| `inspect_liu` | 验收员 | 验收通过/驳回、补正通知、异常记录 |
| `inspect_chen` | 验收员 | 同上 |
| `ops_sun` | 运营管理员 | 批量操作、统计查看 |

---

## 核心功能

### 1. 换表申请工作台（核心）

- **列表筛选**：按状态、优先级、逾期状态筛选，支持关键词搜索
- **详情处理**：查看申请详情、客户信息、表具信息、进度跟踪
- **操作流转**：
  - 待受理 → 受理 → 派单 → 施工中 → 完工 → 待验收 → 验收通过/驳回
- **批量动作**：批量受理、批量派单、批量完工
  - 逾期单据不能整批放行，需逐条处理
  - 批量失败可定位到每一条，明确异常类型（材料/权限/时限/状态）

### 2. 角色切换

页面顶部可切换角色，演示不同角色的权限和可见操作按钮。

### 3. 操作留痕（SQLite 可追溯）

每次补正、办理、复核以及异常说明都会写入 `operation_logs` 表，可在申请详情的「操作记录」中查看时间线。

### 4. 统计概览

各状态申请数量统计、逾期/紧急单据数量、月底处理建议。

### 5. 通知中心（辅助）

系统通知入口。

### 6. 数据导出

支持导出 CSV 格式的换表申请数据。

---

## SQLite 数据库结构

### 主要表

#### `users` - 用户表
- `id`, `username`, `password_hash`, `real_name`, `role`, `created_at`

#### `meter_replacement_applications` - 换表申请表
| 字段 | 说明 |
|------|------|
| `id` | UUID 主键 |
| `application_no` | 申请编号（唯一） |
| `customer_name` / `customer_phone` / `customer_address` | 客户信息 |
| `old_meter_no` / `new_meter_no` | 新旧表编号 |
| `meter_type` | 表具类型 |
| `replacement_reason` | 更换原因 |
| `status` | 状态：`pending_accept` / `accepted` / `under_construction` / `pending_inspection` / `completed` |
| `priority` | 优先级：`low` / `normal` / `high` / `urgent` |
| `deadline` | 截止日期 |
| `is_overdue` | 是否逾期（0/1） |
| `applicant_id` / `applicant_name` | 申请人 |
| `accepted_by` / `accepted_at` | 受理信息 |
| `construction_team` | 施工队 |
| `construction_start_at` / `construction_finish_at` | 施工时间 |
| `inspector` / `inspected_at` / `inspection_result` | 验收信息 |

#### `operation_logs` - 操作记录表（留痕核心）
| 字段 | 说明 |
|------|------|
| `id` | UUID 主键 |
| `application_id` | 关联申请 ID |
| `operator_id` / `operator_name` | 操作人 |
| `operation_type` | 操作类型 |
| `from_status` / `to_status` | 状态流转前后 |
| `remark` | 备注 |
| `exception_type` | 异常类型：`material` / `permission` / `deadline` / `status` / `other` |
| `exception_reason` | 异常原因 |
| `correction_content` | 补正内容 |
| `created_at` | 操作时间 |

#### `notifications` - 通知表

---

## 异常样例演示

### 1. 状态异常

对已完成的申请点击「受理」按钮 → 提示「状态异常：当前状态为已完成，无法受理」

### 2. 材料不全

批量派单时施工队为空 → 提示「材料不全：施工队不能为空」

### 3. 时限问题（逾期）

对逾期单据执行批量操作 → 该条会失败，错误类型显示「时限问题」，错误信息：「逾期单据不能批量受理，请单独处理」

### 4. 权限问题

切换到「客服专员」角色 → 「派单」「完工」等操作按钮不显示

### 5. 异常记录留痕

对任意申请点击「异常」按钮，选择异常类型并填写原因 → 提交后可在申请详情的操作记录中看到红色异常条目，明确标注异常类型和原因

---

## API 接口一览

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/login` | 登录 |
| GET | `/api/users` | 获取用户列表 |
| GET | `/api/applications` | 获取申请列表（分页、筛选） |
| GET | `/api/applications/:id` | 获取申请详情 |
| GET | `/api/applications/:id/logs` | 获取操作记录 |
| PUT | `/api/applications/:id/accept` | 受理申请 |
| PUT | `/api/applications/:id/dispatch` | 派单施工 |
| PUT | `/api/applications/:id/finish-construction` | 完成施工 |
| PUT | `/api/applications/:id/inspect` | 验收 |
| PUT | `/api/applications/:id/correction` | 补正通知 |
| PUT | `/api/applications/:id/exception` | 记录异常 |
| POST | `/api/applications/batch-accept` | 批量受理 |
| POST | `/api/applications/batch-dispatch` | 批量派单 |
| POST | `/api/applications/batch-complete-construction` | 批量完工 |
| GET | `/api/statistics` | 统计数据 |
| GET | `/api/notifications` | 通知列表 |
| GET | `/api/export` | 导出 CSV |

---

## 端口与 CORS 配置

- **前端**：`http://localhost:3005`
- **后端**：`http://localhost:8005`
- **CORS 白名单**：`http://localhost:3005`（在 `backend/.env` 中配置）

如需修改端口，请同步修改：
- 前端：`frontend/vite.config.ts` 中的 `server.port`
- 后端：`backend/.env` 中的 `SERVER_PORT` 和 `CORS_ORIGIN`

---

## 重置数据库

如需重置为初始演示数据，删除 `backend/gas_service.db` 文件，重启后端服务即可自动重新创建并导入种子数据。

```bash
cd backend
rm gas_service.db
cargo run
```
