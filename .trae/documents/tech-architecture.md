## 1. 架构设计

```mermaid
graph TB
    subgraph "前端 Preact + Vite :3009"
        A[校准单列表页] --> B[Vite Dev Proxy]
        C[校准单详情页] --> B
        D[月底队列页] --> B
        E[统计导出页] --> B
    end
    subgraph "后端 Hono + Node :8009"
        B --> F[CORS中间件]
        F --> G[路由层]
        G --> H[校准单控制器]
        G --> I[队列控制器]
        G --> J[统计控制器]
        G --> K[认证控制器]
        H --> L[服务层]
        I --> L
        J --> L
        K --> L
        L --> M[数据访问层]
    end
    subgraph "数据层 SQLite"
        M --> N[(calibration_forms)]
        M --> O[(attachments)]
        M --> P[(process_records)]
        M --> Q[(audit_notes)]
        M --> R[(exception_reasons)]
        M --> S[(users)]
    end
```

## 2. 技术说明

- 前端：Preact + Vite + TypeScript + Tailwind CSS
- 初始化工具：Vite CLI (preact-ts template)
- 后端：Hono + Node.js + TypeScript
- 数据库：SQLite (better-sqlite3)
- 状态管理：Preact Signals
- 前端端口：3009，后端端口：8009
- 开发时 Vite proxy 转发 /api 至后端 8009

## 3. 路由定义

| 路由 | 用途 |
|------|------|
| / | 校准单列表页，默认首页 |
| /calibration/:id | 校准单详情页 |
| /queue | 月底队列页 |
| /stats | 统计导出页 |
| /login | 登录页 |

## 4. API 定义

### 4.1 认证接口

```
POST /api/auth/login
  Request:  { username: string, password: string }
  Response: { token: string, role: "collector" | "engineer" | "director", name: string }

GET /api/auth/me
  Headers:  Authorization: Bearer <token>
  Response: { id: number, username: string, role: string, name: string }
```

### 4.2 校准单接口

```
GET /api/calibrations
  Query:   { status?: string, role?: string, alertLevel?: string, page?: number, pageSize?: number }
  Response: { list: CalibrationForm[], total: number }

GET /api/calibrations/:id
  Response: CalibrationFormDetail

POST /api/calibrations
  Body:    { equipmentName: string, calibrationDate: string, result: string, ... }
  Response: { id: number }

PUT /api/calibrations/:id
  Body:    { ...partial fields }
  Response: { success: boolean }

PUT /api/calibrations/:id/status
  Body:    { status: "待确认" | "异常" | "已复查", reason?: string }
  Response: { success: boolean }

PUT /api/calibrations/:id/return
  Body:    { returnTo: "collector" | "engineer", reason: string }
  Response: { success: boolean }

POST /api/calibrations/batch-exception
  Body:    { ids: number[], reason: string }
  Response: { results: Array<{ id: number, success: boolean, reason: string }> }
```

### 4.3 附件接口

```
POST /api/calibrations/:id/attachments
  Body:    FormData { file: File, type: string }
  Response: { id: number, filename: string }

GET /api/calibrations/:id/attachments
  Response: Attachment[]
```

### 4.4 处理记录接口

```
POST /api/calibrations/:id/process-records
  Body:    { action: string, content: string, status: string }
  Response: { id: number }

GET /api/calibrations/:id/process-records
  Response: ProcessRecord[]
```

### 4.5 审计备注接口

```
POST /api/calibrations/:id/audit-notes
  Body:    { note: string, status: "待确认" | "异常" | "已复查" }
  Response: { id: number }

GET /api/calibrations/:id/audit-notes
  Response: AuditNote[]
```

### 4.6 异常原因接口

```
POST /api/calibrations/:id/exceptions
  Body:    { reason: string, category: string }
  Response: { id: number }

GET /api/calibrations/:id/exceptions
  Response: ExceptionRecord[]
```

### 4.7 月底队列接口

```
GET /api/queue
  Query:   { month?: string, responsiblePerson?: number, alertLevel?: string }
  Response: { items: QueueItem[], summary: { pending: number, exception: number, reviewed: number } }
```

### 4.8 统计接口

```
GET /api/stats/summary
  Query:   { startDate?: string, endDate?: string }
  Response: { byStatus: Record<string, number>, byResponsible: Array<{name: string, count: number}>, overdue: number }

GET /api/stats/export
  Query:   { startDate?: string, endDate?: string, status?: string }
  Response: CSV file download
```

### 4.9 TypeScript 类型定义

```typescript
type CalibrationStatus = "待确认" | "异常" | "已复查"
type AlertLevel = "正常" | "缺材料" | "逾期" | "退回补正" | "状态冲突"
type UserRole = "collector" | "engineer" | "director"

interface CalibrationForm {
  id: number
  formNo: string
  equipmentName: string
  equipmentModel: string
  calibrationDate: string
  calibrationResult: string
  status: CalibrationStatus
  alertLevel: AlertLevel
  responsiblePersonId: number
  responsiblePersonName: string
  deadline: string
  createdAt: string
  updatedAt: string
}

interface CalibrationFormDetail extends CalibrationForm {
  attachments: Attachment[]
  processRecords: ProcessRecord[]
  auditNotes: AuditNote[]
  exceptionReasons: ExceptionRecord[]
  usageRecords: UsageRecord[]
}

interface Attachment {
  id: number
  formId: number
  filename: string
  fileType: string
  filePath: string
  uploadedBy: string
  uploadedAt: string
}

interface ProcessRecord {
  id: number
  formId: number
  action: string
  content: string
  operatorId: number
  operatorName: string
  operatorRole: UserRole
  status: CalibrationStatus
  createdAt: string
}

interface AuditNote {
  id: number
  formId: number
  note: string
  status: CalibrationStatus
  createdBy: string
  createdAt: string
}

interface ExceptionRecord {
  id: number
  formId: number
  reason: string
  category: string
  createdBy: string
  createdAt: string
}

interface UsageRecord {
  id: number
  formId: number
  usageDate: string
  usagePerson: string
  usageDescription: string
  createdAt: string
}

interface QueueItem {
  formId: number
  formNo: string
  equipmentName: string
  responsiblePersonName: string
  deadline: string
  alertLevel: AlertLevel
  status: CalibrationStatus
  daysOverdue: number
}
```

## 5. 服务端架构图

```mermaid
graph LR
    A[路由层 Hono Router] --> B[中间件层]
    B --> C[认证中间件]
    B --> D[CORS中间件]
    B --> E[错误处理中间件]
    A --> F[控制器层]
    F --> G[CalibrationController]
    F --> H[QueueController]
    F --> I[StatsController]
    F --> J[AuthController]
    G --> K[服务层]
    H --> K
    I --> K
    J --> K
    K --> L[数据访问层 Repository]
    L --> M[(SQLite better-sqlite3)]
```

## 6. 数据模型

### 6.1 数据模型定义

```mermaid
erDiagram
    "users" {
        int id PK
        string username
        string password_hash
        string name
        string role
        string created_at
    }
    "calibration_forms" {
        int id PK
        string form_no
        string equipment_name
        string equipment_model
        string calibration_date
        string calibration_result
        string status
        string alert_level
        int responsible_person_id FK
        string deadline
        string created_at
        string updated_at
    }
    "attachments" {
        int id PK
        int form_id FK
        string filename
        string file_type
        string file_path
        string uploaded_by
        string uploaded_at
    }
    "usage_records" {
        int id PK
        int form_id FK
        string usage_date
        string usage_person
        string usage_description
        string created_at
    }
    "process_records" {
        int id PK
        int form_id FK
        string action
        string content
        int operator_id FK
        string operator_name
        string operator_role
        string status
        string created_at
    }
    "audit_notes" {
        int id PK
        int form_id FK
        string note
        string status
        string created_by
        string created_at
    }
    "exception_reasons" {
        int id PK
        int form_id FK
        string reason
        string category
        string created_by
        string created_at
    }
    "users" ||--o{ "calibration_forms" : "responsible_person_id"
    "calibration_forms" ||--o{ "attachments" : "form_id"
    "calibration_forms" ||--o{ "usage_records" : "form_id"
    "calibration_forms" ||--o{ "process_records" : "form_id"
    "calibration_forms" ||--o{ "audit_notes" : "form_id"
    "calibration_forms" ||--o{ "exception_reasons" : "form_id"
    "users" ||--o{ "process_records" : "operator_id"
```

### 6.2 数据定义语言

```sql
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    name TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('collector', 'engineer', 'director')),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS calibration_forms (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    form_no TEXT NOT NULL UNIQUE,
    equipment_name TEXT NOT NULL,
    equipment_model TEXT NOT NULL,
    calibration_date TEXT NOT NULL,
    calibration_result TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT '待确认' CHECK(status IN ('待确认', '异常', '已复查')),
    alert_level TEXT NOT NULL DEFAULT '正常' CHECK(alert_level IN ('正常', '缺材料', '逾期', '退回补正', '状态冲突')),
    responsible_person_id INTEGER NOT NULL,
    deadline TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (responsible_person_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS attachments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    form_id INTEGER NOT NULL,
    filename TEXT NOT NULL,
    file_type TEXT NOT NULL,
    file_path TEXT NOT NULL,
    uploaded_by TEXT NOT NULL,
    uploaded_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (form_id) REFERENCES calibration_forms(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS usage_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    form_id INTEGER NOT NULL,
    usage_date TEXT NOT NULL,
    usage_person TEXT NOT NULL,
    usage_description TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (form_id) REFERENCES calibration_forms(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS process_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    form_id INTEGER NOT NULL,
    action TEXT NOT NULL,
    content TEXT NOT NULL,
    operator_id INTEGER NOT NULL,
    operator_name TEXT NOT NULL,
    operator_role TEXT NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('待确认', '异常', '已复查')),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (form_id) REFERENCES calibration_forms(id) ON DELETE CASCADE,
    FOREIGN KEY (operator_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS audit_notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    form_id INTEGER NOT NULL,
    note TEXT NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('待确认', '异常', '已复查')),
    created_by TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (form_id) REFERENCES calibration_forms(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS exception_reasons (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    form_id INTEGER NOT NULL,
    reason TEXT NOT NULL,
    category TEXT NOT NULL,
    created_by TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (form_id) REFERENCES calibration_forms(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_forms_status ON calibration_forms(status);
CREATE INDEX IF NOT EXISTS idx_forms_responsible ON calibration_forms(responsible_person_id);
CREATE INDEX IF NOT EXISTS idx_forms_deadline ON calibration_forms(deadline);
CREATE INDEX IF NOT EXISTS idx_forms_alert ON calibration_forms(alert_level);
CREATE INDEX IF NOT EXISTS idx_attachments_form ON attachments(form_id);
CREATE INDEX IF NOT EXISTS idx_usage_form ON usage_records(form_id);
CREATE INDEX IF NOT EXISTS idx_process_form ON process_records(form_id);
CREATE INDEX IF NOT EXISTS idx_audit_form ON audit_notes(form_id);
CREATE INDEX IF NOT EXISTS idx_exception_form ON exception_reasons(form_id);
```

### 6.3 初始数据

```sql
INSERT INTO users (username, password_hash, name, role) VALUES
    ('collector1', '$2a$10$placeholder_hash_1', '张收样', 'collector'),
    ('engineer1', '$2a$10$placeholder_hash_2', '李工程师', 'engineer'),
    ('director1', '$2a$10$placeholder_hash_3', '王主任', 'director');

INSERT INTO calibration_forms (form_no, equipment_name, equipment_model, calibration_date, calibration_result, status, alert_level, responsible_person_id, deadline) VALUES
    ('EQ-2026-001', '高效液相色谱仪', 'HPLC-1200', '2026-05-15', '合格', '待确认', '正常', 2, '2026-06-30'),
    ('EQ-2026-002', '气相色谱仪', 'GC-7890B', '2026-05-20', '偏差', '异常', '逾期', 2, '2026-06-15'),
    ('EQ-2026-003', '原子吸收分光光度计', 'AA-7000', '2026-06-01', '待校准', '待确认', '缺材料', 1, '2026-06-28'),
    ('EQ-2026-004', '紫外可见分光光度计', 'UV-1800', '2026-05-10', '合格', '已复查', '正常', 2, '2026-06-20'),
    ('EQ-2026-005', '电子天平', 'ME204E', '2026-06-05', '偏差', '待确认', '退回补正', 1, '2026-06-25'),
    ('EQ-2026-006', 'pH计', 'FE28', '2026-06-10', '合格', '异常', '状态冲突', 2, '2026-06-30');
```
