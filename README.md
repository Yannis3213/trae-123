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
3. 写入种子数据（演示账号 + 9 条演示工单 + 流转日志 + 审计备注 + 版本快照）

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

### 演示数据（按岗位接力分类）

9条演示工单按**当前处理人**分为四类可办理队列，所有工单均包含完整流转日志、审计备注和版本快照：

| 处理人 | 角色 | 可办理工单 | 状态 | 阶段 | 可操作入口 |
|--------|------|-----------|------|------|-----------|
| 李审核 (u2) | 仲裁审核主管 | ARB-2026-001 (wo1) | 待提交 | 办理 | 退回工单、审核通过 |
| | | ARB-2026-004 (wo4) | 待提交 | 办理 | 退回工单、审核通过 |
| | | ARB-2026-007 (wo7) | 待提交 | 办理 | 退回工单、审核通过 |
| | | ARB-2026-003 (wo3) | 重新提交 | 办理 | 退回工单、审核通过 |
| 张登记 (u1) | 仲裁登记员 | ARB-2026-002 (wo2) | 已退回 | 补正 | 编辑补正、补正提交 |
| | | ARB-2026-005 (wo5) | 已退回 | 补正 | 编辑补正、补正提交 |
| 王复核 (u3) | B2B复核负责人 | ARB-2026-006 (wo6) | 审核通过 | 归档 | 复核退回、归档确认 |
| | | ARB-2026-008 (wo8) | 审核通过 | 归档 | 复核退回、归档确认 |
| | | ARB-2026-009 (wo9) | 已归档 | 归档 | （流程结束，只读） |

数据类型说明：
1. **差异工单**（wo1、wo4、wo7）：批量导入值与线上记录不一致，详情页展示差异字段对比表
2. **逾期/缺证工单**（wo2、wo5）：已退回且逾期，缺少证据，需补正后重新提交
3. **正常流转工单**（wo3）：交付延迟争议，已从「待提交」→「已退回」→「重新提交」，进入办理阶段
4. **审核通过工单**（wo6、wo8）：主管已审核通过，进入归档阶段，等待复核负责人确认
5. **已归档工单**（wo9）：已完成全部流转（待提交→已退回→重新提交→审核通过→已归档），含完整版本历史和审计记录

## 功能说明

### 岗位接力模型（核心机制）

系统采用**单人接力制**：每个工单在任一时刻只有**唯一当前处理人**，只有该处理人可以看到操作入口并执行流转，形成「登记员 → 审核主管 → 复核负责人」的岗位接力闭环。

```
工单创建 (registrar 张登记)
    ↓ 提交主管审核
待提交 (supervisor 李审核) ←───┐
    ↓ 退回                   │ 退回
已退回 (registrar 张登记)   │
    ↓ 补正提交               │
重新提交 (supervisor 李审核) ┘
    ↓ 审核通过
审核通过 (reviewer 王复核) ←──┐
    ↓ 归档确认              │ 复核退回
已归档 (流程结束)          │
```

### 岗位与阶段对应

| 岗位 | 角色ID | 阶段 | 可操作状态 | 分配规则 |
|------|--------|------|-----------|---------|
| 仲裁登记员 (张登记) | `registrar` (u1) | **补正** | `returned`（已退回） | 主管/复核退回时自动分配给登记员，进入补正阶段 |
| 仲裁审核主管 (李审核) | `supervisor` (u2) | **办理** | `pending_submit`（待提交）、`resubmitted`（重新提交） | 登记员创建工单/补正提交后自动分配给主管，进入办理阶段 |
| B2B复核负责人 (王复核) | `reviewer` (u3) | **归档** | `approved`（审核通过）、`archived`（已归档） | 主管审核通过后自动分配给复核，进入归档阶段 |

### 各状态可操作入口矩阵

操作入口**只对当前处理人可见**，非当前处理人即使角色匹配也看不到操作按钮：

| 状态 | 当前处理人 | 可操作入口 | 操作后流转 |
|------|-----------|-----------|-----------|
| `pending_submit`（待提交） | supervisor (u2) | 🚫 退回工单 | → `returned`（分配 registrar） |
| | | ✅ 审核通过 | → `approved`（分配 reviewer） |
| `returned`（已退回） | registrar (u1) | 📝 编辑补正（保存证据材料） | 状态不变，仅更新材料 |
| | | ✅ 补正提交 | → `resubmitted`（分配 supervisor） |
| `resubmitted`（重新提交） | supervisor (u2) | 🚫 退回工单 | → `returned`（分配 registrar） |
| | | ✅ 审核通过 | → `approved`（分配 reviewer） |
| `approved`（审核通过） | reviewer (u3) | ↩️ 复核退回 | → `returned`（分配 registrar） |
| | | 📦 归档确认 | → `archived`（流程结束） |
| `archived`（已归档） | reviewer (u3) | （只读，无操作） | 不可流转 |

### 状态枚举

| 状态值 | 中文标签 | 说明 |
|--------|----------|------|
| `pending_submit` | 待提交 | 登记员创建后提交主管，等待审核 |
| `returned` | 已退回 | 审核不通过，需登记员补正 |
| `resubmitted` | 重新提交 | 登记员补正后重新提交，等待主管审核 |
| `approved` | 审核通过 | 主管审核通过，等待复核负责人确认 |
| `archived` | 已归档 | 复核确认归档，流程结束 |

### 状态流转规则（按当前处理人）

- **待提交 → 已退回**：仅 `supervisor`（当前处理人）操作
- **已退回 → 重新提交**：仅 `registrar`（当前处理人）补正提交（即**补正入口**）
- **重新提交 → 已退回**：仅 `supervisor`（当前处理人）操作
- **待提交 → 审核通过**：仅 `supervisor`（当前处理人）操作（即**办理通过**）
- **重新提交 → 审核通过**：仅 `supervisor`（当前处理人）操作（即**办理通过**）
- **审核通过 → 已退回**：仅 `reviewer`（当前处理人）复核退回
- **审核通过 → 已归档**：仅 `reviewer`（当前处理人）操作（即**归档确认**）
- **已归档**：不可变更状态

### 补正到归档完整链路

#### 1. 补正阶段（仲裁登记员 + 已退回状态）

当工单状态为「已退回」时，仲裁登记员（必须是当前处理人）可进行以下操作：

- **编辑补正材料**：在工单详情页点击「编辑补正」按钮，进入编辑模式，可修改售后仲裁、证据收集、赔付确认三个字段
- **保存补正**：点击「保存补正」，系统会：
  - 更新证据材料字段
  - 自动计算 `missing_evidence` 标记（证据收集为空时标记为缺证）
  - 记录审计备注（`audit_notes`，类型 `correction`）
  - 新增版本快照（`version_control`）
- **补正提交**：点击「补正提交」，状态流转为「重新提交」，系统会：
  - 记录状态流转日志（`status_flow_log`）
  - 自动创建审计备注（`audit_notes`，类型 `status_change`）
  - 新增版本快照（`version_control`）
  - 自动分配下一处理人为仲裁审核主管，阶段变为「办理」

#### 2. 办理阶段（仲裁审核主管 + 待提交/重新提交状态）

当工单状态为「待提交」或「重新提交」时，仲裁审核主管（必须是当前处理人）可进行以下操作：

- **审核通过**：点击「审核通过」，状态流转为「审核通过」，系统会：
  - 记录状态流转日志（`status_flow_log`）
  - 创建审核通过备注（`audit_notes`，类型 `approve_note`）
  - 创建阶段变更备注（`audit_notes`，类型 `stage_change`）
  - 新增版本快照（`version_control`）
  - 自动分配下一处理人为B2B复核负责人，阶段变为「归档」
- **退回工单**：状态流转为「已退回」，重新进入补正阶段

#### 3. 归档阶段（B2B复核负责人 + 审核通过状态）

当工单状态为「审核通过」时，B2B复核负责人（必须是当前处理人）可进行以下操作：

- **归档确认**：点击「归档确认」，状态流转为「已归档」，流程结束，系统会：
  - 记录状态流转日志（`status_flow_log`）
  - 创建归档备注（`audit_notes`，类型 `archive_note`）
  - 创建阶段变更备注（`audit_notes`，类型 `stage_change`）
  - 新增版本快照（`version_control`）
- **复核退回**：状态流转为「已退回」，重新进入补正阶段

#### 权限控制规则

所有操作均需通过**三重校验**：
1. **角色校验**：操作人角色必须与操作匹配（如只有 supervisor 可审核通过）
2. **当前处理人校验**：操作人必须是工单的当前处理人
3. **状态校验**：工单状态必须允许该操作（如只有 returned 状态可补正）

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
| GET | `/api/work-orders` | 工单列表（支持 `role`/`handler_id`/`status`/`stage`/`keyword` 筛选；**我的待办使用 handler_id 精准匹配当前处理人**） |
| GET | `/api/work-orders/:id` | 工单详情（含差异字段、流转日志、审计备注、版本历史） |
| POST | `/api/work-orders/:id/transition` | 状态流转（退回、补正提交等通用流转；仅当前处理人可操作） |
| POST | `/api/work-orders/:id/update-evidence` | **补正材料保存**（仅当前处理人 registrar + returned 状态） |
| POST | `/api/work-orders/:id/approve` | **办理通过**（仅当前处理人 supervisor + pending_submit/resubmitted 状态） |
| POST | `/api/work-orders/:id/archive` | **归档确认**（仅当前处理人 reviewer + approved 状态） |
| POST | `/api/work-orders/batch-import` | 批量导入（导入后自动分配主管为当前处理人） |
| GET | `/api/work-orders/:id/flow-logs` | 流转日志 |
| GET | `/api/work-orders/:id/audit-notes` | 审计备注 |
| POST | `/api/work-orders/:id/audit-notes` | 添加审计备注 |
| GET | `/api/work-orders/:id/versions` | 版本历史 |
| GET | `/api/health` | 健康检查 |

### 新增接口详情

#### 1. 补正材料保存

```
POST /api/work-orders/:id/update-evidence
Content-Type: application/json

{
  "after_sale_arbitration": "售后仲裁内容（可选）",
  "evidence_collection": "证据收集内容（可选，为空时自动标记缺证）",
  "compensation_confirm": "赔付确认内容（可选）",
  "operator_id": "操作人ID",
  "remark": "补正备注（可选）"
}
```

**权限校验**：
- 操作人角色必须是 `registrar`（仲裁登记员）
- 操作人必须是工单当前处理人
- 工单状态必须是 `returned`（已退回）

#### 2. 办理通过

```
POST /api/work-orders/:id/approve
Content-Type: application/json

{
  "operator_id": "操作人ID",
  "remark": "审核备注（可选）"
}
```

**权限校验**：
- 操作人角色必须是 `supervisor`（仲裁审核主管）
- 操作人必须是工单当前处理人
- 工单状态必须是 `pending_submit` 或 `resubmitted`

#### 3. 归档确认

```
POST /api/work-orders/:id/archive
Content-Type: application/json

{
  "operator_id": "操作人ID",
  "remark": "归档备注（可选）"
}
```

**权限校验**：
- 操作人角色必须是 `reviewer`（B2B复核负责人）
- 操作人必须是工单当前处理人
- 工单状态必须是 `approved`（审核通过）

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
