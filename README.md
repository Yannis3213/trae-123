# 直播电商团队-批量导入后校验售后处理单系统

基于 **Preact + Vite + Go Echo + SQLite** 构建的直播电商售后处理单校验系统。

## 技术栈

| 层级 | 技术 | 端口 |
|------|------|------|
| 前端 | Preact 10 + Vite 5 + TypeScript | **3008** |
| 后端 | Go 1.21 + Echo v4 | **8008** |
| 数据库 | SQLite (本地文件) | - |

## 项目结构

```
trae-123-8/
├── frontend/                  # 前端 (Preact + Vite)
│   ├── src/
│   │   ├── api/               # API 请求封装
│   │   ├── pages/             # 页面组件
│   │   ├── types/             # TypeScript 类型
│   │   ├── styles/            # 全局样式
│   │   ├── App.tsx            # 主应用
│   │   └── main.tsx           # 入口
│   ├── package.json
│   ├── vite.config.ts         # 已配置端口 3008 + 代理到 8008
│   └── index.html
├── backend/                   # 后端 (Go + Echo)
│   ├── db/                    # 数据库初始化 & SQLite
│   ├── handlers/              # API Handler
│   ├── middleware/            # 认证 & 权限中间件
│   ├── models/                # 数据模型
│   ├── routes/                # 路由注册
│   ├── go.mod
│   └── main.go                # 已配置监听端口 8008
└── README.md
```

## 端口约定 (全局统一)

- **前端**: `3008` — 开发服务器 & Vite 代理配置
- **后端**: `8008` — Echo 监听 & CORS 白名单
- 前端请求地址: `/api/*` → Vite 代理到 `http://localhost:8008/api/*`
- 后端 CORS 白名单已包含 `http://localhost:3008`、`http://127.0.0.1:3008`、`http://0.0.0.0:3008`

## 快速启动

### 1. 启动后端 (端口 8008)

```bash
cd backend
go mod tidy
go run main.go
```

后端启动后，SQLite 数据库将自动初始化于 `backend/data/after_sales.db`。

**健康检查**:
```bash
curl http://localhost:8008/api/health
```

### 2. 启动前端 (端口 3008)

```bash
cd frontend
npm install
npm run dev
```

访问 **http://localhost:3008**

## SQLite 数据库说明

数据库文件路径: `backend/data/after_sales.db`

首次启动时自动初始化，包含以下数据表：

| 表名 | 说明 |
|------|------|
| `users` | 用户账号 (含演示账号) |
| `after_sales_orders` | 售后处理单主表 (含状态、版本、超期、处理角色等) |
| `attachments` | 证据附件 |
| `process_records` | 处理记录 (状态变更、证据核验、操作留痕) |
| `audit_notes` | 审计备注 (异常/备注/补正) |
| `exception_reasons` | 异常原因记录 (6类异常) |
| `import_batches` | 批量导入批次 (离线台账) |
| `import_batch_results` | 批量导入逐条结果 |
| `batch_audit_log` | 批量操作审计日志 |

### 重置数据库

```bash
rm -rf backend/data
# 重新启动后端，自动重新初始化
```

## 演示账号

| 用户名 | 密码 | 角色 | 姓名 | 权限 |
|--------|------|------|------|------|
| `registrar` | `123456` | 售后处理登记员 | 张登记 | 新建、补正 |
| `auditor` | `123456` | 售后处理审核主管 | 李审核 | 接单、核验办理、退回/驳回 |
| `reviewer` | `123456` | 直播电商团队复核负责人 | 王复核 | 复核接单、验收通过/退回/驳回 |
| `admin` | `123456` | 系统管理员 | 赵管理 | 全部权限 |

登录页支持一键快捷登录。顶部可切换角色模拟岗位接力。

## 业务流程 (三模块 + 角色接力)

```
售后处理单登记 (登记员)
        ↓
  待接单 pending_accept
        ↓
过程核验 (审核主管) → 接单 → 已接单 accepted
        ↓
   核验通过 (需证据)
        ↓
 待复核 pending_review
        ↓
复核归档 (复核负责人) → 复核接单
        ↓
   验收通过 (需证据)
        ↓
验收通过 review_passed / 已归档 archived

任何环节可：
  └→ 退回补正 returned → 登记员补正后重新流转
  └→ 驳回 rejected
```

## 四类异常场景演示

系统已预置演示数据，可直接体验四类异常：

### 1. 正常流转 ✅

操作步骤：
1. 以 `auditor`（李审核）登录
2. 列表中找到 **AS20250101001**（待接单状态），点击「接单」
3. 进入详情 → 点击「办理」→ 选择「核验通过」，勾选至少 2 项证据（退款申请书、购买凭证等）→ 提交
4. 切换角色为 `reviewer`（王复核）
5. 进入详情 → 点击「复核」→ 选择「验收通过」，勾选证据 → 提交
6. 查看详情页「处理记录」「审计备注」，验证状态已从 `pending_accept` → `accepted` → `pending_review` → `review_passed`

### 2. 缺材料 ❌ (缺少证据)

操作步骤：
1. 以 `auditor` 登录，进入 **AS20250101002**（已接单）详情
2. 点击「办理」→ 选择「核验通过」
3. **不勾选任何证据**，直接提交
4. 验证：后端返回 `缺少必要证据：核验通过必须提供至少一项证据材料`
5. 查看「异常记录」Tab，新增了一条 `缺少必要证据` 的异常

### 3. 超时/逾期 ⏰

操作步骤：
1. 以任意角色查看 **AS20250101003**
2. 列表已显示红色「已超期」Badge，详情页顶部有超期告警
3. 以 `auditor` 角色尝试点击「接单」
4. 验证：返回 `超期未处理：此单已超期，无法接单`
5. 查看「异常记录」Tab，已有一条 `超期未处理` 异常

### 4. 退回补正或状态冲突 🔄

操作步骤：
1. 以 `auditor` 登录，新建一个售后处理单（状态 pending_accept）
2. 接单 → 办理 → 选择「退回补正」，填写异常原因 `missing_evidence`
3. 验证：状态变为 `退回补正`，当前处理角色变为 `售后处理登记员`
4. 切换角色为 `reviewer`（复核负责人），尝试进入详情办理
5. 验证：`越权操作：当前处理角色为 [registrar]`
6. 切换回 `registrar`（张登记），详情页出现「补正」按钮
7. 补正提交后，状态回到 `待接单`，异常记录自动标记为已解决
8. **状态冲突测试**：在详情页停留不刷新，让另一窗口操作同一单；再在原窗口提交，触发 `版本冲突：当前版本 v2，您提交的版本 v1 已过期`

## 角色边界检查

队列刷新前（每次提交操作前）后端自动校验：

| 检查项 | 错误码 | 错误信息示例 |
|--------|--------|-------------|
| 资料缺失 | `missing_evidence` | 缺少必要证据：核验通过必须提供至少一项证据材料 |
| 状态冲突 | `status_conflict` | 状态冲突：当前状态 [review_passed] 不允许办理操作 |
| 越权推进 | `unauthorized` | 越权操作：角色[reviewer]在状态[pending_accept]下无权接单 |
| 超期未处理 | `overdue` | 超期未处理：此单已超期，无法接单 |
| 版本冲突 | `status_conflict` | 状态冲突/版本冲突：当前版本 v2，您提交的版本 v1 已过期 |
| 重复提交 | `duplicate` | 重复提交：售后处理单号 [ASxxxx] 已存在 |

前后端错误信息完全一致，绝非通用"操作失败"。

## 批量功能

### 批量导入 (离线台账)

1. 进入「批量导入」页面
2. 点击「加载示例数据」可获取预设 JSON
3. 选择来源：离线台账 / 电商平台导出 / 财务系统同步 / 人工批量录入
4. 导入结果逐条返回：成功 / 失败原因（重复、缺字段、数据冲突等）
5. 历史批次列表留存批次号、来源、总数/成功/失败统计，可点详情查看逐条差异

### 批量处理

1. 在订单列表勾选多个售后处理单，点击「批量处理」
2. 选择批量操作：接单 / 核验通过 / 复核通过
3. 支持部分成功，失败条目逐条返回错误码和错误原因
4. 所有批量操作记入「批量审计记录」

## API 速查

```
POST   /api/auth/login                       # 登录
GET    /api/auth/demo-users                  # 演示账号列表

GET    /api/orders                           # 售后处理单列表
GET    /api/orders/stats                     # 统计
POST   /api/orders                           # 新建
GET    /api/orders/:id                       # 详情
POST   /api/orders/:id/accept                # 接单
POST   /api/orders/:id/process               # 核验办理
POST   /api/orders/:id/review                # 复核归档
POST   /api/orders/:id/correct               # 退回补正

POST   /api/import/batch                     # 批量导入
GET    /api/import/batches                   # 批次列表
GET    /api/import/batches/:id               # 批次详情

POST   /api/batch/process                    # 批量处理
GET    /api/batch/audit-log                  # 批量审计日志

GET    /api/audit                            # 审计备注
GET    /api/audit/exceptions                 # 异常记录
GET    /api/audit/records/:id                # 处理记录
```

## 关键特性

- ✅ 角色按岗位接力：登记员发起/补正 → 审核主管办理 → 复核负责人复核归档
- ✅ 三业务模块：售后处理单登记、过程核验、复核归档
- ✅ 6 类异常原因完整留痕：缺证据、状态冲突、超期、越权、重复、数据冲突
- ✅ 版本号乐观锁防并发冲突
- ✅ 批量导入：离线台账批次号、来源、差异、重复/冲突拦截
- ✅ 批量处理：部分成功、失败逐条原因、审计留痕
- ✅ 筛选条件保留：待接单、已接单、验收通过、超期等
- ✅ 前后端端口全局统一（3008/8008）
