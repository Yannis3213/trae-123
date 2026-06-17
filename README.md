# 生鲜超市-月底集中处理促销任务系统

基于 Vue 3 + Vite + Rust + Poem + SQLite 的全栈促销任务管理系统。

## 系统概述

本系统用于生鲜超市月底集中处理促销任务，涵盖三个角色的完整业务流程：

- **采购员**：发起促销任务登记、分派给门店主管、归档已完成任务
- **门店主管**：处理促销任务、过程核验、提交复核
- **区域督导**：复核任务结果、退回补正、确认回访

### 状态流转

```
待分派 → 已转办 → 处理中 → 待复核 → 已回访 → 已归档
                ↑           ↓
                └── 已退回 ←┘
```

### 到期预警

- **正常**：距离截止日期 2 天以上
- **临期**：距离截止日期 2 天以内
- **逾期**：已超过截止日期

## 技术栈

- **前端**：Vue 3 + Vite + Element Plus + Pinia + Vue Router
- **后端**：Rust + Poem
- **数据库**：SQLite（本地文件）
- **端口**：前端 8010，后端 3010

## 快速开始

### 1. 环境要求

- Node.js >= 16
- Rust >= 1.70
- SQLite（后端使用内置 rusqlite，无需额外安装）

### 2. SQLite 数据库初始化

数据库文件位于 `data/promotion.db`，首次启动后端服务时会自动：
- 执行 `data/schema.sql` 创建表结构
- 执行 `data/seed.sql` 初始化样例数据

如需手动重置数据库：

```bash
# 删除旧数据库
rm data/promotion.db

# 或者手动执行 SQL
sqlite3 data/promotion.db < data/schema.sql
sqlite3 data/promotion.db < data/seed.sql
```

### 3. 启动后端服务

```bash
cd backend

# 首次运行需要编译
cargo build

# 启动服务
cargo run
# 或者直接运行编译好的二进制
./target/debug/promotion-task-backend
```

服务启动后访问：http://localhost:3010

### 4. 启动前端服务

```bash
cd frontend

# 首次运行安装依赖
npm install

# 启动开发服务器
npm run dev
```

服务启动后访问：http://localhost:8010

## 演示账号

系统内置以下演示账号（密码均为 `123456`）：

| 角色 | 用户名 | 姓名 | 说明 |
|------|--------|------|------|
| 采购员 | buyer01 | 张采购 | 华东区采购员 |
| 采购员 | buyer02 | 李采购 | 华东区采购员 |
| 门店主管 | store01 | 王主管 | 朝阳门店主管 |
| 门店主管 | store02 | 赵主管 | 海淀门店主管 |
| 门店主管 | store03 | 刘主管 | 西城门店主管 |
| 区域督导 | super01 | 陈督导 | 华东区督导 |
| 区域督导 | super02 | 杨督导 | 华东区督导 |

### 角色切换

系统顶部右侧可直接切换角色，无需重新登录。

## 异常入口

### 逾期任务

- **临期任务**：距离截止日期 2 天内，黄色预警
- **逾期任务**：已超过截止日期，红色警告
- 工作台和列表页均可按逾期级别筛选

### 退回补正

- 区域督导复核不通过时可退回门店主管补正
- 退回原因会记录在任务详情和审计轨迹中

### 失败原因

- 节点超时会记录失败原因和责任人
- 可在任务详情中查看具体失败原因

### 批量操作失败

- 批量操作支持部分成功部分失败
- 失败的单据会展示具体任务编号和失败原因

## 接口地址

后端服务地址：`http://localhost:3010`

### 基础接口

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/health` | 健康检查 |
| POST | `/api/auth/login` | 用户登录 |
| GET | `/api/users?current_role=xxx` | 按角色获取用户列表 |
| GET | `/api/stores` | 获取门店列表 |

### 促销任务接口

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/tasks` | 获取任务列表（支持分页筛选） |
| GET | `/api/tasks/:id` | 获取任务详情 |
| POST | `/api/tasks` | 创建促销任务 |
| POST | `/api/tasks/assign` | 分派任务 |
| POST | `/api/tasks/process` | 开始处理任务 |
| POST | `/api/tasks/submit-review` | 提交复核 |
| POST | `/api/tasks/review` | 复核通过 |
| POST | `/api/tasks/return` | 退回补正 |
| POST | `/api/tasks/archive` | 归档任务 |
| POST | `/api/tasks/batch` | 批量操作 |
| GET | `/api/tasks/stats` | 获取统计数据 |

### 审计与证据接口

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/audit-logs` | 全量审计列表（7维筛选+分页） |
| GET | `/api/tasks/:id/audit-logs` | 单任务审计轨迹 |
| GET | `/api/tasks/:id/evidences` | 单任务证据列表 |
| POST | `/api/tasks/:id/evidences` | 新增证据（自动写入审计，双向关联） |

**全量审计列表筛选参数**：
- `task_id`: 任务ID
- `task_no`: 任务编号（模糊匹配）
- `operator_name`: 操作人姓名（模糊匹配）
- `operator_role`: 操作人角色（buyer/store_manager/area_supervisor）
- `action`: 操作类型（create/assign/process/submit/review/return/archive/correct/evidence）
- `date_from`: 操作开始日期
- `date_to`: 操作结束日期
- `page`: 页码
- `page_size`: 每页数量

**证据与审计双向一致性**：
- 所有操作（办理/补正/提交/复核/退回/归档）均支持随操作提交证据材料
- 证据写入失败时，状态变更整体回滚，保证数据一致性
- 审计日志的 `evidence_id` 与 证据表的 `audit_log_id` 双向关联

### 列表筛选参数

- `status`: 状态（pending_assign/assigned/in_progress/pending_review/reviewed/returned/completed）
- `store`: 门店
- `current_role`: 当前处理角色
- `keyword`: 关键词（任务编号/标题）
- `overdue_level`: 逾期级别（normal/warning/overdue）
- `page`: 页码
- `page_size`: 每页数量

## CORS 白名单

后端已配置 CORS 白名单，允许以下来源访问：

- `http://localhost:8010`

如需修改，请编辑 `backend/src/main.rs` 中的 CORS 配置：

```rust
let cors = Cors::new()
    .allow_origin("http://localhost:8010")
    .allow_methods(vec!["GET", "POST", "PUT", "DELETE", "OPTIONS"])
    .allow_headers(vec!["Content-Type", "Authorization"]);
```

## 项目结构

```
trae-123-10/
├── backend/                 # 后端 Rust 项目
│   ├── src/
│   │   ├── main.rs         # 主入口和 API 路由
│   │   └── db.rs           # 数据库操作
│   └── Cargo.toml
├── frontend/               # 前端 Vue 项目
│   ├── src/
│   │   ├── views/          # 页面组件
│   │   │   ├── Dashboard.vue
│   │   │   ├── TaskList.vue
│   │   │   ├── TaskDetail.vue
│   │   │   ├── TaskCreate.vue
│   │   │   └── AuditLog.vue
│   │   ├── store/          # Pinia 状态管理
│   │   ├── api/            # API 请求
│   │   ├── router/         # 路由配置
│   │   ├── utils/          # 工具函数
│   │   ├── App.vue
│   │   └── main.js
│   ├── index.html
│   ├── vite.config.js
│   └── package.json
├── data/                   # 数据库相关
│   ├── schema.sql          # 表结构
│   ├── seed.sql            # 样例数据
│   └── promotion.db        # SQLite 数据库文件（运行时生成）
└── README.md
```

## 样例数据说明

系统预置 11 条促销任务，覆盖各种状态：

| 状态 | 数量 | 说明 |
|------|------|------|
| 待分派 | 2 条 | 采购员刚创建，待分派 |
| 已转办 | 2 条 | 已分派给门店主管，含 1 条逾期 |
| 处理中 | 1 条 | 门店主管处理中 |
| 待复核 | 2 条 | 待区域督导复核，含 1 条逾期 |
| 已回访 | 2 条 | 督导已复核通过 |
| 已退回 | 1 条 | 督导退回需补正 |
| 已归档 | 1 条 | 历史归档任务 |

## 核心功能

### 1. 促销任务登记
- 采购员创建促销任务，填写基本信息和预算
- 任务初始状态为「待分派」

### 2. 分派转办
- 采购员将任务分派给门店主管
- 设置处理截止时间
- 状态变更为「已转办」

### 3. 过程核验
- 门店主管开始处理，状态变为「处理中」
- 提交过程核验材料，状态变为「待复核」

### 4. 复核归档
- 区域督导复核通过 → 「已回访」
- 区域督导退回补正 → 「已退回」
- 采购员最终归档 → 「已归档」

### 5. 批量操作
- 支持批量分派、批量提交复核、批量复核、批量归档
- 失败的单据展示具体原因

### 6. 审计轨迹
- 所有状态变更都记录操作日志
- 包含操作人、操作时间、状态变更、备注等
- 可按任务查看完整操作历史

### 7. 到期预警
- 自动计算任务逾期级别
- 正常/临期/逾期三级预警
- 节点超时落到具体责任人

### 8. 角色切换
- 顶部快捷切换角色
- 无需登录即可体验不同角色视角
