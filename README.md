# 航空地服 - 批量导入后校验特殊服务单系统

本系统用于航空地服场景下，将特殊旅客、服务预约和到达交接三类特殊服务单串成闭环，在批量导入后进行校验，重点验证补正、办理、复核三段动作。

## 技术栈

- **前端**: Lit + Vite + TypeScript
- **后端**: Rust + Axum
- **数据库**: SQLite (本地文件)

## 端口说明

- 前端: `3006`
- 后端: `8006`

## 快速开始

### 1. 启动后端

```bash
cd backend
cargo run
```

后端服务启动后，会自动创建 SQLite 数据库并 seed 演示数据。数据库文件位于 `backend/data/special_service.db`。

### 2. 启动前端

```bash
cd frontend
npm install
npm run dev
```

### 3. 访问系统

打开浏览器访问: http://localhost:3006

## 演示账号

三个身份，默认密码均为 `123456`:

| 账号 | 身份 | 职责 |
|------|------|------|
| `check_in_agent` | 值机员 | 维护入口数据，执行补正操作 |
| `baggage_supervisor` | 行李主管 | 核对过程，执行办理或退回操作 |
| `station_manager` | 站点经理 | 确认结果，执行复核通过或退回 |

## 四类演示数据

系统预置了 4 条特殊服务单，覆盖不同状态和服务类型:

### 1. SSO-2024-001 - 待核验（特殊旅客）
- **状态**: 待核验
- **服务类型**: 特殊旅客
- **优先级**: 高
- **特点**: 轮椅旅客、无人陪伴，线上与导入数据存在 3 处差异（轮椅类型、特殊餐食、餐食类型）
- **责任人**: 值机员-李明
- **当前处理人**: 值机员-李明
- **导入来源**: 批量导入-20240615批次

### 2. SSO-2024-002 - 待核验（服务预约）
- **状态**: 待核验
- **服务类型**: 服务预约
- **优先级**: 中
- **特点**: 特殊餐食服务，线上与导入数据一致，已初步核对
- **责任人**: 行李主管-王芳
- **当前处理人**: 值机员-李明
- **导入来源**: 批量导入-20240615批次

### 3. SSO-2024-003 - 核验失败（到达交接）
- **状态**: 核验失败
- **服务类型**: 到达交接
- **优先级**: 高
- **特点**: VIP旅客、转机时间紧，VIP等级与行李数存在差异，已退回补正
- **退回原因**: VIP等级与系统不符，请核实旅客会员等级信息
- **责任人**: 站点经理-张伟
- **当前处理人**: 行李主管-王芳
- **导入来源**: 线上申请

### 4. SSO-2024-004 - 核验完成（特殊旅客）
- **状态**: 核验完成
- **服务类型**: 特殊旅客
- **优先级**: 低
- **特点**: 盲人旅客，导盲犬证明齐全，数据完全一致
- **办理结果**: 核验通过，服务已安排妥当，导盲犬证明文件齐全
- **责任人**: 站点经理-张伟
- **当前处理人**: 站点经理-张伟
- **导入来源**: 批量导入-20240610批次

## 补正入口

值机员身份登录后，可以对"核验失败"状态的单据执行补正操作:

1. 在列表页勾选需要补正的单据
2. 点击"批量补正"按钮批量操作，或进入详情页单独补正
3. 补正后单据状态回到"待核验"，重新进入办理流程

## 主要功能

### 列表页
- 统计卡片（全部/待核验/核验失败/核验完成）
- 筛选条件（状态、服务类型、优先级、关键字搜索）
- 批量操作（批量补正/办理/复核通过）
- 表格展示（单据号、旅客、服务类型、航班、优先级、状态、责任人、当前处理人、截止时间、异常标签）
- 分页功能

### 详情页
- **基本信息**: 旅客信息、结果与备注
- **数据对比**: 线上数据与导入数据的差异字段高亮展示
- **附件**: 附件列表展示
- **审计轨迹**: 完整的状态变更和操作记录

业务按钮根据当前登录身份动态显示:
- 值机员: 补正
- 行李主管: 办理、退回
- 站点经理: 复核通过、复核退回

## 状态流转

```
待核验 → 办理 → 待核验 → 复核 → 核验完成
            ↓                    ↓
         核验失败 ←─────────────┘
            ↓
          补正 → 待核验
```

三段状态:
- **待核验**: 初始状态或补正后状态
- **核验失败**: 办理或复核不通过
- **核验完成**: 复核通过

## 数据持久化

所有数据均持久化到 SQLite 数据库，包括:
- 特殊服务单主数据
- 状态流转记录
- 当前处理人
- 版本控制（每次修改 version +1）
- 审计备注
- 附件信息
- 审计日志

## API 接口

所有接口前缀: `/api`

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/health` | 健康检查 |
| POST | `/login` | 登录 |
| GET | `/users` | 获取用户列表 |
| POST | `/simulate-user` | 模拟用户登录 |
| GET | `/orders` | 获取订单列表 |
| GET | `/orders/:id` | 获取订单详情（含附件+审计日志） |
| POST | `/orders/:id/status` | 更新订单状态 |
| POST | `/orders/batch/status` | 批量更新状态 |
| GET | `/orders/:id/audit-logs` | 获取审计日志 |
| GET | `/orders/:id/attachments` | 获取附件列表 |
| GET | `/statistics` | 获取统计数据 |

## CORS 配置

后端已配置允许所有来源的 CORS，便于本地开发调试。前端通过 Vite 代理将 `/api` 请求转发到 `http://localhost:8006`。

## 数据库 Schema

### users 表
- id, username, password_hash, role, display_name, created_at

### special_service_orders 表
- 主键: id
- 基本信息: order_no, passenger_name, passenger_id, flight_no, flight_date
- 业务字段: service_type, priority, deadline, status
- 处理信息: current_handler, responsible_person, abnormal_tags
- 数据字段: import_source, online_data(JSON), import_data(JSON), difference_fields(JSON)
- 结果字段: result, reject_reason, audit_remark
- 版本控制: version
- 时间戳: created_at, updated_at

### order_attachments 表
- id, order_id, file_name, file_type, file_size, uploaded_by, uploaded_at

### audit_logs 表
- id, order_id, operator, operator_role, action, old_status, new_status, remark, created_at

## 目录结构

```
trae-123-6/
├── backend/                 # Rust 后端
│   ├── src/
│   │   ├── main.rs         # 入口文件
│   │   ├── models.rs       # 数据模型
│   │   ├── db.rs           # 数据库操作
│   │   ├── handlers.rs     # API 处理器
│   │   └── seed.rs         # 种子数据
│   ├── Cargo.toml
│   └── data/               # SQLite 数据库文件
└── frontend/                # Lit 前端
    ├── src/
    │   ├── main.ts         # 入口文件
    │   ├── app.ts          # 根组件
    │   ├── pages/
    │   │   ├── login-page.ts      # 登录页
    │   │   ├── order-list.ts      # 订单列表页
    │   │   └── order-detail.ts    # 订单详情页
    │   ├── utils/
    │   │   ├── api.ts             # API 客户端
    │   │   └── types.ts           # 类型定义
    │   └── styles/
    │       └── global.css         # 全局样式
    ├── index.html
    ├── vite.config.ts
    ├── tsconfig.json
    └── package.json
```
