# 城市公交公司-月底集中处理线路巡检单系统

## 项目概述

线路巡检、异常上报、整改跟踪三位一体的线路巡检单管理系统。核心业务逻辑：
- **三者对不上不能推进**：线路巡检材料、异常上报时限、整改跟踪证据必须齐全才能推进状态
- **角色驱动**：线路巡检登记员 → 线路巡检审核主管 → 城市公交公司复核负责人
- **状态流转**：调度员提交 → 线路主管 → 运营中心确认
- **月底集中处理**：到期预警（正常、临期、逾期）一目了然

## 技术栈

- **前端**：Next.js 14 App Router + TypeScript + Tailwind CSS
- **后端**：Go 1.22 + Echo v4
- **数据库**：SQLite 3（本地文件存储）
- **认证**：JWT Token
- **端口**：前端 3009，后端 8009

## 端口配置说明

所有端口配置已统一，请勿修改：
- 前端服务端口：`3009`
- 后端服务端口：`8009`
- 前端API请求地址：`http://localhost:8009`
- 后端CORS白名单：`http://localhost:3009`
- 后端监听地址：`:8009`

## 目录结构

```
trae-123-9/
├── backend/                    # Go 后端服务
│   ├── cmd/
│   │   └── main.go            # 服务入口
│   ├── internal/
│   │   ├── models/            # 数据模型
│   │   ├── handlers/          # HTTP 处理器
│   │   ├── middleware/        # 中间件（认证、权限、CORS）
│   │   ├── service/           # 业务逻辑层
│   │   └── database/          # 数据库连接
│   ├── data/
│   │   ├── schema.sql         # 数据库表结构
│   │   ├── seed.sql           # 初始化数据
│   │   └── inspection.db      # SQLite 数据库文件（运行时生成）
│   └── go.mod
├── frontend/                   # Next.js 前端
│   ├── app/                   # App Router 页面
│   ├── components/            # 通用组件
│   ├── hooks/                 # React Hooks
│   ├── lib/                   # API 客户端
│   ├── types/                 # TypeScript 类型定义
│   └── package.json
└── README.md
```

## 快速开始

### 环境要求

- Go 1.22+
- Node.js 18+
- npm 或 yarn

### 1. 初始化数据库

数据库会在后端服务启动时自动初始化：
- 自动执行 `backend/data/schema.sql` 创建表结构
- 自动执行 `backend/data/seed.sql` 插入演示数据

**数据库文件位置**：`backend/data/inspection.db`

如需重新初始化：
```bash
rm backend/data/inspection.db
```

### 2. 启动后端服务

```bash
cd backend
go mod tidy
go run cmd/main.go
# 或
go build -o inspection-server cmd/main.go
./inspection-server
```

后端服务将在 `http://localhost:8009` 启动。

### 3. 启动前端服务

```bash
cd frontend
npm install
npm run dev
```

前端服务将在 `http://localhost:3009` 启动。

### 4. 访问系统

打开浏览器访问：`http://localhost:3009`

## 演示账号

所有账号密码统一为：`password123`

| 用户名 | 姓名 | 角色 | 权限说明 |
|--------|------|------|----------|
| `registrar01` | 张登记 | 线路巡检登记员 | 创建巡检单、提交审核、添加巡检记录、异常上报、整改跟踪、退回补正 |
| `supervisor01` | 李主管 | 线路巡检审核主管 | 审核巡检单、审核通过/退回补正、发现异常标记 |
| `reviewer01` | 王复核 | 城市公交公司复核负责人 | 最终确认归档、确认通过/退回补正、月底集中处理 |

## 四类测试单据说明

系统预置7张测试单据，覆盖四类测试场景：

### 1. 正常流转单据

| 单据编号 | 状态 | 说明 |
|----------|------|------|
| `INSP-2026-0001` | 待确认 | 1路公交，材料齐全，无异常，待运营中心确认 |
| `INSP-2026-0002` | 待审核 | 2路公交，材料齐全，无异常，待主管审核 |

### 2. 缺材料单据

| 单据编号 | 状态 | 说明 |
|----------|------|------|
| `INSP-2026-0003` | 待审核 | 3路公交，**缺少巡检材料**（0份），提交审核时会被拦截 |

### 3. 超时/逾期单据

| 单据编号 | 状态 | 说明 |
|----------|------|------|
| `INSP-2026-0004` | 待审核 | 4路公交，**已逾期20天**（到期日2026-05-25） |
| `INSP-2026-0005` | 整改中 | 5路公交，有2处异常，**整改证据缺失**（0/4份），**异常上报时限2026-06-08已过** |

### 4. 退回补正/状态冲突单据

| 单据编号 | 状态 | 说明 |
|----------|------|------|
| `INSP-2026-0006` | 已退回 | 6路公交，被主管退回，需补正异常原因 |
| `INSP-2026-0007` | 已确认 | 7路公交，完整流程示例：发现异常→整改完成→确认通过，有整改证据 |

## 异常样例说明

系统预置了多种异常类型和等级：

| 异常类型 | 说明 | 等级 |
|----------|------|------|
| `facility_damage` | 设施损坏 | 较大(major) |
| `road_damage` | 路面损坏 | 一般(minor) |
| `signal_fault` | 信号故障 | - |

| 异常原因 | 说明 |
|----------|------|
| `natural_wear` | 自然老化 |
| `traffic_accident` | 交通事故 |
| `unknown` | 待查明 |

## 核心业务规则

### 1. 三者关联校验

状态变更时必须校验：
- **线路巡检材料**：至少1份，提交审核时校验
- **异常上报时限**：异常需在时限内上报，逾期不能推进
- **整改跟踪证据**：每项异常需要2份证据（整改前+整改后），不足不能推进

### 2. 状态流转主链路

```
草稿(draft)
    ↓ 登记员提交
待审核(pending_review)
    ↓ 主管审核
    ├─→ 发现异常 → 整改中(rectifying) → 整改完成
    ├─→ 退回补正 → 已退回(rejected) → 重新提交
    └─→ 审核通过 → 待确认(pending_confirm)
                                    ↓ 运营中心确认
                                    ├─→ 退回补正
                                    └─→ 已确认(confirmed) → 归档(closed)
```

### 3. 权限控制

| 操作 | 登记员 | 主管 | 复核人 |
|------|--------|------|--------|
| 创建巡检单 | ✓ | ✗ | ✗ |
| 提交审核 | ✓ | ✗ | ✗ |
| 审核通过 | ✗ | ✓ | ✗ |
| 退回补正 | ✗ | ✓ | ✓ |
| 发现异常 | ✗ | ✓ | ✗ |
| 整改完成 | ✓ | ✓ | ✗ |
| 确认归档 | ✗ | ✗ | ✓ |
| 添加记录 | ✓ | ✓ | ✗ |

### 4. 后端接口防护

所有写操作都会校验：
- **越权访问**：角色权限校验
- **重复提交**：版本号(version)校验
- **状态冲突**：状态流转合法性校验
- **旧版本提交**：版本号必须匹配当前版本
- **缺材料/证据**：三量关联校验
- **当前处理人**：必须是当前处理人才能操作

### 5. 列表分组

- **待确认**：`pending_confirm` 状态
- **异常**：`rectifying` 状态 或 有异常记录
- **已复查**：`confirmed` / `closed` 状态

### 6. 到期预警

- **正常**：到期日 > 7天
- **临期**：0天 ≤ 到期日 ≤ 7天
- **逾期**：到期日 < 0天

## API 接口说明

### 认证接口

```bash
# 登录
POST /api/auth/login
Body: { "username": "registrar01", "password": "password123" }

# 获取当前用户
GET /api/auth/me
Header: Authorization: Bearer {token}
```

### 巡检单接口

```bash
# 获取列表（自动按角色过滤）
GET /api/orders?status=pending_review&page=1&page_size=20

# 获取统计
GET /api/orders/statistics

# 获取到期预警
GET /api/orders/warnings

# 获取详情
GET /api/orders/{id}

# 创建（仅登记员）
POST /api/orders
Body: { "line_name": "1路", "inspection_date": "2026-06-14", "inspector": "张登记", "due_date": "2026-06-21" }

# 更新（仅登记员，草稿/退回状态）
PUT /api/orders
Body: { "id": 1, "version": 1, ... }

# 状态变更操作
POST /api/orders/action
Body: { "id": 1, "version": 1, "action": "submit", "remark": "..." }

# 批量操作
POST /api/orders/batch-action
Body: { "items": [{"id":1,"version":1},{"id":2,"version":3}], "action": "approve", "remark": "..." }

# 添加记录
POST /api/orders/records
Body: { "order_id": 1, "record_type": "inspection", "content": "...", "location": "..." }

# 添加异常原因（record_id 必须是异常记录）
POST /api/orders/exception-causes
Body: { "order_id": 1, "record_id": 5, "cause_type": "natural_wear", "description": "..." }

# 添加整改跟踪（record_id 必须是异常记录）
POST /api/orders/rectification-trackings
Body: { "order_id": 1, "record_id": 5, "tracking_step": "现场整改", "action_description": "...", "evidence_required": 2 }

# 上传附件（evidence_type 须匹配 record_id 的 record_type；整改证据必须关联记录节点）
POST /api/orders/attachments
Body: {
  "order_id": 1,
  "record_id": 5,           // 可选，关联巡检/异常/整改记录ID
  "tracking_id": 0,         // 可选，关联整改跟踪ID（若提供则自动回填 record_id）
  "file_name": "整改后照片.jpg",
  "file_path": "/data/attachments/INSP-2026-0001/整改后照片.jpg",
  "file_type": "image/jpeg",
  "file_size": 1024000,
  "evidence_type": "after_repair"  // 可选，证据类型须匹配记录类型
}

# evidence_type 与 record_type 对应关系：
#   inspection_material → record_type=inspection
#   before_repair/after_repair → record_type=exception
#   rectification_report/acceptance → record_type=rectification 或 exception
#   无 record_id 时只允许 evidence_type 为空或 inspection_material
```

### Action 操作类型

| 操作值 | 说明 | 可用状态 |
|--------|------|----------|
| `submit` | 提交审核 | draft |
| `re_submit` | 重新提交 | rejected |
| `approve` | 审核通过 | pending_review |
| `reject` | 退回补正 | pending_review, pending_confirm |
| `find_exception` | 发现异常 | pending_review |
| `rectify_complete` | 整改完成 | rectifying |
| `confirm` | 确认归档 | pending_confirm |
| `archive` | 归档 | confirmed |

### 错误码说明

| 错误码 | HTTP状态 | 说明 |
|--------|----------|------|
| `AUTH_REQUIRED` | 401 | 需要登录 |
| `INVALID_TOKEN` | 401 | Token无效 |
| `PERMISSION_DENIED` | 403 | 权限不足 |
| `NOT_ASSIGNED_TO_YOU` | 403 | 非当前处理人 |
| `ORDER_NOT_FOUND` | 404 | 单据不存在 |
| `VERSION_MISMATCH` | 409 | 版本不匹配 |
| `STATUS_CONFLICT` | 409 | 状态冲突 |
| `INVALID_TRANSITION` | 409 | 无效的状态流转 |
| `MISSING_INSPECTION_MATERIAL` | 400 | 缺少巡检材料 |
| `MISSING_RECTIFICATION_EVIDENCE` | 400 | 缺少整改证据 |
| `EXCEPTION_OVERDUE` | 400 | 异常上报已逾期 |
| `RECTIFICATION_OVERDUE` | 400 | 整改已逾期 |
| `INVALID_RECORD` | 400 | 关联记录不存在或不属于该单据 |
| `INVALID_TRACKING` | 400 | 关联整改跟踪不存在或不属于该单据 |
| `INVALID_RECORD_TYPE` | 400 | 记录类型不匹配（如异常原因只能挂异常记录，整改跟踪只能挂异常记录，证据类型须匹配记录类型） |
| `TRACKING_RECORD_MISMATCH` | 400 | 整改跟踪与关联记录不匹配 |
| `EVIDENCE_REQUIRES_RECORD` | 400 | 整改证据必须关联记录节点 |
| `INVALID_CREDENTIALS` | 401 | 用户名或密码错误 |

## 数据库表结构

- `users` - 用户表
- `inspection_orders` - 巡检单主表
- `inspection_records` - 巡检记录表（巡检/异常/整改）
- `exception_causes` - 异常原因表
- `rectification_trackings` - 整改跟踪表
- `attachments` - 附件表
- `processing_records` - 处理记录表（审计日志）
- `audit_notes` - 审计备注表

## 验证测试

### 直接调用API测试示例

```bash
# 1. 登录获取token
TOKEN=$(curl -s -X POST http://localhost:8009/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"registrar01","password":"password123"}' | jq -r .token)

# 2. 获取列表
curl -H "Authorization: Bearer $TOKEN" http://localhost:8009/api/orders

# 3. 测试越权（用登记员token尝试审核）
curl -s -X POST http://localhost:8009/api/orders/action \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"id":2,"version":1,"action":"approve"}'
# 应返回 PERMISSION_DENIED

# 4. 测试缺材料拦截
curl -s -X POST http://localhost:8009/api/orders/action \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"id":3,"version":1,"action":"submit"}'
# 应返回 MISSING_INSPECTION_MATERIAL

# 5. 测试版本不匹配
curl -s -X POST http://localhost:8009/api/orders/action \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"id":1,"version":999,"action":"confirm"}'
# 应返回 VERSION_MISMATCH
```

## 角色切换测试

1. 使用 `registrar01` 登录：查看可操作的草稿/退回/整改中单据
2. 使用 `supervisor01` 登录：查看待审核的单据
3. 使用 `reviewer01` 登录：查看待确认的单据
4. 验证列表筛选、详情操作、批量处理是否随角色变化

## 月底处理流程

1. 登录 `reviewer01` 账号
2. 进入「到期预警」页面，重点关注**逾期**单据
3. 进入「线路巡检单」页面，按「待确认」分组
4. 可勾选多条单据进行**批量确认归档**
5. 批量结果会逐条显示成功/失败原因（如：某单据缺证据）

## 注意事项

1. SQLite 数据库文件位于 `backend/data/inspection.db`，删除后重启服务可重新初始化
2. 密码使用 bcrypt 加密，默认密码 `password123` 的哈希已预置在 seed.sql 中
3. 所有时间使用服务器本地时间
4. 版本号(version)用于乐观锁，每次状态变更自动+1
5. 刷新页面后，列表、详情、统计、操作记录应保持一致

## 开发说明

### 后端开发

```bash
cd backend
go mod tidy
go run cmd/main.go
```

### 前端开发

```bash
cd frontend
npm install
npm run dev
```

### 构建生产版本

```bash
# 后端
cd backend
go build -o inspection-server cmd/main.go

# 前端
cd frontend
npm run build
npm start
```

## 许可证

MIT
