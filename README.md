# B2B批发平台-批量导入后校验仲裁工单系统

## 项目简介

B2B批发平台仲裁工单管理系统，围绕仲裁工单因材料、时限或状态不一致被退回的核心痛点，实现批量导入后校验、差异字段展示、状态流转审计与补正入口闭环。

## 技术栈

- **前端**：Astro + React Islands（端口 3001）
- **后端**：Rust Rocket + SQLite（端口 8001）
- **数据库**：SQLite（文件 `b2b_arbitration.db`，服务启动时自动建表并写入种子数据）

## 本地运行

### 前置条件

- Node.js ≥ 18
- Rust ≥ 1.75（安装：`curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh`）

### 启动后端

```bash
cd server
cargo run
```

后端启动后监听 `http://localhost:8001`，首次启动自动执行以下操作：

1. 创建 `b2b_arbitration.db`（若不存在）
2. 建表：`users`、`arbitration_work_orders`、`status_flow_log`、`audit_notes`、`version_control`
3. 写入种子数据（演示账号 + 7 条演示工单 + 流转日志 + 审计备注 + 版本快照）

### 启动前端

```bash
cd frontend
npm install
npm run dev
```

前端启动后访问 `http://localhost:3001`。

### CORS 与接口地址

| 配置项 | 值 |
|--------|-----|
| 前端端口 | 3001 |
| 后端端口 | 8001 |
| CORS 允许来源 | `http://localhost:3001` |
| API 基础地址 | `http://localhost:8001/api` |

后端 CORS 在 `server/src/main.rs` 中配置，前端 API 地址在 `frontend/src/lib/api.ts` 的 `API_BASE` 中配置。

## SQLite 种子数据

### 演示账号

| 用户名 | 密码 | 角色 | 姓名 |
|--------|------|------|------|
| `registrar1` | `password1` | 仲裁登记员 | 张登记 |
| `supervisor1` | `password2` | 仲裁审核主管 | 李审核 |
| `reviewer1` | `password3` | B2B复核负责人 | 王复核 |

### 四类演示数据

1. **正常流转工单**（`ARB-2026-003`）：交付延迟争议，已从「待提交」→「已退回」→「重新提交」，进入办理阶段
2. **差异工单**（`ARB-2026-001`、`ARB-2026-004`、`ARB-2026-007`）：批量导入值与线上记录不一致，详情页展示差异字段对比表
3. **逾期/缺证工单**（`ARB-2026-002`、`ARB-2026-005`）：已退回且逾期，缺少证据，需补正后重新提交
4. **归档工单**（`ARB-2026-006`）：已完成全部流转进入归档阶段，含完整版本历史

## 功能说明

### 岗位与阶段对应

| 岗位 | 阶段 | 职责 |
|------|------|------|
| 仲裁登记员 | 补正 | 创建工单、补正后重新提交 |
| 仲裁审核主管 | 办理 | 审核工单、退回或通过 |
| B2B复核负责人 | 归档 | 确认结果、归档 |

### 状态枚举

| 状态值 | 中文标签 | 说明 |
|--------|----------|------|
| `pending_submit` | 待提交 | 新建或导入后的初始状态 |
| `returned` | 已退回 | 审核不通过，需补正 |
| `resubmitted` | 重新提交 | 补正后重新提交 |

### 状态流转规则

- 待提交 → 已退回（仲裁审核主管 / B2B复核负责人操作）
- 已退回 → 重新提交（仲裁登记员补正提交，即**补正入口**）
- 重新提交 → 已退回（仲裁审核主管 / B2B复核负责人操作）

### 补正入口

当工单状态为「已退回」时，仲裁登记员可在工单详情页点击「补正提交」按钮，填写补正备注后重新提交。系统会：

- 记录状态流转日志（`status_flow_log`）
- 自动创建审计备注（`audit_notes`，类型 `status_change`）
- 新增版本快照（`version_control`）

### 差异字段展示

批量导入数据与线上记录不一致时：

- 工单列表中显示「🔄 差异」标记
- 工单详情页展示差异字段对比表，包含字段名、导入值、线上值
- 支持对比的字段：`order_amount`（金额）、`dispute_type`（争议类型）、`merchant_name`（商家名称）

### 审计备注可追溯

审计备注记录「待提交」「已退回」「重新提交」等状态变更，包含：

- 备注类型（状态变更 / 补正备注 / 审核备注 / 逾期警告 / 缺证提醒）
- 操作人与时间
- 具体内容

### 数据持久化

状态流转、当前处理人、版本控制和审计备注全部落 SQLite，重启服务后数据保留。

## API 接口

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/login` | 用户登录 |
| GET | `/api/work-orders` | 工单列表（支持 role/status/stage/keyword 筛选） |
| GET | `/api/work-orders/:id` | 工单详情（含差异字段、流转日志、审计备注、版本历史） |
| POST | `/api/work-orders/:id/transition` | 状态流转 |
| POST | `/api/work-orders/batch-import` | 批量导入 |
| GET | `/api/work-orders/:id/flow-logs` | 流转日志 |
| GET | `/api/work-orders/:id/audit-notes` | 审计备注 |
| POST | `/api/work-orders/:id/audit-notes` | 添加审计备注 |
| GET | `/api/work-orders/:id/versions` | 版本历史 |
| GET | `/api/health` | 健康检查 |

## 项目结构

```
├── server/                     # Rust Rocket 后端
│   ├── Cargo.toml
│   └── src/
│       ├── main.rs             # 入口 + CORS 配置
│       ├── db.rs               # SQLite 建表 + 种子数据
│       ├── models.rs           # 数据模型
│       └── routes.rs           # API 路由
└── frontend/                   # Astro + React 前端
    ├── package.json
    ├── astro.config.mjs
    ├── tsconfig.json
    └── src/
        ├── layouts/
        │   └── BaseLayout.astro
        ├── lib/
        │   └── api.ts          # API 客户端
        ├── components/
        │   ├── LoginComponent.tsx
        │   ├── WorkOrderQueue.tsx
        │   ├── WorkOrderList.tsx
        │   ├── WorkOrderDetail.tsx
        │   └── WorkOrderBatchImport.tsx
        └── pages/
            ├── index.astro
            ├── batch-import.astro
            └── work-orders/
                ├── index.astro
                └── [id].astro
```
