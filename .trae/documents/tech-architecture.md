## 1. 架构设计

```mermaid
flowchart LR
    "Preact + Vite 前端 :3010" --> "Koa 后端 :8010"
    "Koa 后端 :8010" --> "SQLite 本地数据库"
```

## 2. 技术说明

- 前端：Preact + Vite + TailwindCSS + Zustand（状态管理）
- 后端：Node.js + Koa + koa-router + koa-body + @koa/cors
- 数据库：SQLite3（better-sqlite3 同步驱动）
- 端口：前端 3010，后端 8010
- 前端请求地址：http://localhost:8010/api
- CORS 白名单：http://localhost:3010

## 3. 路由定义

| 路由 | 用途 |
|------|------|
| / | 主页面：贷款申请队列 + 证据摘要侧栏 |
| /detail/:id | 详情处理页：三段证据 + 操作历史 |

## 4. API 定义

### 4.1 认证

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | /api/auth/login | 登录，返回角色与token |
| GET | /api/auth/me | 获取当前用户信息 |

### 4.2 贷款申请

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | /api/applications | 获取申请列表，支持筛选 |
| GET | /api/applications/:id | 获取申请详情（含三段证据、操作历史） |
| POST | /api/applications | 客户经理发起贷款进件 |
| PUT | /api/applications/:id/status | 更新申请状态（复核/异常/复查） |
| POST | /api/applications/batch | 批量处理申请 |

### 4.3 证据

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | /api/applications/:id/evidence/:type | 获取指定类型证据(type=loan/credit/disbursement) |
| PUT | /api/applications/:id/evidence/:type | 更新指定类型证据 |

### 4.4 统计与预警

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | /api/stats | 获取统计数据 |
| GET | /api/alerts | 获取到期预警列表 |

### 4.5 TypeScript 类型定义

```typescript
interface Application {
  id: string;
  applicant_name: string;
  applicant_id: string;
  loan_amount: number;
  loan_purpose: string;
  status: 'pending_submit' | 'pending_review' | 'pending_confirm' | 'credit_checking' | 'abnormal' | 'returned' | 'reviewed' | 'disbursed' | 'rejected';
  current_role: 'manager' | 'supervisor' | 'president';
  current_handler: string;
  version: number;
  due_date: string;
  created_at: string;
  updated_at: string;
}

interface EvidenceLoan {
  application_id: string;
  customer_info: object;
  loan_amount: number;
  loan_term: number;
  material_checklist: MaterialItem[];
  materials_complete: boolean;
}

interface EvidenceCredit {
  application_id: string;
  credit_report: string;
  credit_score: number;
  check_result: string;
  abnormal_mark: boolean;
  abnormal_reason: string;
}

interface EvidenceDisbursement {
  application_id: string;
  disbursement_conditions: string[];
  approval_opinion: string;
  confirmed: boolean;
}

interface ProcessRecord {
  id: string;
  application_id: string;
  operator: string;
  operator_role: string;
  action: string;
  from_status: string;
  to_status: string;
  remark: string;
  created_at: string;
}

interface BatchResult {
  application_id: string;
  success: boolean;
  reason: string;
}
```

## 5. 服务端架构图

```mermaid
flowchart TD
    "Koa App" --> "Auth Middleware"
    "Auth Middleware" --> "Router"
    "Router" --> "ApplicationController"
    "Router" --> "EvidenceController"
    "Router" --> "StatsController"
    "ApplicationController" --> "ApplicationService"
    "EvidenceController" --> "EvidenceService"
    "ApplicationService" --> "Repository"
    "EvidenceService" --> "Repository"
    "Repository" --> "SQLite Database"
```

## 6. 数据模型

### 6.1 数据模型定义

```mermaid
erDiagram
    "applications" ||--o{ "evidence_loan" : has
    "applications" ||--o{ "evidence_credit" : has
    "applications" ||--o{ "evidence_disbursement" : has
    "applications" ||--o{ "process_records" : has
    "applications" ||--o{ "attachments" : has
    "applications" {
        string id PK
        string applicant_name
        string applicant_id_number
        real loan_amount
        string loan_purpose
        string status
        string current_role
        string current_handler
        integer version
        string due_date
        string abnormal_reason
        string created_at
        string updated_at
    }
    "evidence_loan" {
        string application_id PK
        text customer_info
        real loan_amount
        integer loan_term
        text material_checklist
        integer materials_complete
    }
    "evidence_credit" {
        string application_id PK
        text credit_report
        integer credit_score
        text check_result
        integer abnormal_mark
        text abnormal_reason
    }
    "evidence_disbursement" {
        string application_id PK
        text disbursement_conditions
        text approval_opinion
        integer confirmed
    }
    "process_records" {
        string id PK
        string application_id FK
        string operator
        string operator_role
        string action
        string from_status
        string to_status
        text remark
        string created_at
    }
    "attachments" {
        string id PK
        string application_id FK
        string name
        string type
        text content
        string uploaded_by
        string uploaded_at
    }
    "users" {
        string id PK
        string username
        string password
        string display_name
        string role
    }
```

### 6.2 数据定义语言

```sql
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    display_name TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('manager', 'supervisor', 'president'))
);

CREATE TABLE IF NOT EXISTS applications (
    id TEXT PRIMARY KEY,
    applicant_name TEXT NOT NULL,
    applicant_id_number TEXT NOT NULL,
    loan_amount REAL NOT NULL,
    loan_purpose TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending_submit',
    current_role TEXT NOT NULL,
    current_handler TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    due_date TEXT NOT NULL,
    abnormal_reason TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS evidence_loan (
    application_id TEXT PRIMARY KEY REFERENCES applications(id),
    customer_info TEXT NOT NULL DEFAULT '{}',
    loan_amount REAL NOT NULL,
    loan_term INTEGER NOT NULL,
    material_checklist TEXT NOT NULL DEFAULT '[]',
    materials_complete INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS evidence_credit (
    application_id TEXT PRIMARY KEY REFERENCES applications(id),
    credit_report TEXT DEFAULT '',
    credit_score INTEGER DEFAULT 0,
    check_result TEXT DEFAULT '',
    abnormal_mark INTEGER NOT NULL DEFAULT 0,
    abnormal_reason TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS evidence_disbursement (
    application_id TEXT PRIMARY KEY REFERENCES applications(id),
    disbursement_conditions TEXT NOT NULL DEFAULT '[]',
    approval_opinion TEXT DEFAULT '',
    confirmed INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS process_records (
    id TEXT PRIMARY KEY,
    application_id TEXT NOT NULL REFERENCES applications(id),
    operator TEXT NOT NULL,
    operator_role TEXT NOT NULL,
    action TEXT NOT NULL,
    from_status TEXT NOT NULL,
    to_status TEXT NOT NULL,
    remark TEXT DEFAULT '',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS attachments (
    id TEXT PRIMARY KEY,
    application_id TEXT NOT NULL REFERENCES applications(id),
    name TEXT NOT NULL,
    type TEXT NOT NULL,
    content TEXT DEFAULT '',
    uploaded_by TEXT NOT NULL,
    uploaded_at TEXT NOT NULL
);
```
