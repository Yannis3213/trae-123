## 1. 架构设计

```mermaid
graph TB
    subgraph "前端层"
        A["Nuxt 3 前端<br/>端口 3005"]
    end
    subgraph "后端层"
        B["Python + Litestar<br/>端口 8005"]
    end
    subgraph "数据层"
        C["SQLite 数据库"]
    end
    A -->|"HTTP API<br/>CORS"| B
    B -->|"SQLAlchemy"| C
```

## 2. 技术说明

- 前端：Nuxt 3 + TypeScript + Tailwind CSS
- 初始化工具：npx nuxi init
- 后端：Python 3.11+ + Litestar + SQLAlchemy
- 数据库：SQLite（文件存储，含 seed 脚本）
- 跨域：后端配置 CORS 允许 localhost:3005

## 3. 路由定义

| 路由 | 用途 |
|------|------|
| / | 重定向至订单列表 |
| /orders | 团购订单列表页 |
| /orders/:id | 团购订单详情页 |
| /orders/create | 发起团购订单 |
| /orders/:id/correct | 补正页面 |
| /verify | 过程核验业务线 |
| /archive | 复核归档业务线 |

## 4. API 定义

### 4.1 认证

```typescript
interface LoginRequest {
  username: string
  password: string
}

interface LoginResponse {
  token: string
  role: "registrar" | "auditor" | "reviewer" | "city_manager"
  display_name: string
}
```

### 4.2 团购订单

```typescript
interface GroupOrder {
  id: string
  order_no: string
  product_name: string
  quantity: number
  unit_price: number
  total_amount: number
  community_name: string
  leader_name: string
  leader_phone: string
  status: "pending" | "approved" | "synced"
  created_by: string
  created_at: string
  updated_at: string
  has_correction: boolean
  exception_reason: string | null
}

interface GroupOrderDetail extends GroupOrder {
  corrections: Correction[]
  process_records: ProcessRecord[]
  attachments: Attachment[]
  audit_notes: AuditNote[]
  exception_reasons: ExceptionReason[]
}

interface Correction {
  id: string
  order_id: string
  field_name: string
  original_value: string
  corrected_value: string
  corrected_by: string
  corrected_at: string
  reason: string
}

interface ProcessRecord {
  id: string
  order_id: string
  action: string
  actor: string
  actor_role: string
  performed_at: string
  remark: string
}

interface Attachment {
  id: string
  order_id: string
  file_name: string
  file_path: string
  uploaded_by: string
  uploaded_at: string
}

interface AuditNote {
  id: string
  order_id: string
  content: string
  created_by: string
  created_at: string
}

interface ExceptionReason {
  id: string
  order_id: string
  reason_type: "missing_evidence" | "overdue" | "returned_correction" | "status_conflict"
  description: string
  created_by: string
  created_at: string
}
```

### 4.3 API 端点

| 方法 | 路径 | 用途 | 权限 |
|------|------|------|------|
| POST | /api/auth/login | 登录 | 公开 |
| GET | /api/orders | 订单列表 | 全部角色 |
| GET | /api/orders/:id | 订单详情 | 全部角色 |
| POST | /api/orders | 创建订单 | registrar |
| PUT | /api/orders/:id/correct | 补正订单 | registrar |
| PUT | /api/orders/:id/audit | 审核订单 | auditor |
| PUT | /api/orders/:id/review | 复核归档 | reviewer |
| POST | /api/orders/:id/attachments | 上传附件 | registrar, auditor |
| GET | /api/orders/:id/attachments | 获取附件 | 全部角色 |
| POST | /api/orders/:id/audit-notes | 添加审计备注 | auditor, reviewer |
| POST | /api/orders/:id/exceptions | 标记异常 | auditor |
| GET | /api/users/me | 当前用户 | 全部角色 |

## 5. 服务架构图

```mermaid
graph LR
    C["Controller<br/>Litestar Router"] --> S["Service<br/>业务逻辑层"]
    S --> R["Repository<br/>SQLAlchemy 数据访问"]
    R --> D["SQLite 数据库"]
```

## 6. 数据模型

### 6.1 数据模型定义

```mermaid
erDiagram
    "users" {
        string id PK
        string username
        string password_hash
        string role
        string display_name
    }
    "group_orders" {
        string id PK
        string order_no
        string product_name
        integer quantity
        real unit_price
        real total_amount
        string community_name
        string leader_name
        string leader_phone
        string status
        string created_by FK
        datetime created_at
        datetime updated_at
        boolean has_correction
    }
    "corrections" {
        string id PK
        string order_id FK
        string field_name
        string original_value
        string corrected_value
        string corrected_by FK
        datetime corrected_at
        string reason
    }
    "process_records" {
        string id PK
        string order_id FK
        string action
        string actor FK
        string actor_role
        datetime performed_at
        string remark
    }
    "attachments" {
        string id PK
        string order_id FK
        string file_name
        string file_path
        string uploaded_by FK
        datetime uploaded_at
    }
    "audit_notes" {
        string id PK
        string order_id FK
        string content
        string created_by FK
        datetime created_at
    }
    "exception_reasons" {
        string id PK
        string order_id FK
        string reason_type
        string description
        string created_by FK
        datetime created_at
    }
    "users" ||--o{ "group_orders" : "creates"
    "group_orders" ||--o{ "corrections" : "has"
    "group_orders" ||--o{ "process_records" : "has"
    "group_orders" ||--o{ "attachments" : "has"
    "group_orders" ||--o{ "audit_notes" : "has"
    "group_orders" ||--o{ "exception_reasons" : "has"
```

### 6.2 数据定义语言

```sql
CREATE TABLE users (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('registrar', 'auditor', 'reviewer', 'city_manager')),
    display_name TEXT NOT NULL
);

CREATE TABLE group_orders (
    id TEXT PRIMARY KEY,
    order_no TEXT NOT NULL UNIQUE,
    product_name TEXT NOT NULL,
    quantity INTEGER NOT NULL,
    unit_price REAL NOT NULL,
    total_amount REAL NOT NULL,
    community_name TEXT NOT NULL,
    leader_name TEXT NOT NULL,
    leader_phone TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'approved', 'synced')),
    created_by TEXT NOT NULL REFERENCES users(id),
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    has_correction INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE corrections (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL REFERENCES group_orders(id),
    field_name TEXT NOT NULL,
    original_value TEXT NOT NULL,
    corrected_value TEXT NOT NULL,
    corrected_by TEXT NOT NULL REFERENCES users(id),
    corrected_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    reason TEXT NOT NULL
);

CREATE TABLE process_records (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL REFERENCES group_orders(id),
    action TEXT NOT NULL,
    actor TEXT NOT NULL REFERENCES users(id),
    actor_role TEXT NOT NULL,
    performed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    remark TEXT
);

CREATE TABLE attachments (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL REFERENCES group_orders(id),
    file_name TEXT NOT NULL,
    file_path TEXT NOT NULL,
    uploaded_by TEXT NOT NULL REFERENCES users(id),
    uploaded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE audit_notes (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL REFERENCES group_orders(id),
    content TEXT NOT NULL,
    created_by TEXT NOT NULL REFERENCES users(id),
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE exception_reasons (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL REFERENCES group_orders(id),
    reason_type TEXT NOT NULL CHECK(reason_type IN ('missing_evidence', 'overdue', 'returned_correction', 'status_conflict')),
    description TEXT NOT NULL,
    created_by TEXT NOT NULL REFERENCES users(id),
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_orders_status ON group_orders(status);
CREATE INDEX idx_orders_created_by ON group_orders(created_by);
CREATE INDEX idx_corrections_order_id ON corrections(order_id);
CREATE INDEX idx_process_records_order_id ON process_records(order_id);
CREATE INDEX idx_attachments_order_id ON attachments(order_id);
CREATE INDEX idx_audit_notes_order_id ON audit_notes(order_id);
CREATE INDEX idx_exception_reasons_order_id ON exception_reasons(order_id);
```
