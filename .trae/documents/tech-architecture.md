## 1. 架构设计

```mermaid
graph TB
    subgraph "前端 (React + Rsbuild :3106)"
        A["页面组件"] --> B["状态管理 Zustand"]
        B --> C["API 请求层"]
    end
    subgraph "后端 (Node + Fastify :8106)"
        D["路由层 Route"] --> E["业务逻辑 Service"]
        E --> F["数据访问 Repository"]
    end
    subgraph "数据层"
        G["SQLite 本地文件"]
    end
    C -->|"HTTP 请求"| D
    F --> G
```

## 2. 技术说明

- 前端：React 18 + Rsbuild + TypeScript + Tailwind CSS + Zustand
- 初始化工具：Rsbuild CLI
- 后端：Node.js + Fastify + TypeScript
- 数据库：SQLite（项目内本地文件 `data/loss_records.db`）
- 前端端口：3106
- 后端端口：8106

## 3. 路由定义

| 路由 | 用途 |
|------|------|
| `/` | 登录/角色选择页 |
| `/records` | 损耗记录列表页 |
| `/records/:id` | 损耗记录详情页 |
| `/audit/:id` | 审计轨迹页 |
| `/warning` | 到期预警页 |

## 4. API 定义

### 4.1 认证

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/auth/login` | 登录，返回角色信息 |
| GET | `/api/auth/me` | 获取当前用户信息 |

### 4.2 损耗记录

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/records` | 获取损耗记录列表（支持筛选：status, module, group, keyword） |
| GET | `/api/records/:id` | 获取损耗记录详情（含处理记录、附件、审计备注） |
| POST | `/api/records` | 新建损耗记录 |
| PUT | `/api/records/:id/submit` | 提交损耗记录 |
| PUT | `/api/records/:id/approve` | 审核通过 |
| PUT | `/api/records/:id/reject` | 退回（需填写退回意见） |
| PUT | `/api/records/:id/resubmit` | 重新提交（补正后） |
| PUT | `/api/records/:id/archive` | 复核归档 |
| PUT | `/api/records/:id/supplement` | 补正材料 |
| POST | `/api/records/batch` | 批量处理 |

### 4.3 其他

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/records/:id/audit-trail` | 获取审计轨迹 |
| GET | `/api/warnings` | 获取到期预警（分组） |
| GET | `/api/stats` | 获取统计数据 |

### 4.4 TypeScript 类型定义

```typescript
type RecordStatus = "待提交" | "审核中" | "已退回" | "重新提交" | "复核中" | "已归档"
type BusinessModule = "损耗登记" | "盘点复核" | "损耗记录登记"
type ExceptionType = "材料缺失" | "权限不足" | "时限超期" | "状态冲突" | null
type WarningGroup = "正常" | "临期" | "逾期"

interface LossRecord {
  id: string
  recordNo: string
  productName: string
  productCategory: string
  lossQuantity: number
  lossAmount: number
  lossReason: string
  exceptionType: ExceptionType
  status: RecordStatus
  businessModule: BusinessModule
  currentHandler: string
  currentHandlerRole: string
  createdBy: string
  deadline: string
  version: number
  createdAt: string
  updatedAt: string
}

interface ProcessingRecord {
  id: string
  recordId: string
  handlerName: string
  handlerRole: string
  action: string
  opinion: string
  attachments: Attachment[]
  auditNote: string
  createdAt: string
}

interface Attachment {
  id: string
  recordId: string
  fileName: string
  fileUrl: string
  uploadedBy: string
  uploadedAt: string
}

interface AuditNote {
  id: string
  recordId: string
  content: string
  createdBy: string
  createdAt: string
}

interface BatchResult {
  recordId: string
  recordNo: string
  success: boolean
  reason: string | null
}

interface WarningItem {
  recordId: string
  recordNo: string
  productName: string
  currentHandler: string
  deadline: string
  remainingHours: number
  group: WarningGroup
}

interface ApiError {
  code: string
  message: string
  type: ExceptionType
}
```

## 5. 服务端架构图

```mermaid
graph LR
    A["Route 路由层"] --> B["Service 业务层"]
    B --> C["Repository 数据层"]
    C --> D["SQLite"]
```

### 5.1 后端校验规则

- **角色校验**：提交时校验当前用户角色是否匹配当前节点所需角色
- **处理人校验**：校验当前用户是否为记录指定的当前处理人
- **状态校验**：校验记录状态是否允许当前操作
- **版本校验**：提交时携带 version，后端比对是否为最新版本，防止旧版本覆盖
- **必填证据校验**：提交/重新提交时校验必填字段和证据附件

### 5.2 拦截规则

| 异常类型 | 触发条件 | 返回码 |
|----------|----------|--------|
| 越权 | 角色不匹配当前节点 | 403 |
| 重复提交 | 同一记录同时被多人操作 | 409 |
| 状态冲突 | 记录状态已变更 | 409 |
| 旧版本提交 | version 不匹配 | 409 |
| 缺证据 | 必填附件/字段缺失 | 422 |

## 6. 数据模型

### 6.1 数据模型定义

```mermaid
erDiagram
    "loss_records" {
        string id PK
        string record_no
        string product_name
        string product_category
        real loss_quantity
        real loss_amount
        string loss_reason
        string exception_type
        string status
        string business_module
        string current_handler
        string current_handler_role
        string created_by
        string deadline
        integer version
        string created_at
        string updated_at
    }
    "attachments" {
        string id PK
        string record_id FK
        string file_name
        string file_url
        string uploaded_by
        string uploaded_at
    }
    "processing_records" {
        string id PK
        string record_id FK
        string handler_name
        string handler_role
        string action
        string opinion
        string audit_note
        string created_at
    }
    "audit_notes" {
        string id PK
        string record_id FK
        string content
        string created_by
        string created_at
    }
    "processing_attachments" {
        string id PK
        string processing_id FK
        string file_name
        string file_url
        string uploaded_by
        string uploaded_at
    }
    "loss_records" ||--o{ "attachments" : "has"
    "loss_records" ||--o{ "processing_records" : "has"
    "loss_records" ||--o{ "audit_notes" : "has"
    "processing_records" ||--o{ "processing_attachments" : "has"
```

### 6.2 数据定义语言

```sql
CREATE TABLE IF NOT EXISTS loss_records (
  id TEXT PRIMARY KEY,
  record_no TEXT NOT NULL UNIQUE,
  product_name TEXT NOT NULL,
  product_category TEXT NOT NULL,
  loss_quantity REAL NOT NULL,
  loss_amount REAL NOT NULL,
  loss_reason TEXT NOT NULL,
  exception_type TEXT,
  status TEXT NOT NULL DEFAULT '待提交',
  business_module TEXT NOT NULL,
  current_handler TEXT NOT NULL,
  current_handler_role TEXT NOT NULL,
  created_by TEXT NOT NULL,
  deadline TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS attachments (
  id TEXT PRIMARY KEY,
  record_id TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_url TEXT NOT NULL,
  uploaded_by TEXT NOT NULL,
  uploaded_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  FOREIGN KEY (record_id) REFERENCES loss_records(id)
);

CREATE TABLE IF NOT EXISTS processing_records (
  id TEXT PRIMARY KEY,
  record_id TEXT NOT NULL,
  handler_name TEXT NOT NULL,
  handler_role TEXT NOT NULL,
  action TEXT NOT NULL,
  opinion TEXT DEFAULT '',
  audit_note TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  FOREIGN KEY (record_id) REFERENCES loss_records(id)
);

CREATE TABLE IF NOT EXISTS processing_attachments (
  id TEXT PRIMARY KEY,
  processing_id TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_url TEXT NOT NULL,
  uploaded_by TEXT NOT NULL,
  uploaded_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  FOREIGN KEY (processing_id) REFERENCES processing_records(id)
);

CREATE TABLE IF NOT EXISTS audit_notes (
  id TEXT PRIMARY KEY,
  record_id TEXT NOT NULL,
  content TEXT NOT NULL,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  FOREIGN KEY (record_id) REFERENCES loss_records(id)
);

CREATE INDEX IF NOT EXISTS idx_loss_records_status ON loss_records(status);
CREATE INDEX IF NOT EXISTS idx_loss_records_handler ON loss_records(current_handler);
CREATE INDEX IF NOT EXISTS idx_loss_records_module ON loss_records(business_module);
CREATE INDEX IF NOT EXISTS idx_loss_records_deadline ON loss_records(deadline);
CREATE INDEX IF NOT EXISTS idx_attachments_record ON attachments(record_id);
CREATE INDEX IF NOT EXISTS idx_processing_records_record ON processing_records(record_id);
CREATE INDEX IF NOT EXISTS idx_audit_notes_record ON audit_notes(record_id);
```
