# 水务营业厅 - 批量导入后校验抢修工单系统

## 🚰 系统概述

本系统用于水务营业厅对抢修工单进行批量导入后的三环节校验审核。系统实现了"报漏报修 → 抢修派单 → 用户回访"的完整业务流程，支持窗口人员、抄表主管、营业经理三级角色审批，确保抢修工单处理全流程可追溯、可审计。

## 🛠️ 技术栈

- **前端**: Remix (React) + TypeScript + TailwindCSS
- **后端**: Go + Chi (HTTP Router)
- **数据库**: SQLite (本地文件存储)
- **认证**: JWT Token
- **端口配置**:
  - 前端: 3104
  - 后端: 8104

## 📦 目录结构

```
.
├── backend/                 # Go 后端服务
│   ├── main.go             # 入口文件
│   ├── go.mod
│   ├── .env                # 环境配置
│   ├── data/               # SQLite 数据库文件目录
│   └── internal/
│       ├── config/         # 配置管理
│       ├── database/       # 数据库连接与初始化
│       ├── models/         # 数据模型
│       ├── middleware/     # 中间件 (CORS, Auth)
│       ├── services/       # 业务逻辑
│       └── handlers/       # API 处理器
├── frontend/               # Remix 前端应用
│   ├── app/
│   │   ├── routes/         # 页面路由
│   │   ├── components/     # 通用组件
│   │   ├── types/          # TypeScript 类型定义
│   │   ├── utils/          # 工具函数 (API 调用)
│   │   └── tailwind.css    # 样式
│   ├── vite.config.ts      # Vite 配置 (端口 3104)
│   ├── tailwind.config.ts
│   ├── tsconfig.json
│   └── package.json
└── README.md
```

## 🚀 快速启动

### 1. 启动后端服务 (端口 8104)

```bash
cd backend

# 安装依赖
go mod tidy

# 编译
go build -o water-workorder .

# 启动服务
./water-workorder
```

或直接运行:
```bash
cd backend && go run main.go
```

服务将监听 `http://localhost:8104`

**SQLite 初始化**: 首次启动时系统会自动创建 `backend/data/water_workorder.db` 数据库文件，并初始化所有数据表和演示数据。无需手动执行 SQL。

### 2. 启动前端服务 (端口 3104)

```bash
cd frontend

# 安装依赖
npm install

# 启动开发服务器
npm run dev
```

前端服务将运行在 `http://localhost:3104`

### 3. 一键启动 (推荐)

打开两个终端分别执行:

```bash
# 终端 1: 启动后端
cd backend && go run main.go

# 终端 2: 启动前端
cd frontend && npm install && npm run dev
```

访问 `http://localhost:3104` 即可使用系统。

## 👤 演示账号

| 用户名 | 密码 | 角色 | 角色名称 | 权限说明 |
|--------|------|------|----------|----------|
| `window_staff` | `123456` | `window_staff` | 窗口人员 | 维护入口数据、创建工单、处理退回补正 |
| `meter_supervisor` | `123456` | `meter_supervisor` | 抄表主管 | 核对过程、审核工单、补正派单信息、查看上一环节材料 |
| `business_manager` | `123456` | `business_manager` | 营业经理 | 确认结果、最终同步、复核回访信息 |

**登录页提供快速登录按钮，点击即可切换角色。**

## 📋 四类测试工单

系统预置了四类典型测试场景，覆盖所有业务情况:

### 1. 【正常流转】WO20240601001
- **状态**: 待审核
- **说明**: 三环节齐全（报漏报修✓、抢修派单✓、用户回访✓）
- **当前处理人**: 抄表主管-李四
- **操作路径**: 抄表主管登录 → 审核通过 → 营业经理登录 → 确认同步
- **预期结果**: 状态正常流转: 待审核 → 审核通过 → 已同步

### 2. 【缺材料】WO20240601002
- **状态**: 待审核
- **说明**: 缺抢修派单和用户回访信息
- **异常记录**: 2条异常原因
- **操作路径**: 抄表主管登录 → 尝试审核通过 → 提示材料缺失
- **预期结果**: 审核被拦截，需先补全抢修派单和用户回访信息

### 3. 【超时逾期】WO20240601003
- **状态**: 待审核
- **说明**: 已逾期13天，超时未处理
- **标记**: `is_overdue=1`, `is_timeout=1`
- **操作路径**: 列表筛选"已逾期" → 查看详情 → 紧急处理
- **预期结果**: 逾期标识醒目显示，支持正常审核流程

### 4. 【退回补正/状态冲突】WO20240601004
- **状态**: 退回补正
- **说明**: 抢修派单材料不全被退回，存在状态冲突
- **当前处理人**: 窗口人员-张三
- **操作路径**: 窗口人员登录 → 补正派单信息 → 提交重新审核 → 抄表主管审核通过
- **预期结果**: 状态: 退回补正 → 待审核 → 审核通过

## 🔄 状态流转

### 主链路状态
```
待审核 (pending_review)
    ↓ 抄表主管审核
审核通过 (review_passed)
    ↓ 营业经理确认
已同步 (synced)
```

### 附加状态
- `returned` (退回补正): 审核不通过，退回前序环节补正
- `rejected` (已驳回): 最终驳回

### 状态转换权限矩阵

| 当前状态 | 操作 | 可执行角色 | 目标状态 |
|----------|------|------------|----------|
| 待审核 | 审核通过 | 抄表主管 | 审核通过 |
| 待审核 | 退回补正 | 抄表主管 | 退回补正 |
| 退回补正 | 重新提交 | 窗口人员 | 待审核 |
| 审核通过 | 确认同步 | 营业经理 | 已同步 |
| 审核通过 | 退回补正 | 营业经理 | 退回补正 |

## 📑 四类单据

### 1. 抢修工单 (work_orders)
核心业务单据，包含完整的三环节信息:
- **报漏报修**: 客户信息、漏水信息、报漏来源、报漏证据
- **抢修派单**: 维修班组、维修内容、材料使用、费用、派单证据
- **用户回访**: 回访结果、客户满意度、回访证据

### 2. 离线台账 (offline_ledgers)
批量导入时创建，用于追踪数据来源:
- 台账号、来源系统、原始数据、导入差异
- 关联工单ID，支持导入后全程追溯

### 3. 导入批次 (import_batches)
批量导入的批次记录:
- 批次号、来源、总数、成功数、失败数
- 导入人、导入时间、备注

### 4. 处理记录/审计备注/异常原因 (processing_records/audit_notes/exception_reasons)
- **处理记录**: 所有操作的流水账，包含状态变更前后、操作人、证据检查
- **审计备注**: 各环节的审批意见和说明
- **异常原因**: 所有异常情况的详细记录，支持按模块分类

## ❗ 异常样例与错误码

| 异常类型 | 错误码 | 触发场景 | 返回消息示例 |
|----------|--------|----------|--------------|
| 权限不足 | `PERMISSION_DENIED` | 角色无状态转换权限 | "权限不足，无法执行此操作" |
| 版本冲突 | `VERSION_MISMATCH` | 提交版本与当前版本不一致 | "版本冲突：当前版本为2，提交版本为1" |
| 状态冲突 | `INVALID_TRANSITION` | 不允许的状态转换 | "无法从状态已同步转换到待审核" |
| 材料缺失 | `MISSING_REPORT` | 缺少报漏报修信息 | "材料不齐全，缺少：报漏报修" |
| 材料缺失 | `MISSING_DISPATCH` | 缺少抢修派单信息 | "材料不齐全，缺少：抢修派单" |
| 材料缺失 | `MISSING_VISIT` | 缺少用户回访信息 | "材料不齐全，缺少：用户回访" |
| 证据缺失 | `MISSING_REPORT_EVIDENCE` | 报漏报修缺少必要证据类型 | "报漏报修缺少必要证据：photo、video" |
| 重复提交 | `DUPLICATE_SUBMIT` | 同一操作重复提交 | "操作已执行，请勿重复提交" |
| 重复台账 | `DUPLICATE_LEDGER` | 导入台账号已存在 | "离线台账LEDGER-001已存在，重复回填被拦截" |
| 线上线下冲突 | `ONLINE_OFFLINE_CONFLICT` | 导入工单号已存在 | "工单号WO2024001已存在，线上线下冲突被拦截" |
| 未认证 | `UNAUTHORIZED` | Token无效或过期 | "认证令牌无效或已过期" |
| 工单不存在 | `NOT_FOUND` | 访问已删除工单 | "工单不存在" |

## 🔌 API 接口文档

### 认证接口

```
POST /api/auth/login
Content-Type: application/json

{
  "username": "meter_supervisor",
  "password": "123456"
}
```

返回:
```json
{
  "token": "eyJhbGciOiJIUzI1NiIs...",
  "user": {
    "id": "user-002",
    "username": "meter_supervisor",
    "name": "抄表主管-李四",
    "role": "meter_supervisor",
    "roleName": "抄表主管"
  }
}
```

其他接口需在 Header 中携带:
```
Authorization: Bearer <token>
```

### 工单接口

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/workorders/stats` | 获取当前角色的统计数据 |
| GET | `/api/workorders` | 获取工单列表（自动按角色过滤） |
| GET | `/api/workorders/:id` | 获取工单详情 |
| POST | `/api/workorders` | 创建新工单 |
| PUT | `/api/workorders/:id/report` | 更新报漏报修信息 |
| PUT | `/api/workorders/:id/dispatch` | 更新抢修派单信息 |
| PUT | `/api/workorders/:id/visit` | 更新用户回访信息 |
| POST | `/api/workorders/status` | 变更工单状态（含权限/版本/证据校验） |
| POST | `/api/workorders/batch-status` | 批量变更状态（逐条返回结果） |

### 导入接口

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/import` | 批量导入工单（自动冲突检测） |
| GET | `/api/import/batches` | 获取导入批次列表 |
| GET | `/api/import/ledgers` | 获取离线台账列表 |

### 接口校验机制

所有状态变更接口自动执行以下校验:

1. **角色权限校验**: 校验当前角色是否允许执行该状态转换
2. **处理人校验**: 校验工单当前处理人是否为当前用户
3. **版本校验**: 校验提交的 version 是否与当前版本一致
4. **必填证据校验**: 校验各模块证据类型是否齐全（photo/video/receipt等）
5. **材料完整性校验**: 校验三环节信息是否完整
6. **状态流转校验**: 校验状态转换是否符合状态机规则

### 批量接口返回格式

```json
{
  "total": 3,
  "success": 1,
  "fail": 2,
  "batchId": "batch-xxx",
  "items": [
    {
      "id": "wo-001",
      "orderNo": "WO20240601001",
      "success": true,
      "message": "操作成功"
    },
    {
      "id": "wo-002",
      "orderNo": "WO20240601002",
      "success": false,
      "message": "材料不齐全，缺少：抢修派单",
      "exceptionCode": "MISSING_MATERIAL"
    },
    {
      "id": "wo-003",
      "orderNo": "WO20240601003",
      "success": false,
      "message": "版本冲突：当前版本为2，提交版本为1",
      "exceptionCode": "VERSION_MISMATCH"
    }
  ]
}
```

## 💾 数据库表结构

### 核心表

1. **users** - 用户表
2. **work_orders** - 抢修工单表
3. **attachments** - 附件表
4. **processing_records** - 处理记录表
5. **audit_notes** - 审计备注表
6. **exception_reasons** - 异常原因表
7. **import_batches** - 导入批次表
8. **offline_ledgers** - 离线台账表

### 索引优化

- `work_orders(status)` - 按状态快速查询
- `work_orders(current_handler)` - 按处理人快速筛选
- `work_orders(batch_id)` - 按批次查询
- `processing_records(work_order_id)` - 工单处理记录
- `exception_reasons(work_order_id)` - 工单异常记录

## 🔒 安全机制

1. **CORS 白名单**: 仅允许 `http://localhost:3104` 跨域访问
2. **JWT 认证**: 所有业务接口需携带有效 Token
3. **角色权限**: 基于角色的访问控制，各环节只能处理权限内操作
4. **版本乐观锁**: 防止并发修改冲突
5. **外键约束**: SQLite 外键约束保证数据一致性
6. **审计追踪**: 所有操作留痕，支持完整追溯
7. **异常拦截**: 批量导入自动拦截重复和冲突数据

## 🧪 测试建议

### 角色切换测试
1. 登录不同角色，验证列表筛选、详情权限、操作按钮显示
2. 验证越权操作被拦截（如窗口人员尝试审核）

### 直接打接口测试
```bash
# 测试越权
curl -X POST http://localhost:8104/api/workorders/status \
  -H "Authorization: Bearer <window_staff_token>" \
  -H "Content-Type: application/json" \
  -d '{"workOrderId":"wo-001","targetStatus":"review_passed","version":1,"reason":"越权测试"}'
# 预期: 返回 403 权限不足

# 测试版本冲突
curl -X POST http://localhost:8104/api/workorders/status \
  -H "Authorization: Bearer <meter_supervisor_token>" \
  -H "Content-Type: application/json" \
  -d '{"workOrderId":"wo-001","targetStatus":"review_passed","version":999,"reason":"旧版本测试"}'
# 预期: 返回版本冲突错误

# 测试缺材料
curl -X POST http://localhost:8104/api/workorders/status \
  -H "Authorization: Bearer <meter_supervisor_token>" \
  -H "Content-Type: application/json" \
  -d '{"workOrderId":"wo-002","targetStatus":"review_passed","version":1,"reason":"缺材料测试"}'
# 预期: 返回材料缺失错误
```

### 刷新一致性测试
1. 操作后刷新页面，验证列表、详情、统计、操作记录状态一致
2. 刷新数据库连接后重新查询，验证数据持久化正确

## 📝 端口一致性说明

系统所有配置统一使用以下端口，无其他硬编码端口:

| 配置项 | 值 | 文件位置 |
|--------|----|----------|
| 前端端口 | 3104 | `frontend/vite.config.ts`, `frontend/package.json` |
| 后端端口 | 8104 | `backend/.env`, `backend/internal/config/config.go` |
| CORS 白名单 | http://localhost:3104 | `backend/.env`, `backend/internal/middleware/auth.go` |
| API 地址 | http://localhost:8104/api | `frontend/app/utils/api.ts` |
| README 启动说明 | 3104/8104 | `README.md` |

## 🔧 常见问题

### Q: 后端启动失败，提示数据库目录不存在？
A: 系统会自动创建 `backend/data` 目录，如遇权限问题请手动创建。

### Q: 前端无法调用后端 API？
A: 检查后端是否启动在 8104 端口，CORS 配置是否正确，API 地址是否为 `http://localhost:8104/api`。

### Q: 登录失败？
A: 确认演示账号已正确初始化。首次启动后端会自动创建用户表和演示数据。

### Q: 如何重置数据库？
A: 删除 `backend/data/water_workorder.db` 文件，重启后端即可自动重建。

## 📄 License

Internal Use Only
