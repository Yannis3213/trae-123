# 维修服务平台-批量导入后校验维修报价单系统

## 系统概述

本系统为「维修服务平台-批量导入后校验维修报价单系统」，实现维修报价单从创建、审核、复核到归档的全流程管理，支持批量导入、多角色协同、证据校验和状态流转。

## 技术栈

| 层级 | 技术 | 端口 |
|------|------|------|
| 前端 | Next.js 14 (App Router) + TypeScript + Tailwind CSS | 3006 |
| 后端 | Go + Echo v4 + GORM | 8006 |
| 数据库 | SQLite | - |

## 端口配置

> **重要：前端、后端、CORS、API 地址统一使用以下端口配置，切勿修改为其他值。**

- 前端地址：`http://localhost:3006`
- 后端地址：`http://localhost:8006`
- 后端 CORS 白名单：`http://localhost:3006`
- 前端 API 代理：`/api/*` → `http://localhost:8006/*`

## 目录结构

```
trae-123-6/
├── backend/                    # Go 后端
│   ├── main.go                 # 应用入口
│   ├── go.mod                  # Go 模块配置
│   ├── config/                 # 配置常量（端口、密钥等）
│   ├── database/               # 数据库初始化与 Seed 数据
│   │   ├── db.go               # SQLite 连接
│   │   └── seed.go             # 初始化数据脚本
│   ├── models/                 # GORM 数据模型
│   ├── middleware/             # 中间件（CORS、JWT 认证）
│   ├── handlers/               # API 处理器
│   ├── routes/                 # 路由注册
│   └── data/                   # SQLite 数据库文件目录
│       └── repair_quote.db     # 自动生成的数据库文件
└── frontend/                   # Next.js 前端
    ├── app/                    # App Router 页面
    │   ├── layout.tsx
    │   ├── page.tsx            # 首页重定向
    │   ├── login/              # 登录页
    │   └── dashboard/          # 工作台（列表+详情）
    ├── components/             # React 组件
    ├── lib/                    # 工具库（API 封装、鉴权）
    ├── types/                  # TypeScript 类型定义
    └── package.json
```

## 快速启动

### 1. 启动后端

```bash
cd backend

# 首次运行：下载依赖
go mod tidy

# 编译并启动
go run main.go
# 或编译后执行
go build -o server . && ./server
```

后端启动后：
- 服务监听：`http://localhost:8006`
- 健康检查：`http://localhost:8006/health`
- SQLite 数据库会自动在 `backend/data/repair_quote.db` 创建
- **首次启动会自动执行 Seed 数据初始化**

### 2. 启动前端

```bash
cd frontend

# 首次运行：安装依赖
npm install

# 启动开发服务器
npm run dev
```

前端启动后：
- 访问地址：`http://localhost:3006`
- 自动跳转到登录页

## SQLite 初始化说明

系统使用 SQLite 作为数据库，无需额外安装数据库服务。

- **数据库路径**：`backend/data/repair_quote.db`
- **自动建表**：后端启动时通过 GORM `AutoMigrate` 自动创建所有数据表
- **自动初始化**：`database/seed.go` 在首次启动时自动写入演示数据
- **重置数据库**：删除 `backend/data/repair_quote.db` 文件后重启后端即可

### 数据表清单

| 表名 | 说明 |
|------|------|
| users | 用户账号（含 bcrypt 加密密码） |
| repair_quotes | 维修报价单主表 |
| quote_attachments | 报价单附件（报价确认/支付/发票等证据） |
| processing_records | 状态流转处理记录（含退回意见、补正原因） |
| audit_notes | 审计备注 |
| abnormal_reasons | 异常原因记录（缺材料、逾期、状态冲突等） |
| import_batches | 批量导入批次（关联离线台账） |
| role_permissions | 角色权限配置 |

## 演示账号

所有演示账号密码统一为：**`123456`**

| 用户名 | 角色编码 | 角色名称 | 岗位说明 |
|--------|----------|----------|----------|
| `registrar01` | registrar | 维修报价登记员 | 发起/补正维修报价单 |
| `auditor01` | auditor | 维修报价审核主管 | 办理报价审核 |
| `reviewer01` | reviewer | 维修服务平台复核负责人 | 复核归档 |
| `cs01` | cs | 客服专员 | 查看自己的待处理队列 |
| `dispatcher01` | dispatcher | 师傅调度 | 查看自己的待处理队列 |
| `manager01` | manager | 服务经理 | 查看全部单据，全权限 |

### 登录页使用

登录页下方提供 **6 个演示账号快捷登录按钮**，点击即可一键登录对应角色，方便测试各角色权限差异。

## 角色权限与队列视图

### 权限矩阵

| 操作 | 登记员 | 审核主管 | 复核负责人 | 客服 | 调度 | 经理 |
|------|--------|----------|------------|------|------|------|
| 查看全部单据 | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
| 查看自己创建/处理的单据 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| 创建报价单 | ✅ | ❌ | ❌ | ❌ | ❌ | ✅ |
| 补正后重新提交 | ✅ (returned→pending) | ❌ | ❌ | ❌ | ❌ | ✅ |
| 审核通过/退回 | ❌ | ✅ | ❌ | ❌ | ❌ | ✅ |
| 复核/归档 | ❌ | ❌ | ✅ | ❌ | ❌ | ✅ |
| 批量处理 | ❌ | ✅ | ✅ | ❌ | ❌ | ✅ |

### 列表筛选规则

- **登记员 (registrar)**：只看到自己创建的 `待签收(pending_review)` 和 `异常回传(returned)` 单据
- **审核主管 (auditor)**：只看到当前处理人是自己的 `待签收` 和 `异常回传` 单据
- **复核负责人 (reviewer)**：只看到 `审核通过(audited)` 状态单据
- **客服/调度 (cs/dispatcher)**：只看到当前处理人是自己的单据
- **服务经理 (manager)**：无限制，全部可见

## 四类演示单据（含异常样例）

系统内置 4 张覆盖不同场景的演示维修报价单：

### 1️⃣ Q2024060001 - 正常流转单

| 字段 | 值 |
|------|-----|
| 客户 | 张伟 |
| 设备 | 空调 格力KFR-35GW |
| 报价金额 | ¥2,850.00 (报价确认与实际金额一致) |
| 当前状态 | 待签收 (pending_review) |
| 逾期 | 否 |
| 证据完整性 | ✅ 报价确认 ✅ 客户支付 ✅ 发票回写 (三类齐全) |
| 数据来源 | 线下台账导入 (批次 IMP2024060001) |
| 离线台账号 | XZ20240601001 |

**测试场景**：正常流程审核 → 审核通过 → 复核 → 归档

### 2️⃣ Q2024060002 - 缺材料单

| 字段 | 值 |
|------|-----|
| 客户 | 李娜 |
| 设备 | 冰箱 海尔BCD-452WDPF |
| 报价金额 | ¥1,580.00 |
| 当前状态 | 待签收 (pending_review) |
| 逾期 | 否 |
| 证据完整性 | ✅ 报价确认 ✅ 客户支付 ❌ 发票回写 (**缺少发票**) |
| NeedSupplement | true |
| 异常原因 | `missing_material` - "缺少发票凭证，财务无法入账" |

**测试场景**：因缺发票被拦截，无法推进到审核通过，需补充证据后重新提交

### 3️⃣ Q2024060003 - 超时逾期单

| 字段 | 值 |
|------|-----|
| 客户 | 王芳 |
| 设备 | 洗衣机 美的MG100V11D |
| 报价金额 | ¥980.00 |
| 当前状态 | 待签收 (pending_review) |
| 逾期 | ✅ **是** (Deadline 已过期3天) |
| 证据完整性 | ✅ 报价确认 ✅ 客户支付 ✅ 发票回写 |
| 异常原因 | `overdue` - "已超过审核期限，请尽快处理" |
| 审计备注 | 服务经理标记优先处理 |

**测试场景**：逾期单据始终保留在待处理列表中，不会消失，直到审核完成

### 4️⃣ Q2024060004 - 退回补正单

| 字段 | 值 |
|------|-----|
| 客户 | 刘强 |
| 设备 | 热水器 万家乐JSQ30-16Z3 |
| 报价金额 | ¥680.00 |
| 当前状态 | 异常回传 (returned) |
| 当前处理人 | 王登记 (registrar01) |
| 证据完整性 | ✅ 报价确认 ❌ 客户支付 ❌ 发票回写 |
| 退回意见 | 审核主管退回：1.支付凭证照片模糊 2.故障描述不详细 3.缺维修现场照片 |
| 异常原因 | `evidence_missing` - "支付凭证不清晰，故障描述不完整" |
| 版本号 | v2 (已流转过一次) |
| 上一处理人结果 | 登记员提交的材料不完整，信息不够详细 |

**测试场景**：登记员需补正材料后重新提交 (returned→pending_review)，提交时必须填写补正原因

## 页面标签说明

页面仅展示以下三个 Tab，与后端状态对应：

| Tab 名称 | 对应后端状态 |
|----------|--------------|
| 待签收 | `pending_review` |
| 异常回传 | `returned` |
| 签收完成 | `audited` + `completed` + `archived` |

## 状态流转主链路

```
创建 → pending_review (待签收)
             │
     ┌───────┴────────┐
     ▼                ▼
 returned         audited (审核通过)
 (异常回传)           │
     │           ┌────┴─────┐
     │           ▼          ▼
     │      completed    archived
     └─── (补正后重提交)  (已归档)
```

### 流转校验规则

后端会严格校验以下条件，任何一条不满足都会拦截请求：

| 校验项 | 说明 |
|--------|------|
| 角色权限 | 每种角色只能执行特定流转（如登记员不能审核） |
| 状态合法性 | 不能跨状态流转（如 pending 不能直接 archived） |
| 版本号 | 提交版本必须等于当前版本，防止并发冲突 |
| 证据完整性 | 审核通过前必须具备：报价确认、客户支付、发票回写三类证据 |
| 金额一致性 | 报价确认金额必须与单据 EstimatedAmount 一致，否则不能推进 |
| 退回意见 | 退回操作必须填写退回意见 |
| 补正原因 | 从 returned 重新提交必须填写补正原因 |
| 重复提交 | 同一版本不可重复提交 |

### 批量操作

- 批量操作返回**逐条结果**，每条记录包含 `success` 和 `message`
- 支持部分成功、部分失败
- 失败单据可根据原因重试，不影响已成功的单据

## API 接口清单

### 认证相关

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/login` | 登录（返回 JWT） |
| GET | `/api/me` | 获取当前登录用户 |
| POST | `/api/logout` | 登出 |

### 报价单相关

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/quotes` | 列表（自动按角色过滤，支持 status/keyword/page/page_size） |
| GET | `/api/quotes/statistics` | 各状态数量统计（按角色过滤） |
| GET | `/api/quotes/:id` | 详情（含附件、处理记录、审计、异常原因、导入批次） |
| POST | `/api/quotes` | 创建（仅 registrar） |
| PUT | `/api/quotes/:id` | 更新（版本号校验防并发） |
| POST | `/api/quotes/:id/transition` | 状态流转（核心接口，含所有校验） |
| POST | `/api/quotes/batch-transition` | 批量状态流转（返回逐条结果） |
| POST | `/api/quotes/:id/attachments` | 上传附件证据 |
| GET | `/api/quotes/:id/records` | 获取处理记录 |
| POST | `/api/quotes/import` | 批量导入（模拟创建导入批次和单据） |

### 统一响应格式

```json
{
  "code": 0,
  "message": "success",
  "data": {}
}
```

- `code = 0` 表示成功
- `code ≠ 0` 表示失败，`message` 含错误说明

### 状态流转接口示例

**审核通过 (auditor01 身份)**

```bash
POST /api/quotes/<quote_id>/transition
Authorization: Bearer <token>

{
  "to_status": "audited",
  "version": 1,
  "remark": "审核通过，信息完整",
  "evidence_ids": [1, 2, 3]
}
```

**退回补正 (auditor01 身份)**

```bash
POST /api/quotes/<quote_id>/transition
Authorization: Bearer <token>

{
  "to_status": "returned",
  "version": 1,
  "return_opinion": "支付凭证照片模糊，请重新上传清晰照片"
}
```

**补正后重新提交 (registrar01 身份)**

```bash
POST /api/quotes/<quote_id>/transition
Authorization: Bearer <token>

{
  "to_status": "pending_review",
  "version": 2,
  "supplement_reason": "已重新上传清晰的支付凭证，补充了故障现场照片"
}
```

### 批量操作响应示例

```json
{
  "code": 0,
  "message": "success",
  "data": {
    "total": 3,
    "success_count": 2,
    "fail_count": 1,
    "results": [
      { "quote_id": "xxx", "success": true, "message": "success" },
      { "quote_id": "yyy", "success": true, "message": "success" },
      { "quote_id": "zzz", "success": false, "message": "missing evidence types: invoice" }
    ]
  }
}
```

## 数据一致性保障

- **乐观锁**：RepairQuote 表通过 `version` 字段防并发修改，提交时版本不匹配返回 409 冲突
- **事务**：状态流转使用数据库事务，失败自动回滚
- **审计追踪**：每次状态变化都写入 ProcessingRecord，包含操作人、操作时间、上一处理人结果、退回意见、补正原因等完整信息
- **刷新一致性**：列表、详情、统计、操作记录均从同一数据库读取，刷新后完全一致
- **导入溯源**：每个导入单据关联 ImportBatch，可追溯离线台账号、导入批次号、来源和差异
- **冲突拦截**：重复回填、线上线下冲突、覆盖请求会被直接拦截

## 常见问题

### Q: 如何重置数据库？
```bash
rm backend/data/repair_quote.db
# 重启后端即可自动重建
```

### Q: 审核时提示"金额不一致无法推进"？
报价确认（ActualAmount）必须与报价单金额（EstimatedAmount）完全一致。请先在详情页设置 ActualAmount 后再审核通过。

### Q: 批量操作部分成功怎么办？
根据响应中的 `results` 字段，对 `success: false` 的单据根据 `message` 修正后单独重试。

### Q: 直接访问 API 报 401？
请先调用 `/api/login` 获取 token，后续请求在 Header 中携带：
```
Authorization: Bearer <token>
```
