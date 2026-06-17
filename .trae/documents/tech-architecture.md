## 1. 架构设计

```mermaid
graph TB
    subgraph "前端 Astro + React Islands"
        A[Astro 静态框架] --> B[React Island: 投诉单列表]
        A --> C[React Island: 投诉单详情]
        A --> D[React Island: 批量导入]
        A --> E[React Island: 台账管理]
    end
    subgraph "后端 Node + Hono"
        F[Hono Router] --> G[Auth Middleware]
        G --> H[ComplaintController]
        G --> I[ImportController]
        G --> J[LedgerController]
        H --> K[ComplaintService]
        I --> L[ImportService]
        J --> M[LedgerService]
        K --> N[SQLite via better-sqlite3]
        L --> N
        M --> N
    end
    B -->|"fetch /api/complaints"| F
    C -->|"fetch /api/complaints/:id"| F
    D -->|"fetch /api/import"| F
    E -->|"fetch /api/ledger"| F
```

## 2. 技术说明

- 前端：Astro@5 + React@18 + TailwindCSS@3，React Islands 交互组件
- 初始化工具：Astro CLI
- 后端：Node.js + Hono@4 + better-sqlite3
- 数据库：SQLite（文件型，随项目存储）
- 状态管理：Zustand（React Island 内部）
- 端口配置：前端 3007 / 后端 8007

## 3. 路由定义

| 路由 | 用途 |
|------|------|
| `/` | 投诉单列表页 |
| `/complaint/:id` | 投诉单详情页 |
| `/import` | 批量导入页 |
| `/ledger` | 台账管理页 |

## 4. API 定义

### 4.1 认证

```
POST /api/auth/login    → { token, user }
POST /api/auth/logout   → { ok }
GET  /api/auth/me       → { user }
```

### 4.2 投诉单

```
GET    /api/complaints              → Complaint[]
GET    /api/complaints/:id          → ComplaintDetail
POST   /api/complaints              → Complaint
PATCH  /api/complaints/:id/status   → Complaint
POST   /api/complaints/:id/correct  → Complaint
POST   /api/complaints/:id/return   → Complaint
POST   /api/complaints/batch        → { success, failed }
```

### 4.3 批量导入

```
POST   /api/import/upload           → ImportResult
GET    /api/import/:batchId/preview → ImportPreview
POST   /api/import/:batchId/confirm → { imported, duplicates, errors }
```

### 4.4 台账

```
GET    /api/ledger/batches          → Batch[]
GET    /api/ledger/batches/:id      → BatchDetail
GET    /api/ledger/batches/:id/diff → DiffResult[]
GET    /api/ledger/duplicates       → Duplicate[]
```

### 4.5 附件

```
POST   /api/complaints/:id/attachments  → Attachment
DELETE /api/attachments/:id             → { ok }
GET    /api/attachments/:id/download    → File
```

### 4.6 TypeScript 类型定义

```typescript
interface Complaint {
  id: string
  complaintNo: string
  customerName: string
  customerPhone: string
  complaintContent: string
  stage: "complaint_acceptance" | "liability_determination" | "return_visit_closure"
  status: "pending_submit" | "submitted" | "returned" | "resubmitted" | "completed"
  currentHandler: string
  currentHandlerRole: "customer_manager" | "operations_supervisor" | "branch_manager"
  overdue: boolean
  version: number
  createdAt: string
  updatedAt: string
}

interface ComplaintDetail extends Complaint {
  attachments: Attachment[]
  processRecords: ProcessRecord[]
  auditNotes: AuditNote[]
  exceptionReason?: string
}

interface Attachment {
  id: string
  complaintId: string
  fileName: string
  fileSize: number
  fileType: string
  uploadedBy: string
  uploadedAt: string
}

interface ProcessRecord {
  id: string
  complaintId: string
  operator: string
  operatorRole: string
  action: string
  fromStage: string
  toStage: string
  fromStatus: string
  toStatus: string
  comment: string
  createdAt: string
}

interface AuditNote {
  id: string
  complaintId: string
  author: string
  authorRole: string
  content: string
  createdAt: string
}

interface Batch {
  id: string
  batchNo: string
  source: string
  totalRows: number
  successCount: number
  failCount: number
  duplicateCount: number
  diffCount: number
  importedAt: string
}

interface User {
  id: string
  username: string
  name: string
  role: "customer_manager" | "operations_supervisor" | "branch_manager"
  branch: string
}
```

## 5. 服务架构图

```mermaid
graph LR
    A[AuthMiddleware] --> B[ComplaintController]
    A --> C[ImportController]
    A --> D[LedgerController]
    B --> E[ComplaintService]
    C --> F[ImportService]
    D --> G[LedgerService]
    E --> H[ComplaintRepo]
    F --> I[BatchRepo]
    G --> I
    H --> J[(SQLite)]
    I --> J
```

## 6. 数据模型

### 6.1 数据模型定义

```mermaid
erDiagram
    users {
        TEXT id PK
        TEXT username
        TEXT password_hash
        TEXT name
        TEXT role
        TEXT branch
    }
    complaints {
        TEXT id PK
        TEXT complaint_no
        TEXT customer_name
        TEXT customer_phone
        TEXT complaint_content
        TEXT stage
        TEXT status
        TEXT current_handler_id FK
        INTEGER overdue
        INTEGER version
        TEXT exception_reason
        TEXT created_at
        TEXT updated_at
    }
    attachments {
        TEXT id PK
        TEXT complaint_id FK
        TEXT file_name
        INTEGER file_size
        TEXT file_type
        TEXT file_path
        TEXT uploaded_by FK
        TEXT uploaded_at
    }
    process_records {
        TEXT id PK
        TEXT complaint_id FK
        TEXT operator_id FK
        TEXT action
        TEXT from_stage
        TEXT to_stage
        TEXT from_status
        TEXT to_status
        TEXT comment
        TEXT created_at
    }
    audit_notes {
        TEXT id PK
        TEXT complaint_id FK
        TEXT author_id FK
        TEXT content
        TEXT created_at
    }
    import_batches {
        TEXT id PK
        TEXT batch_no
        TEXT source
        INTEGER total_rows
        INTEGER success_count
        INTEGER fail_count
        INTEGER duplicate_count
        INTEGER diff_count
        TEXT imported_at
    }
    import_rows {
        TEXT id PK
        TEXT batch_id FK
        TEXT complaint_no
        TEXT raw_data
        TEXT status
        TEXT error_message
        TEXT diff_detail
        TEXT is_duplicate
    }
    complaints ||--o{ attachments : has
    complaints ||--o{ process_records : has
    complaints ||--o{ audit_notes : has
    users ||--o{ complaints : handles
    import_batches ||--o{ import_rows : contains
```

### 6.2 数据定义语言

```sql
CREATE TABLE users (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    name TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('customer_manager', 'operations_supervisor', 'branch_manager')),
    branch TEXT NOT NULL
);

CREATE TABLE complaints (
    id TEXT PRIMARY KEY,
    complaint_no TEXT NOT NULL UNIQUE,
    customer_name TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    complaint_content TEXT NOT NULL,
    stage TEXT NOT NULL CHECK(stage IN ('complaint_acceptance', 'liability_determination', 'return_visit_closure')),
    status TEXT NOT NULL CHECK(status IN ('pending_submit', 'submitted', 'returned', 'resubmitted', 'completed')),
    current_handler_id TEXT NOT NULL REFERENCES users(id),
    overdue INTEGER NOT NULL DEFAULT 0,
    version INTEGER NOT NULL DEFAULT 1,
    exception_reason TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE attachments (
    id TEXT PRIMARY KEY,
    complaint_id TEXT NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
    file_name TEXT NOT NULL,
    file_size INTEGER NOT NULL,
    file_type TEXT NOT NULL,
    file_path TEXT NOT NULL,
    uploaded_by TEXT NOT NULL REFERENCES users(id),
    uploaded_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE process_records (
    id TEXT PRIMARY KEY,
    complaint_id TEXT NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
    operator_id TEXT NOT NULL REFERENCES users(id),
    action TEXT NOT NULL,
    from_stage TEXT,
    to_stage TEXT,
    from_status TEXT,
    to_status TEXT,
    comment TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE audit_notes (
    id TEXT PRIMARY KEY,
    complaint_id TEXT NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
    author_id TEXT NOT NULL REFERENCES users(id),
    content TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE import_batches (
    id TEXT PRIMARY KEY,
    batch_no TEXT NOT NULL UNIQUE,
    source TEXT NOT NULL,
    total_rows INTEGER NOT NULL DEFAULT 0,
    success_count INTEGER NOT NULL DEFAULT 0,
    fail_count INTEGER NOT NULL DEFAULT 0,
    duplicate_count INTEGER NOT NULL DEFAULT 0,
    diff_count INTEGER NOT NULL DEFAULT 0,
    imported_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE import_rows (
    id TEXT PRIMARY KEY,
    batch_id TEXT NOT NULL REFERENCES import_batches(id) ON DELETE CASCADE,
    complaint_no TEXT NOT NULL,
    raw_data TEXT NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('success', 'failed', 'duplicate', 'diff')),
    error_message TEXT,
    diff_detail TEXT,
    is_duplicate INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX idx_complaints_status ON complaints(status);
CREATE INDEX idx_complaints_stage ON complaints(stage);
CREATE INDEX idx_complaints_handler ON complaints(current_handler_id);
CREATE INDEX idx_complaints_overdue ON complaints(overdue);
CREATE INDEX idx_attachments_complaint ON attachments(complaint_id);
CREATE INDEX idx_process_records_complaint ON process_records(complaint_id);
CREATE INDEX idx_audit_notes_complaint ON audit_notes(complaint_id);
CREATE INDEX idx_import_rows_batch ON import_rows(batch_id);
CREATE INDEX idx_import_rows_status ON import_rows(status);
```
