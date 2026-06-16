# 跨境电商-批量导入后校验补货计划单系统

## 项目概述

以跨境电商补货计划单为中心，实现批量导入后的校验、补正、审核、复核全流程管理。

## 技术栈

- **前端**: Fresh (Deno + Preact) - 端口 3009
- **后端**: Rust + Actix Web - 端口 8009
- **数据库**: SQLite 3

## 角色权限边界

| 角色 | 页面权限 | 操作权限 |
|------|----------|----------|
| 补货计划登记员 | 发起/补正页面 | 批量导入、新增、查询、补正、提交 |
| 补货计划审核主管 | 办理页面 | 查询、退回、审核通过 |
| 跨境电商复核负责人 | 复核归档页面 | 查询、复核、归档 |

## 核心功能模块

### 1. 补货计划单登记
- 批量导入 Excel/CSV
- 单条新增补货计划单
- 线下台账管理（批次、来源、差异、重复拦截）
- 导入校验（格式、必填项、重复数据）

### 2. 海外仓补货
- 补货明细维护
- 库存校验
- 物流信息追踪

### 3. 报关资料
- 报关单信息管理
- 单证上传
- 报关状态跟踪

### 4. 状态流转
```
待提交 → 待审核 → 审核通过 → 待复核 → 已归档
     ↓        ↓        ↓
  已补正    已退回    已驳回
```

### 5. 审计轨迹
- 每次状态变化自动记录
- 记录操作人、操作时间、状态、证据、异常原因
- 补货计划单详情页展示完整轨迹

## 数据库初始化

```bash
# 方式一：使用初始化脚本
cd backend
cargo run --bin init_db

# 方式二：手动执行 SQL
sqlite3 data/replenishment.db < scripts/init.sql
```

## 演示账号

| 用户名 | 密码 | 角色 |
|--------|------|------|
| clerk | clerk123 | 补货计划登记员 |
| supervisor | supervisor123 | 补货计划审核主管 |
| reviewer | reviewer123 | 跨境电商复核负责人 |

## 启动方式

### 后端启动 (端口 8009)
```bash
cd backend
cargo run
# 监听地址: http://127.0.0.1:8009
```

### 前端启动 (端口 3009)
```bash
cd frontend
deno task start
# 访问地址: http://127.0.0.1:3009
```

## 接口规范

所有 API 接口前缀: `/api/v1`

### 认证接口
- `POST /api/v1/auth/login` - 登录
- `POST /api/v1/auth/logout` - 登出

### 补货计划单接口
- `GET /api/v1/replenishment-orders` - 查询列表
- `GET /api/v1/replenishment-orders/:id` - 查询详情
- `POST /api/v1/replenishment-orders` - 新增
- `POST /api/v1/replenishment-orders/batch-import` - 批量导入
- `PUT /api/v1/replenishment-orders/:id/submit` - 提交审核
- `PUT /api/v1/replenishment-orders/:id/reject` - 退回
- `PUT /api/v1/replenishment-orders/:id/approve` - 审核通过
- `PUT /api/v1/replenishment-orders/:id/review` - 复核
- `PUT /api/v1/replenishment-orders/:id/archive` - 归档
- `GET /api/v1/replenishment-orders/:id/audit-trails` - 审计轨迹

### 统计接口
- `GET /api/v1/statistics/dashboard` - 统计卡片数据

## 常见异常

| 错误码 | 错误信息 | 处理方式 |
|--------|----------|----------|
| 4001 | 批量导入文件格式错误 | 请上传 Excel (.xlsx) 或 CSV 格式文件 |
| 4002 | 必填字段缺失 | 检查导入模板，补充缺失字段 |
| 4003 | 重复数据检测 | 系统已自动拦截重复的补货计划单号 |
| 4004 | 数据差异过大 | 与历史数据差异超过阈值，请人工确认 |
| 4010 | 未授权访问 | 请重新登录 |
| 4030 | 权限不足 | 当前角色无此操作权限 |
| 4040 | 补货计划单不存在 | 请检查补货计划单号 |
| 4090 | 状态冲突 | 当前状态不允许此操作 |
| 5000 | 服务器内部错误 | 请联系管理员 |

## CORS 配置

前端地址: `http://127.0.0.1:3009`
后端地址: `http://127.0.0.1:8009`

后端已配置 CORS 允许前端跨域访问。

## 目录结构

```
.
├── backend/                 # Rust 后端
│   ├── src/
│   │   ├── main.rs         # 入口文件
│   │   ├── models/         # 数据模型
│   │   ├── handlers/       # API 处理器
│   │   ├── services/       # 业务逻辑
│   │   ├── middleware/     # 中间件（认证、权限）
│   │   └── utils/          # 工具函数
│   ├── Cargo.toml
│   └── .env
├── frontend/               # Fresh 前端
│   ├── routes/
│   ├── components/
│   ├── islands/
│   ├── static/
│   └── deno.json
├── scripts/                # 数据库脚本
│   └── init.sql
├── data/                   # SQLite 数据文件
└── README.md
```
