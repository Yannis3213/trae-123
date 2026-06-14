## 1. 架构设计

```mermaid
graph TB
    subgraph Frontend["前端 React+Vite :3103"]
        R["React Router"] --> P1["备件更换单列表页"]
        R --> P2["备件更换单详情页"]
        R --> P3["批量导入结果页"]
        R --> P4["审计轨迹页"]
        P1 --> API["API Client"]
        P2 --> API
        P3 --> API
        P4 --> API
    end
    subgraph Backend["后端 Rust Poem :8103"]
        MW["中间件层"] --> C1["单据控制器"]
        MW --> C2["审核控制器"]
        MW --> C3["导入控制器"]
        MW --> C4["审计控制器"]
        C1 --> S1["单据服务"]
        C2 --> S2["审核服务"]
        C3 --> S3["导入服务"]
        C4 --> S4["审计服务"]
        S1 --> Repo["数据仓库层"]
        S2 --> Repo
        S3 --> Repo
        S4 --> Repo
    end
    subgraph Data["数据层 SQLite"]
        DB[("SQLite 数据库")]
        Seed["Seed 数据"]
    end
    API -->|"HTTP :8103"| MW
    Repo --> DB
    DB --> Seed
```

## 2. 技术说明

- 前端：React@18 + TypeScript + TailwindCSS@3 + Vite + Zustand + React Router
- 前端端口：3103
- 后端：Rust + Poem 框架 + SQLx + SQLite
- 后端端口：8103
- 数据库：SQLite（带 seed 数据初始化）
- CORS 白名单：http://localhost:3103

## 3. 路由定义

| 路由 | 用途 |
|------|------|
| / | 重定向到 /replacement-orders |
| /replacement-orders | 备件更换单列表页（含筛选、批量操作、导入入口） |
| /replacement-orders/:id | 备件更换单详情页（含时间线、审核操作、证据区） |
| /batch-result/:batchId | 批量导入结果页（逐条成功/失败原因） |
| /audit-trail | 审计轨迹页（完整操作流水） |

## 4. API 定义

### 4.1 备件更换单接口

#### GET /api/replacement-orders
获取备件更换单列表
- Query: `status`, `role`, `page`, `page_size`, `keyword`
- Response:
```typescript
interface ReplacementOrderListResponse {
  total: number;
  page: number;
  page_size: number;
  items: ReplacementOrderItem[];
}
interface ReplacementOrderItem {
  id: string;
  order_no: string;
  station_name: string;
  spare_part_name: string;
  quantity: number;
  status: "pending_review" | "approved" | "synced" | "returned";
  current_handler: string;
  current_role: "inspector" | "engineer" | "manager";
  submitter: string;
  version: number;
  created_at: string;
  updated_at: string;
  is_overdue: boolean;
  has_exception: boolean;
}
```

#### GET /api/replacement-orders/:id
获取备件更换单详情
- Response:
```typescript
interface ReplacementOrderDetail {
  id: string;
  order_no: string;
  station_name: string;
  spare_part_name: string;
  spare_part_code: string;
  quantity: number;
  reason: string;
  related_work_order: string;
  status: "pending_review" | "approved" | "synced" | "returned";
  version: number;
  current_handler: string;
  current_role: "inspector" | "engineer" | "manager";
  timeline: TimelineEntry[];
  attachments: Attachment[];
  exception_reasons: ExceptionReason[];
  audit_notes: AuditNote[];
  import_source: ImportSource | null;
  created_at: string;
  updated_at: string;
}
interface TimelineEntry {
  role: "inspector" | "engineer" | "manager";
  handler: string;
  action: "submit" | "approve" | "return" | "resubmit" | "sync" | "archive";
  remark: string;
  created_at: string;
}
interface Attachment {
  id: string;
  filename: string;
  file_type: string;
  file_size: number;
  uploaded_by: string;
  uploaded_at: string;
  is_evidence: boolean;
}
interface ExceptionReason {
  id: string;
  type: "missing_material" | "timeout" | "conflict" | "other";
  description: string;
  created_by: string;
  created_at: string;
}
interface AuditNote {
  id: string;
  content: string;
  operator: string;
  role: string;
  created_at: string;
}
interface ImportSource {
  batch_no: string;
  source: string;
  import_time: string;
  differences: string;
}
```

#### POST /api/replacement-orders
创建备件更换单
- Headers: `X-Role`, `X-User-Id`
- Body:
```typescript
interface CreateReplacementOrderRequest {
  station_name: string;
  spare_part_name: string;
  spare_part_code: string;
  quantity: number;
  reason: string;
  related_work_order?: string;
}
```

#### PUT /api/replacement-orders/:id/process
处理备件更换单（审核/退回/归档）
- Headers: `X-Role`, `X-User-Id`
- Body:
```typescript
interface ProcessOrderRequest {
  action: "approve" | "return" | "sync" | "resubmit";
  remark: string;
  version: number;
  exception_reason?: {
    type: "missing_material" | "timeout" | "conflict" | "other";
    description: string;
  };
}
```
- 校验规则：
  - 验证当前角色是否有权限执行此操作
  - 验证当前处理人是否匹配
  - 验证状态是否允许此操作
  - 验证版本号是否一致（防止旧版本提交）
  - 退回重新提交时比对页面状态与后端记录
  - 缺证据时拒绝提交

- Error Response:
```typescript
interface ProcessOrderError {
  code: "ROLE_UNAUTHORIZED" | "NOT_CURRENT_HANDLER" | "STATUS_CONFLICT"
       | "VERSION_MISMATCH" | "MISSING_EVIDENCE" | "DUPLICATE_SUBMISSION";
  message: string;
  detail: string;
  current_status: string;
  current_version: number;
}
```

### 4.2 批量操作接口

#### POST /api/replacement-orders/batch-process
批量审核/退回归档
- Headers: `X-Role`, `X-User-Id`
- Body:
```typescript
interface BatchProcessRequest {
  order_ids: string[];
  action: "approve" | "return" | "sync";
  remark: string;
}
```
- Response:
```typescript
interface BatchProcessResponse {
  total: number;
  success_count: number;
  fail_count: number;
  results: BatchProcessItemResult[];
}
interface BatchProcessItemResult {
  order_id: string;
  order_no: string;
  success: boolean;
  error: string | null;
  error_code: string | null;
}
```

### 4.3 批量导入接口

#### POST /api/replacement-orders/import
批量导入备件更换单
- Headers: `X-Role`, `X-User-Id`
- Body: `multipart/form-data` 含文件
- Response:
```typescript
interface ImportResponse {
  batch_no: string;
  source: string;
  total: number;
  success_count: number;
  fail_count: number;
  conflict_count: number;
  results: ImportItemResult[];
}
interface ImportItemResult {
  row_index: number;
  order_no: string;
  success: boolean;
  conflict_type: "duplicate_backfill" | "online_offline_conflict" | "overwrite_request" | null;
  error: string | null;
  differences: string | null;
}
```

#### GET /api/import/:batchId
查询导入批次结果
- Response: `ImportResponse`

### 4.4 审计轨迹接口

#### GET /api/audit-trail
获取审计轨迹
- Query: `order_id`, `role`, `action`, `start_date`, `end_date`, `page`, `page_size`
- Response:
```typescript
interface AuditTrailResponse {
  total: number;
  items: AuditTrailItem[];
}
interface AuditTrailItem {
  id: string;
  order_id: string;
  order_no: string;
  operator: string;
  role: "inspector" | "engineer" | "manager";
  action: "create" | "submit" | "approve" | "return" | "resubmit" | "sync" | "archive" | "import";
  from_status: string;
  to_status: string;
  remark: string;
  version_from: number;
  version_to: number;
  created_at: string;
}
```

### 4.5 附件接口

#### POST /api/replacement-orders/:id/attachments
上传附件
- Body: `multipart/form-data` 含文件和 `is_evidence` 标记

#### GET /api/replacement-orders/:id/attachments
获取附件列表

## 5. 服务端架构图

```mermaid
graph LR
    subgraph Controller["控制器层"]
        C1["单据控制器"]
        C2["审核控制器"]
        C3["导入控制器"]
        C4["审计控制器"]
    end
    subgraph Service["服务层"]
        S1["单据服务"]
        S2["审核服务"]
        S3["导入服务"]
        S4["审计服务"]
        S5["校验服务"]
    end
    subgraph Repository["数据仓库层"]
        R1["单据仓库"]
        R2["附件仓库"]
        R3["审计仓库"]
        R4["导入仓库"]
    end
    C1 --> S1
    C2 --> S2
    C3 --> S3
    C4 --> S4
    S1 --> S5
    S2 --> S5
    S3 --> S5
    S1 --> R1
    S1 --> R2
    S2 --> R1
    S2 --> R3
    S3 --> R1
    S3 --> R4
    S4 --> R3
    S5 --> R1
```

## 6. 数据模型

### 6.1 数据模型定义

```mermaid
erDiagram
    ReplacementOrder ||--o{ Attachment : has
    ReplacementOrder ||--o{ ProcessRecord : has
    ReplacementOrder ||--o{ AuditNote : has
    ReplacementOrder ||--o{ ExceptionReason : has
    ReplacementOrder ||--o| ImportBatch : belongs_to

    ReplacementOrder {
        string id PK
        string order_no UK
        string station_name
        string spare_part_name
        string spare_part_code
        integer quantity
        string reason
        string related_work_order
        string status
        integer version
        string current_handler
        string current_role
        boolean is_overdue
        boolean has_exception
        string import_batch_id FK
        string created_by
        datetime created_at
        datetime updated_at
    }

    Attachment {
        string id PK
        string order_id FK
        string filename
        string file_type
        integer file_size
        string file_path
        boolean is_evidence
        string uploaded_by
        datetime uploaded_at
    }

    ProcessRecord {
        string id PK
        string order_id FK
        string role
        string handler
        string action
        string from_status
        string to_status
        integer version_from
        integer version_to
        string remark
        datetime created_at
    }

    AuditNote {
        string id PK
        string order_id FK
        string content
        string operator
        string role
        datetime created_at
    }

    ExceptionReason {
        string id PK
        string order_id FK
        string type
        string description
        string created_by
        datetime created_at
    }

    ImportBatch {
        string id PK
        string batch_no UK
        string source
        integer total
        integer success_count
        integer fail_count
        integer conflict_count
        string imported_by
        datetime imported_at
    }
```

### 6.2 数据定义语言

```sql
CREATE TABLE IF NOT EXISTS replacement_orders (
    id TEXT PRIMARY KEY,
    order_no TEXT UNIQUE NOT NULL,
    station_name TEXT NOT NULL,
    spare_part_name TEXT NOT NULL,
    spare_part_code TEXT NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 1,
    reason TEXT NOT NULL DEFAULT '',
    related_work_order TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending_review',
    version INTEGER NOT NULL DEFAULT 1,
    current_handler TEXT NOT NULL,
    current_role TEXT NOT NULL DEFAULT 'inspector',
    is_overdue INTEGER NOT NULL DEFAULT 0,
    has_exception INTEGER NOT NULL DEFAULT 0,
    import_batch_id TEXT,
    created_by TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (import_batch_id) REFERENCES import_batches(id)
);

CREATE INDEX idx_orders_status ON replacement_orders(status);
CREATE INDEX idx_orders_current_role ON replacement_orders(current_role);
CREATE INDEX idx_orders_order_no ON replacement_orders(order_no);

CREATE TABLE IF NOT EXISTS attachments (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL,
    filename TEXT NOT NULL,
    file_type TEXT NOT NULL,
    file_size INTEGER NOT NULL DEFAULT 0,
    file_path TEXT NOT NULL DEFAULT '',
    is_evidence INTEGER NOT NULL DEFAULT 0,
    uploaded_by TEXT NOT NULL,
    uploaded_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (order_id) REFERENCES replacement_orders(id) ON DELETE CASCADE
);

CREATE INDEX idx_attachments_order_id ON attachments(order_id);

CREATE TABLE IF NOT EXISTS process_records (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL,
    role TEXT NOT NULL,
    handler TEXT NOT NULL,
    action TEXT NOT NULL,
    from_status TEXT NOT NULL DEFAULT '',
    to_status TEXT NOT NULL DEFAULT '',
    version_from INTEGER NOT NULL DEFAULT 0,
    version_to INTEGER NOT NULL DEFAULT 0,
    remark TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (order_id) REFERENCES replacement_orders(id) ON DELETE CASCADE
);

CREATE INDEX idx_process_records_order_id ON process_records(order_id);

CREATE TABLE IF NOT EXISTS audit_notes (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL,
    content TEXT NOT NULL,
    operator TEXT NOT NULL,
    role TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (order_id) REFERENCES replacement_orders(id) ON DELETE CASCADE
);

CREATE INDEX idx_audit_notes_order_id ON audit_notes(order_id);

CREATE TABLE IF NOT EXISTS exception_reasons (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL,
    type TEXT NOT NULL,
    description TEXT NOT NULL,
    created_by TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (order_id) REFERENCES replacement_orders(id) ON DELETE CASCADE
);

CREATE INDEX idx_exception_reasons_order_id ON exception_reasons(order_id);

CREATE TABLE IF NOT EXISTS import_batches (
    id TEXT PRIMARY KEY,
    batch_no TEXT UNIQUE NOT NULL,
    source TEXT NOT NULL DEFAULT '',
    total INTEGER NOT NULL DEFAULT 0,
    success_count INTEGER NOT NULL DEFAULT 0,
    fail_count INTEGER NOT NULL DEFAULT 0,
    conflict_count INTEGER NOT NULL DEFAULT 0,
    imported_by TEXT NOT NULL,
    imported_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS import_results (
    id TEXT PRIMARY KEY,
    batch_id TEXT NOT NULL,
    row_index INTEGER NOT NULL,
    order_no TEXT NOT NULL DEFAULT '',
    success INTEGER NOT NULL DEFAULT 0,
    conflict_type TEXT,
    error TEXT,
    differences TEXT,
    FOREIGN KEY (batch_id) REFERENCES import_batches(id) ON DELETE CASCADE
);

CREATE INDEX idx_import_results_batch_id ON import_results(batch_id);
```
