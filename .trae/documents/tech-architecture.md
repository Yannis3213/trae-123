## 1. 架构设计

```mermaid
graph TB
    "前端 Astro+React Islands" --> "后端 Go+Echo API"
    "后端 Go+Echo API" --> "SQLite 数据库"
    "后端 Go+Echo API" --> "附件存储(本地文件)"
```

- 前端：Astro 静态骨架 + React Island 交互组件，运行在 3009 端口
- 后端：Go + Echo 框架，运行在 8009 端口，CORS 开放 3009
- 数据库：项目内 SQLite 文件，含 seed 数据，重启后数据持久化

## 2. 技术说明

- 前端：Astro 5.x + React 18 + TailwindCSS 3，使用 React Island 做交互组件
- 后端：Go 1.22+ + Echo v4 + mattn/go-sqlite3
- 数据库：SQLite 3，项目内文件 `data/pest_control.db`
- 附件存储：本地 `data/uploads/` 目录

## 3. 路由定义

| 路由 | 用途 |
|------|------|
| `/` | 登录页 |
| `/list` | 病虫害处理单列表 |
| `/detail/:id` | 病虫害处理单详情 |
| `/batch` | 批量处理页 |

## 4. API 定义

### 4.1 认证

```
POST /api/login
Request:  { username: string, password: string }
Response: { token: string, role: "registrar"|"reviewer"|"approver", name: string }
```

### 4.2 病虫害处理单

```
GET    /api/forms              按角色查询处理单列表
  Query: status?, page?, size?
  Response: { items: Form[], total: number }

GET    /api/forms/:id          获取处理单详情
  Response: Form (含上报段、处置建议段、复查登记段、时间线、补正记录、异常说明)

POST   /api/forms              登记员发起处理单
  Request: { title, location, pest_type, description, severity, attachments? }

PUT    /api/forms/:id/advance  推进状态
  Request: { action: "approve"|"reject"|"return", section: "report"|"treatment"|"recheck", comment?, treatment_advice?, recheck_result?, attachments? }

POST   /api/forms/:id/supplement  登记员补正
  Request: { section, content, attachments?, reason? }

PUT    /api/forms/:id/exception   标记异常（逾期/并发冲突）
  Request: { exception_type: "overdue"|"conflict", reason }

POST   /api/forms/batch            批量推进
  Request: { ids: string[], action: "approve"|"reject" }
  Response: { success: string[], failed: { id: string, reason: string }[] }

GET    /api/forms/:id/timeline     获取状态流转时间线
  Response: TimelineEvent[]

GET    /api/forms/:id/audit        获取审计备注
  Response: AuditNote[]

POST   /api/forms/:id/audit        添加审计备注
  Request: { content: string }
```

### 4.3 TypeScript 类型定义

```typescript
type Role = "registrar" | "reviewer" | "approver"
type FormStatus = "pending_verify" | "verify_failed" | "verify_complete" | "archived"
type Section = "report" | "treatment" | "recheck"

interface PestForm {
  id: string
  title: string
  location: string
  pest_type: string
  description: string
  severity: "low" | "medium" | "high"
  status: FormStatus
  current_section: Section
  is_overdue: boolean
  overdue_days: number
  has_exception: boolean
  exception_type?: "overdue" | "conflict" | "missing_material"
  created_by: string
  created_at: string
  updated_at: string
  report: ReportSection
  treatment?: TreatmentSection
  recheck?: RecheckSection
}

interface ReportSection {
  reporter_name: string
  report_time: string
  field_notes: string
  attachments: Attachment[]
}

interface TreatmentSection {
  advisor_name: string
  advice_time: string
  treatment_advice: string
  attachments: Attachment[]
}

interface RecheckSection {
  rechecker_name: string
  recheck_time: string
  recheck_result: string
  is_passed: boolean
  attachments: Attachment[]
}

interface Attachment {
  id: string
  filename: string
  url: string
  uploaded_at: string
}

interface TimelineEvent {
  id: string
  form_id: string
  action: string
  from_status: string
  to_status: string
  operator: string
  operator_role: Role
  comment: string
  created_at: string
}

interface AuditNote {
  id: string
  form_id: string
  content: string
  author: string
  author_role: Role
  created_at: string
}

interface SupplementRecord {
  id: string
  form_id: string
  section: Section
  content: string
  reason: string
  operator: string
  attachments: Attachment[]
  created_at: string
}
```

## 5. 服务端架构图

```mermaid
graph LR
    "Controller" --> "Service"
    "Service" --> "Repository"
    "Repository" --> "SQLite"
```

- Controller：Echo Handler，参数校验、角色鉴权、响应格式化
- Service：业务逻辑，状态机流转、逾期判断、批量处理规则
- Repository：SQL 操作，CRUD、事务

## 6. 数据模型

### 6.1 数据模型定义

```mermaid
erDiagram
    "pest_forms" {
        string id PK
        string title
        string location
        string pest_type
        string description
        string severity
        string status
        string current_section
        bool is_overdue
        int overdue_days
        bool has_exception
        string exception_type
        string created_by
        datetime created_at
        datetime updated_at
        datetime deadline
    }
    "report_sections" {
        string id PK
        string form_id FK
        string reporter_name
        datetime report_time
        string field_notes
    }
    "treatment_sections" {
        string id PK
        string form_id FK
        string advisor_name
        datetime advice_time
        string treatment_advice
    }
    "recheck_sections" {
        string id PK
        string form_id FK
        string rechecker_name
        datetime recheck_time
        string recheck_result
        bool is_passed
    }
    "attachments" {
        string id PK
        string form_id FK
        string section
        string filename
        string filepath
        datetime uploaded_at
    }
    "timeline_events" {
        string id PK
        string form_id FK
        string action
        string from_status
        string to_status
        string operator
        string operator_role
        string comment
        datetime created_at
    }
    "audit_notes" {
        string id PK
        string form_id FK
        string content
        string author
        string author_role
        datetime created_at
    }
    "supplement_records" {
        string id PK
        string form_id FK
        string section
        string content
        string reason
        string operator
        datetime created_at
    }
    "exception_records" {
        string id PK
        string form_id FK
        string exception_type
        string reason
        string operator
        datetime created_at
    }
    "users" {
        string id PK
        string username
        string password_hash
        string role
        string name
    }
    "pest_forms" ||--o{ "report_sections" : has
    "pest_forms" ||--o| "treatment_sections" : has
    "pest_forms" ||--o| "recheck_sections" : has
    "pest_forms" ||--o{ "attachments" : has
    "pest_forms" ||--o{ "timeline_events" : has
    "pest_forms" ||--o{ "audit_notes" : has
    "pest_forms" ||--o{ "supplement_records" : has
    "pest_forms" ||--o{ "exception_records" : has
```

### 6.2 数据定义语言

```sql
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('registrar', 'reviewer', 'approver')),
    name TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS pest_forms (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    location TEXT NOT NULL,
    pest_type TEXT NOT NULL,
    description TEXT NOT NULL,
    severity TEXT NOT NULL CHECK(severity IN ('low', 'medium', 'high')),
    status TEXT NOT NULL CHECK(status IN ('pending_verify', 'verify_failed', 'verify_complete', 'archived')),
    current_section TEXT NOT NULL CHECK(current_section IN ('report', 'treatment', 'recheck')),
    is_overdue INTEGER NOT NULL DEFAULT 0,
    overdue_days INTEGER NOT NULL DEFAULT 0,
    has_exception INTEGER NOT NULL DEFAULT 0,
    exception_type TEXT,
    created_by TEXT NOT NULL,
    created_at DATETIME NOT NULL,
    updated_at DATETIME NOT NULL,
    deadline DATETIME NOT NULL,
    FOREIGN KEY (created_by) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS report_sections (
    id TEXT PRIMARY KEY,
    form_id TEXT NOT NULL,
    reporter_name TEXT NOT NULL,
    report_time DATETIME NOT NULL,
    field_notes TEXT NOT NULL DEFAULT '',
    FOREIGN KEY (form_id) REFERENCES pest_forms(id)
);

CREATE TABLE IF NOT EXISTS treatment_sections (
    id TEXT PRIMARY KEY,
    form_id TEXT NOT NULL,
    advisor_name TEXT NOT NULL,
    advice_time DATETIME NOT NULL,
    treatment_advice TEXT NOT NULL DEFAULT '',
    FOREIGN KEY (form_id) REFERENCES pest_forms(id)
);

CREATE TABLE IF NOT EXISTS recheck_sections (
    id TEXT PRIMARY KEY,
    form_id TEXT NOT NULL,
    rechecker_name TEXT NOT NULL,
    recheck_time DATETIME NOT NULL,
    recheck_result TEXT NOT NULL DEFAULT '',
    is_passed INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (form_id) REFERENCES pest_forms(id)
);

CREATE TABLE IF NOT EXISTS attachments (
    id TEXT PRIMARY KEY,
    form_id TEXT NOT NULL,
    section TEXT NOT NULL,
    filename TEXT NOT NULL,
    filepath TEXT NOT NULL,
    uploaded_at DATETIME NOT NULL,
    FOREIGN KEY (form_id) REFERENCES pest_forms(id)
);

CREATE TABLE IF NOT EXISTS timeline_events (
    id TEXT PRIMARY KEY,
    form_id TEXT NOT NULL,
    action TEXT NOT NULL,
    from_status TEXT NOT NULL,
    to_status TEXT NOT NULL,
    operator TEXT NOT NULL,
    operator_role TEXT NOT NULL,
    comment TEXT NOT NULL DEFAULT '',
    created_at DATETIME NOT NULL,
    FOREIGN KEY (form_id) REFERENCES pest_forms(id)
);

CREATE TABLE IF NOT EXISTS audit_notes (
    id TEXT PRIMARY KEY,
    form_id TEXT NOT NULL,
    content TEXT NOT NULL,
    author TEXT NOT NULL,
    author_role TEXT NOT NULL,
    created_at DATETIME NOT NULL,
    FOREIGN KEY (form_id) REFERENCES pest_forms(id)
);

CREATE TABLE IF NOT EXISTS supplement_records (
    id TEXT PRIMARY KEY,
    form_id TEXT NOT NULL,
    section TEXT NOT NULL,
    content TEXT NOT NULL,
    reason TEXT NOT NULL DEFAULT '',
    operator TEXT NOT NULL,
    created_at DATETIME NOT NULL,
    FOREIGN KEY (form_id) REFERENCES pest_forms(id)
);

CREATE TABLE IF NOT EXISTS exception_records (
    id TEXT PRIMARY KEY,
    form_id TEXT NOT NULL,
    exception_type TEXT NOT NULL CHECK(exception_type IN ('overdue', 'conflict', 'missing_material')),
    reason TEXT NOT NULL,
    operator TEXT NOT NULL,
    created_at DATETIME NOT NULL,
    FOREIGN KEY (form_id) REFERENCES pest_forms(id)
);
```
