## 1. 架构设计

```mermaid
graph TB
    subgraph "前端 - Next.js App Router :3004"
        A["页面层 (App Router)"] --> B["API Client (fetch)"]
        A --> C["状态管理 (Zustand)"]
        B --> D["HTTP 请求"]
    end
    subgraph "后端 - Rust Rocket :8004"
        E["Rocket 路由层"] --> F["权限中间件"]
        F --> G["Controller 层"]
        G --> H["Service 层"]
        H --> I["Repository 层"]
        I --> J["SQLite 数据库"]
    end
    D -->|"CORS 白名单"| E
```

## 2. 技术说明

- 前端：Next.js 14 App Router + Tailwind CSS 3 + Zustand + Lucide React
- 后端：Rust + Rocket 0.5 + rusqlite + serde
- 数据库：SQLite（本地文件 `data/complaint.db`）
- 前端端口：3004
- 后端端口：8004
- CORS 白名单：`http://localhost:3004`

## 3. 路由定义

| 路由 | 用途 |
|------|------|
| `/login` | 登录页 |
| `/complaints` | 客诉单列表页 |
| `/complaints/new` | 发起客诉单 |
| `/complaints/[id]` | 客诉单详情页 |
| `/complaints/[id]/correct` | 客诉单补正页 |
| `/import` | 批量导入页 |
| `/statistics` | 统计概览页 |

## 4. API 定义

### 4.1 认证

```
POST /api/auth/login
  Request:  { username: string, password: string }
  Response: { token: string, role: "registrar"|"reviewer"|"archiver", username: string }

GET /api/auth/me
  Headers:  Authorization: Bearer <token>
  Response: { username: string, role: string }
```

### 4.2 客诉单 CRUD

```
GET /api/complaints?page=1&per_page=20&status=&assignee=&batch_no=&date_from=&date_to=
  Headers:  Authorization: Bearer <token>
  Response: { items: Complaint[], total: number, page: number }

GET /api/complaints/:id
  Headers:  Authorization: Bearer <token>
  Response: ComplaintDetail

POST /api/complaints
  Headers:  Authorization: Bearer <token>
  Request:  CreateComplaintBody
  Response: Complaint

PUT /api/complaints/:id
  Headers:  Authorization: Bearer <token>
  Request:  UpdateComplaintBody
  Response: Complaint
```

### 4.3 状态流转

```
POST /api/complaints/:id/submit       — 登记员提交
POST /api/complaints/:id/process      — 审核主管受理/办理
POST /api/complaints/:id/approve      — 审核主管通过
POST /api/complaints/:id/reject       — 审核主管/复核负责人退回补正
POST /api/complaints/:id/review       — 复核负责人受理复核
POST /api/complaints/:id/archive      — 复核负责人归档
  Headers:  Authorization: Bearer <token>
  Request:  { opinion: string, audit_note?: string }
  Response: Complaint
```

### 4.4 三核对

```
GET /api/complaints/:id/tri_check
  Response: {
    complaint_handling: { complete: bool, fields: CheckField[] },
    compensation_registration: { complete: bool, fields: CheckField[] },
    return_visit_closure: { complete: bool, fields: CheckField[] }
  }
```

### 4.5 批量导入

```
POST /api/import/upload
  Headers:  Authorization: Bearer <token>
  Request:  FormData (file)
  Response: { batch_no: string, total: number, passed: number, failed: ImportError[] }

POST /api/import/confirm
  Headers:  Authorization: Bearer <token>
  Request:  { batch_no: string }
  Response: { imported: number }
```

### 4.6 统计

```
GET /api/statistics
  Headers:  Authorization: Bearer <token>
  Response: {
    by_status: Record<string, number>,
    overdue_count: number,
    return_count: number,
    attachment_stats: { total: number, by_type: Record<string, number> },
    failure_reasons: { reason: string, count: number }[]
  }
```

### 4.7 审计轨迹

```
GET /api/complaints/:id/audit_trail
  Headers:  Authorization: Bearer <token>
  Response: AuditTrailEntry[]
```

### 4.8 附件

```
POST /api/complaints/:id/attachments
  Headers:  Authorization: Bearer <token>
  Request:  FormData (file)
  Response: Attachment

DELETE /api/complaints/:id/attachments/:attachment_id
  Headers:  Authorization: Bearer <token>
  Response: { ok: bool }
```

## 5. 服务端架构图

```mermaid
graph LR
    A["Rocket 路由"] --> B["权限中间件"]
    B --> C["Controller"]
    C --> D["Service"]
    D --> E["Repository"]
    E --> F["SQLite"]
```

## 6. 数据模型

### 6.1 数据模型定义

```mermaid
erDiagram
    users {
        INTEGER id PK
        TEXT username UK
        TEXT password_hash
        TEXT role "registrar|reviewer|archiver"
        TEXT display_name
        TEXT created_at
    }
    complaints {
        INTEGER id PK
        TEXT complaint_no UK
        TEXT title
        TEXT status "draft|submitted|under_review|reviewed|under_archive|archived|returned"
        INTEGER assignee_id FK
        INTEGER creator_id FK
        TEXT deadline
        TEXT batch_no
        TEXT source
        TEXT created_at
        TEXT updated_at
    }
    complaint_handling {
        INTEGER id PK
        INTEGER complaint_id FK
        TEXT complaint_type
        TEXT complaint_content
        TEXT occurrence_date
        TEXT store_name
        TEXT product_name
        TEXT customer_name
        TEXT customer_contact
        TEXT handling_opinion
        TEXT created_at
        TEXT updated_at
    }
    compensation_registration {
        INTEGER id PK
        INTEGER complaint_id FK
        TEXT compensation_type
        REAL compensation_amount
        TEXT compensation_reason
        TEXT approval_status
        TEXT verifier
        TEXT verified_at
        TEXT created_at
        TEXT updated_at
    }
    return_visit_closure {
        INTEGER id PK
        INTEGER complaint_id FK
        TEXT visit_method
        TEXT visit_result
        TEXT customer_satisfaction
        TEXT closure_evidence
        TEXT visited_by
        TEXT visited_at
        TEXT created_at
        TEXT updated_at
    }
    audit_trail {
        INTEGER id PK
        INTEGER complaint_id FK
        INTEGER operator_id FK
        TEXT action
        TEXT from_status
        TEXT to_status
        TEXT opinion
        TEXT audit_note
        TEXT created_at
    }
    attachments {
        INTEGER id PK
        INTEGER complaint_id FK
        INTEGER uploader_id FK
        TEXT file_name
        TEXT file_path
        TEXT file_type
        INTEGER file_size
        TEXT category "handling|compensation|visit"
        TEXT created_at
    }
    import_batches {
        INTEGER id PK
        TEXT batch_no UK
        INTEGER operator_id FK
        INTEGER total_count
        INTEGER passed_count
        INTEGER failed_count
        TEXT source_file
        TEXT status "pending|confirmed|cancelled"
        TEXT created_at
    }
    import_errors {
        INTEGER id PK
        INTEGER batch_id FK
        INTEGER row_number
        TEXT field_name
        TEXT error_type "duplicate|missing|mismatch|conflict"
        TEXT error_detail
        TEXT original_value
    }
    complaints ||--o{ complaint_handling : "has"
    complaints ||--o{ compensation_registration : "has"
    complaints ||--o{ return_visit_closure : "has"
    complaints ||--o{ audit_trail : "has"
    complaints ||--o{ attachments : "has"
    users ||--o{ complaints : "creates"
    users ||--o{ audit_trail : "operates"
    import_batches ||--o{ import_errors : "contains"
```

### 6.2 数据定义语言

```sql
CREATE TABLE users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('registrar', 'reviewer', 'archiver')),
    display_name TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE complaints (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    complaint_no TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','submitted','under_review','reviewed','under_archive','archived','returned')),
    assignee_id INTEGER REFERENCES users(id),
    creator_id INTEGER NOT NULL REFERENCES users(id),
    deadline TEXT,
    batch_no TEXT,
    source TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE complaint_handling (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    complaint_id INTEGER NOT NULL UNIQUE REFERENCES complaints(id),
    complaint_type TEXT,
    complaint_content TEXT,
    occurrence_date TEXT,
    store_name TEXT,
    product_name TEXT,
    customer_name TEXT,
    customer_contact TEXT,
    handling_opinion TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE compensation_registration (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    complaint_id INTEGER NOT NULL UNIQUE REFERENCES complaints(id),
    compensation_type TEXT,
    compensation_amount REAL,
    compensation_reason TEXT,
    approval_status TEXT,
    verifier TEXT,
    verified_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE return_visit_closure (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    complaint_id INTEGER NOT NULL UNIQUE REFERENCES complaints(id),
    visit_method TEXT,
    visit_result TEXT,
    customer_satisfaction TEXT,
    closure_evidence TEXT,
    visited_by TEXT,
    visited_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE audit_trail (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    complaint_id INTEGER NOT NULL REFERENCES complaints(id),
    operator_id INTEGER NOT NULL REFERENCES users(id),
    action TEXT NOT NULL,
    from_status TEXT,
    to_status TEXT,
    opinion TEXT,
    audit_note TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE attachments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    complaint_id INTEGER NOT NULL REFERENCES complaints(id),
    uploader_id INTEGER NOT NULL REFERENCES users(id),
    file_name TEXT NOT NULL,
    file_path TEXT NOT NULL,
    file_type TEXT,
    file_size INTEGER,
    category TEXT CHECK(category IN ('handling','compensation','visit')),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE import_batches (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    batch_no TEXT NOT NULL UNIQUE,
    operator_id INTEGER NOT NULL REFERENCES users(id),
    total_count INTEGER NOT NULL DEFAULT 0,
    passed_count INTEGER NOT NULL DEFAULT 0,
    failed_count INTEGER NOT NULL DEFAULT 0,
    source_file TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','confirmed','cancelled')),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE import_errors (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    batch_id INTEGER NOT NULL REFERENCES import_batches(id),
    row_number INTEGER,
    field_name TEXT,
    error_type TEXT NOT NULL CHECK(error_type IN ('duplicate','missing','mismatch','conflict')),
    error_detail TEXT,
    original_value TEXT
);

-- 索引
CREATE INDEX idx_complaints_status ON complaints(status);
CREATE INDEX idx_complaints_assignee ON complaints(assignee_id);
CREATE INDEX idx_complaints_creator ON complaints(creator_id);
CREATE INDEX idx_complaints_batch_no ON complaints(batch_no);
CREATE INDEX idx_audit_trail_complaint ON audit_trail(complaint_id);
CREATE INDEX idx_attachments_complaint ON attachments(complaint_id);
CREATE INDEX idx_import_batches_batch_no ON import_batches(batch_no);
```

### 6.3 Seed 数据

**演示账号：**
- registrar01 / pass123 → 餐饮客诉登记员
- reviewer01 / pass123 → 餐饮客诉审核主管
- archiver01 / pass123 → 餐饮连锁总部复核负责人

**四类演示数据：**
1. 顺利场景：CP-2024-001，三核对完整，已归档
2. 缺料场景：CP-2024-002，补偿登记缺少附件，审核中
3. 超时场景：CP-2024-003，截止时间已过，未办理
4. 退回补正场景：CP-2024-004，已退回，等待补正

## 7. 前后端校验规则一致

| 校验项 | 前端 | 后端 |
|--------|------|------|
| 提交时客诉处理必填项 | client validate | server validate → 400 |
| 审核通过时补偿登记完整性 | client check | server tri_check → 422 |
| 归档时回访关闭完整性 | client check | server tri_check → 422 |
| 退回时退回意见必填 | client validate | server validate → 400 |
| 截止时间不可早于当前 | client validate | server validate → 400 |
| 责任人不可越权操作 | 隐藏无权限按钮 | server role check → 403 |
| 并发状态冲突 | 乐观提示 | server status check → 409 |
| 批量导入重复拦截 | 前端展示重复行 | server dedup → 409 |
