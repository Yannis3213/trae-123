# 畜牧养殖场-月底集中处理免疫记录系统

基于 TanStack Start 前端 + Rust Poem 后端 + SQLite 数据库的畜牧养殖场免疫记录管理系统。

## 系统架构

```
前端 (TanStack Start) 端口: 3005
    ↓ HTTP /api
后端 (Rust Poem)     端口: 8005
    ↓ SQL
数据库 (SQLite)      文件: backend/immunization.db
```

## 端口配置

| 服务 | 端口 | 地址 |
|------|------|------|
| 前端 | 3005 | http://localhost:3005 |
| 后端 | 8005 | http://localhost:8005 |
| 后端健康检查 | 8005 | http://localhost:8005/health |

## CORS 白名单

后端已配置 CORS 允许跨域访问：
- 允许来源: `http://localhost:3005`
- 允许方法: `GET, POST, PUT, DELETE, OPTIONS, PATCH`
- 允许头: `Content-Type, Authorization, X-Requested-With`

## 快速开始

### 1. 环境要求

- Node.js >= 18
- Rust >= 1.70
- SQLite 3 (随 Rust 编译)

### 2. SQLite 数据库初始化

数据库会在后端启动时**自动初始化**，无需手动执行 SQL 脚本。

初始化脚本位置: `backend/init.sql`

数据库文件位置: `backend/immunization.db`

**如需重置数据库:**
```bash
cd backend
rm -f immunization.db
# 重新启动后端即可自动重建
```

### 3. 启动后端服务

```bash
cd backend
cargo run
```

服务将在 `http://localhost:8005` 启动。

首次启动会自动：
- 创建 `immunization.db` 数据库文件
- 执行 `init.sql` 初始化表结构
- 插入演示数据（3个用户、3个免疫计划、5条免疫记录）

### 4. 启动前端服务

```bash
cd frontend
npm install
npm run dev
```

前端将在 `http://localhost:3005` 启动，所有 `/api` 请求会自动代理到 `http://localhost:8005`。

## 演示账号

| 角色 | 用户名 | 密码 | 权限 |
|------|--------|------|------|
| 免疫登记员 | `registrar1` | `123456` | 补正、创建、编辑、提交记录 |
| 免疫审核主管 | `auditor1` | `123456` | 办理、审核通过/退回 |
| 场长复核负责人 | `reviewer1` | `123456` | 归档、最终复核通过/退回 |

## 权限设计（责任链）

```
免疫登记员 (registrar)
    ↓ 补正、提交
免疫审核主管 (auditor)
    ↓ 办理、审核
场长复核负责人 (reviewer)
    ↓ 归档
办结 (completed)
```

## 三种状态

| 状态 | 英文标识 | 说明 |
|------|---------|------|
| 待补正 | `pending_correction` | 需要登记员补充或修正信息 |
| 复核中 | `reviewing` | 主管审核或场长复核中 |
| 办结 | `completed` | 场长复核通过，流程结束 |

## 三段流程

1. **免疫计划** - 制定免疫计划，确定疫苗类型、接种动物、计划日期
2. **接种登记** - 登记员填写实际接种信息（接种数量、部位、厂家等）
3. **异常复查** - 对接种异常情况进行复查和处理

## 预警机制

| 预警级别 | 标识 | 判定规则 |
|---------|------|---------|
| 正常 | `normal` | 距到期日 > 3 天 |
| 临期 | `approaching` | 距到期日 1-3 天 |
| 逾期 | `overdue` | 已过到期日 |

节点超时自动落到责任人，超时记录会标记 `timeout = true` 并记录 `timeout_reason`。

## 异常入口

前端访问 `http://localhost:3005/abnormal` 可快速查看所有异常记录，包括：
- 缺料异常 (`material_shortage = true`)
- 超时异常 (`timeout = true`)
- 其他异常 (`is_abnormal = true`)

## 接口地址

### 认证接口

| 方法 | 路径 | 说明 | 认证 |
|------|------|------|------|
| POST | `/api/auth/login` | 登录获取 token | 否 |
| GET | `/api/auth/userinfo?token=xxx` | 获取当前用户信息 | 是 |

**登录请求:**
```json
{
  "username": "registrar1",
  "password": "123456"
}
```

**登录响应:**
```json
{
  "code": 200,
  "message": "success",
  "data": {
    "token": "eyJhbGciOiJIUzI1NiIs...",
    "user": {
      "id": 1,
      "username": "registrar1",
      "real_name": "李登记",
      "role": "registrar",
      "role_name": "免疫登记员"
    }
  }
}
```

### 免疫计划接口

| 方法 | 路径 | 说明 | 认证 |
|------|------|------|------|
| GET | `/api/plans` | 获取免疫计划列表 | 是 |
| GET | `/api/plans/:id` | 获取单个计划详情 | 是 |
| POST | `/api/plans` | 创建免疫计划 | 是 |
| PUT | `/api/plans/:id` | 更新免疫计划 | 是 |
| DELETE | `/api/plans/:id` | 删除免疫计划 | 是 |

### 免疫记录接口

| 方法 | 路径 | 说明 | 认证 |
|------|------|------|------|
| GET | `/api/records` | 获取免疫记录列表（含预警计算、可操作权限） | 是 |
| GET | `/api/records/:id` | 获取记录详情（含接种登记、异常复查、操作日志） | 是 |
| POST | `/api/records` | 创建免疫记录（初始状态：待补正） | 是（登记员） |
| PUT | `/api/records/:id` | 编辑记录（仅待补正状态） | 是（登记员） |
| DELETE | `/api/records/:id` | 删除记录（仅待补正状态） | 是（登记员） |
| POST | `/api/records/:id/submit` | 提交记录（待补正 → 复核中） | 是（登记员） |
| POST | `/api/records/:id/inoculate` | 填写接种登记信息 | 是 |
| POST | `/api/records/:id/abnormal-review` | 填写异常复查信息 | 是 |
| POST | `/api/records/:id/audit` | 主管审核（通过/退回） | 是（主管） |
| POST | `/api/records/:id/review` | 场长复核（通过/退回） | 是（场长） |
| GET | `/api/records/:id/logs` | 获取操作日志历史 | 是 |

**状态流转:**
```
待补正 (pending_correction)
    ↓ 登记员 submit
复核中 (reviewing)
    ├─→ 主管 reject → 待补正
    └─→ 主管 pass → 复核中(已审核，待场长)
            ├─→ 场长 reject → 待补正
            └─→ 场长 pass → 办结 (completed)
```

**主管审核请求:**
```json
{
  "result": "pass",
  "remark": "审核通过",
  "correction_reason": "如退回则填写退回原因"
}
```

**创建记录请求:**
```json
{
  "record_no": "REC202606006",
  "plan_id": 1,
  "vaccine_type": "口蹄疫疫苗",
  "vaccine_batch": "BATCH202606005",
  "animal_type": "肉牛",
  "animal_count": 100,
  "inoculation_date": "2026-06-22",
  "operator": "李登记",
  "due_date": "2026-06-27",
  "is_abnormal": false,
  "abnormal_reason": null,
  "material_shortage": false,
  "timeout": false
}
```

**接口返回体现当前角色:**

每个记录返回 `allowed_operations` 字段，标识当前用户可执行的操作：
```json
{
  "allowed_operations": ["submit", "edit", "delete"],
  "...": "..."
}
```

## 演示场景（已预置数据）

| 记录编号 | 场景 | 状态 | 预警 | 说明 |
|---------|------|------|------|------|
| REC202606001 | 顺利完成 | 办结 | 正常 | 完整流程演示 |
| REC202606002 | 缺料 | 待补正 | 临期 | 疫苗不足，需补料后重新提交 |
| REC202606003 | 超时 | 待补正 | 逾期 | 接种时间延误，已超期 |
| REC202606004 | 退回补正 | 待补正 | 临期 | 异常原因描述不清，已退回2次 |
| REC202606005 | 复核中 | 复核中 | 正常 | 主管已审核，待场长复核 |

**状态冲突测试:** 尝试对非待补正状态的记录进行编辑操作，接口会返回 400 错误。

## 前后端校验规则（口径一致）

1. ✅ 接种数量不能为 0 或负数
2. ✅ 疫苗批次不能为空
3. ✅ 接种日期不能晚于当前日期
4. ✅ 异常记录必须填写异常原因

## 数据回溯

所有操作均写入 `record_operation_logs` 表，可从记录详情页查看完整操作历史，包括：
- 操作人
- 操作类型（创建/提交/审核/退回/复核等）
- 状态变化（从什么状态变为什么状态）
- 操作备注
- 操作时间

## 项目结构

```
.
├── backend/                    # Rust Poem 后端
│   ├── Cargo.toml             # 项目依赖
│   ├── .env                   # 环境变量（端口、数据库、JWT密钥）
│   ├── init.sql               # 数据库初始化脚本
│   ├── immunization.db        # SQLite 数据库文件（首次启动自动创建）
│   └── src/
│       ├── main.rs            # 主入口、路由、CORS配置
│       ├── db.rs              # 数据库连接池
│       ├── models.rs          # 数据模型、DTO、状态流转规则、预警计算
│       ├── middleware/
│       │   ├── auth.rs        # JWT 认证中间件
│       │   └── cors.rs        # CORS 跨域中间件
│       └── handlers/
│           ├── auth.rs        # 登录认证接口
│           ├── plans.rs       # 免疫计划 CRUD
│           └── records.rs     # 免疫记录核心业务逻辑
├── frontend/                   # TanStack Start 前端
│   ├── package.json           # 项目依赖
│   ├── vite.config.ts         # Vite 配置（端口3005、API代理）
│   ├── tailwind.config.js     # Tailwind CSS 配置
│   ├── tsconfig.json          # TypeScript 配置
│   └── src/
│       ├── main.tsx           # 应用入口、路由配置
│       ├── App.tsx            # 认证上下文、布局组件
│       ├── index.css          # Tailwind 样式入口
│       ├── lib/
│       │   ├── api.ts         # Axios 封装、前端校验
│       │   └── types.ts       # TypeScript 类型定义
│       └── pages/
│           ├── Login.tsx      # 登录页
│           ├── Dashboard.tsx  # 仪表板（按角色展示）
│           ├── Records.tsx    # 免疫记录列表
│           ├── RecordDetail.tsx # 记录详情（三段流程）
│           └── Abnormal.tsx   # 异常记录入口
└── README.md                  # 本文件
```

## 启动命令汇总

```bash
# 终端 1 - 启动后端
cd backend && cargo run

# 终端 2 - 启动前端
cd frontend && npm install && npm run dev
```

## 访问地址

- 前端: http://localhost:3005
- 后端健康检查: http://localhost:8005/health
- 异常记录: http://localhost:3005/abnormal

## 技术栈

**后端:**
- Rust 1.70+
- Poem Web 框架 v2.0
- SQLx v0.7 (SQLite)
- jsonwebtoken v9.0 (JWT 认证)
- Chrono v0.4 (日期时间)

**前端:**
- React 18
- TypeScript
- TanStack Start / React Router
- TanStack Form
- Axios
- Tailwind CSS
- Vite
