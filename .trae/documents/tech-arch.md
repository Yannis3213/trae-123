## 1. 架构设计

```mermaid
graph TB
    subgraph "前端 (Preact + Vite :3001)"
        A[工单列表页] --> B[工单详情页]
        A --> C[批量导入页]
        A --> D[审计查询页]
        E[角色切换组件] --> A
    end
    subgraph "后端 (Python + Starlette :8001)"
        F[工单API] --> G[批量导入校验服务]
        F --> H[权限校验中间件]
        I[审计API] --> J[审计查询服务]
        K[CORS中间件]
    end
    subgraph "数据层 (SQLite)"
        L[(repair_orders)]
        M[(attachments)]
        N[(process_records)]
        O[(audit_notes)]
        P[(exception_reasons)]
        Q[(users)]
    end
    A --> F
    B --> F
    C --> G
    D --> I
    F --> L
    F --> M
    F --> N
    G --> L
    G --> P
    I --> O
    I --> P
    H --> Q
```

## 2. 技术说明

- 前端：Preact + Vite，端口 3001，使用 htm 替代 JSX 语法
- 后端：Python 3 + Starlette，端口 8001，uvicorn 作为 ASGI 服务器
- 数据库：SQLite 项目内本地文件 (data/repair.db)
- CORS：后端允许前端 3001 端口跨域访问

## 3. 路由定义

| 路由 | 用途 |
|------|------|
| / | 工单列表页，默认首页 |
| /order/:id | 工单详情页 |
| /import | 批量导入页 |
| /audit | 审计查询页 |

## 4. API 定义

### 4.1 认证与角色

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | /api/login | 登录，返回角色信息 |
| GET | /api/me | 获取当前用户信息 |

### 4.2 返修工单

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | /api/orders | 获取工单列表，支持状态/角色筛选 |
| GET | /api/orders/:id | 获取工单详情（含处理记录、附件、异常原因） |
| POST | /api/orders | 客服专员创建返修工单 |
| PUT | /api/orders/:id/dispatch | 师傅调度指派师傅 |
| PUT | /api/orders/:id/review | 服务经理复核确认 |
| PUT | /api/orders/:id/return | 退回补正 |
| POST | /api/orders/:id/attachments | 上传附件 |

### 4.3 批量导入

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | /api/import | 批量导入返修工单，返回校验结果 |
| GET | /api/import/:batch_id | 查询批量导入结果（部分成功/失败原因） |

### 4.4 审计查询

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | /api/audit | 获取审计记录列表 |
| GET | /api/audit/stats | 获取异常统计（按材料/权限/时限/状态分组） |
| GET | /api/audit/export | 导出审计记录 |

### 4.5 数据类型定义

```typescript
interface RepairOrder {
  id: string
  order_no: string
  customer_name: string
  product_model: string
  fault_desc: string
  repair_reason: string
  responsibility: string | null
  status: "pending" | "dispatching" | "reviewing" | "confirmed" | "exception" | "returned"
  exception_type: "material" | "permission" | "timeout" | "status_conflict" | null
  assignee: string | null
  creator_id: string
  created_at: string
  updated_at: string
  deadline: string | null
}

interface ProcessRecord {
  id: string
  order_id: string
  action: string
  operator_id: string
  operator_name: string
  role: string
  remark: string
  created_at: string
}

interface Attachment {
  id: string
  order_id: string
  filename: string
  file_path: string
  uploaded_by: string
  created_at: string
}

interface AuditNote {
  id: string
  order_id: string
  batch_id: string | null
  content: string
  operator_id: string
  created_at: string
}

interface ExceptionReason {
  id: string
  order_id: string
  exception_type: "material" | "permission" | "timeout" | "status_conflict"
  description: string
  created_at: string
}

interface ImportResult {
  batch_id: string
  total: number
  success: number
  failed: number
  errors: Array<{ row: number; reason: string }>
}
```

## 5. 服务端架构图

```mermaid
graph LR
    A[CORS中间件] --> B[认证中间件]
    B --> C[路由分发]
    C --> D[工单控制器]
    C --> E[导入控制器]
    C --> F[审计控制器]
    D --> G[工单服务]
    E --> H[导入校验服务]
    F --> I[审计服务]
    G --> J[(SQLite)]
    H --> J
    I --> J
```

## 6. 数据模型

### 6.1 ER 图

```mermaid
erdiagRaph
    "users" {
        string id PK
        string username
        string password_hash
        string role "service_staff|dispatcher|manager"
        string created_at
    }
    "repair_orders" {
        string id PK
        string order_no UK
        string customer_name
        string product_model
        string fault_desc
        string repair_reason
        string responsibility
        string status
        string exception_type
        string assignee
        string creator_id FK
        string deadline
        string batch_id
        string created_at
        string updated_at
    }
    "attachments" {
        string id PK
        string order_id FK
        string filename
        string file_path
        string uploaded_by FK
        string created_at
    }
    "process_records" {
        string id PK
        string order_id FK
        string action
        string operator_id FK
        string operator_name
        string role
        string remark
        string created_at
    }
    "audit_notes" {
        string id PK
        string order_id FK
        string batch_id
        string content
        string operator_id FK
        string created_at
    }
    "exception_reasons" {
        string id PK
        string order_id FK
        string exception_type
        string description
        string created_at
    }
    "users" ||--o{ "repair_orders" : "creates"
    "repair_orders" ||--o{ "attachments" : "has"
    "repair_orders" ||--o{ "process_records" : "has"
    "repair_orders" ||--o{ "audit_notes" : "has"
    "repair_orders" ||--o{ "exception_reasons" : "has"
```

### 6.2 DDL 语句

```sql
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('service_staff', 'dispatcher', 'manager')),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS repair_orders (
    id TEXT PRIMARY KEY,
    order_no TEXT UNIQUE NOT NULL,
    customer_name TEXT NOT NULL,
    product_model TEXT NOT NULL DEFAULT '',
    fault_desc TEXT NOT NULL DEFAULT '',
    repair_reason TEXT NOT NULL DEFAULT '',
    responsibility TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'dispatching', 'reviewing', 'confirmed', 'exception', 'returned')),
    exception_type TEXT CHECK(exception_type IN ('material', 'permission', 'timeout', 'status_conflict')),
    assignee TEXT,
    creator_id TEXT NOT NULL REFERENCES users(id),
    deadline TEXT,
    batch_id TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS attachments (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL REFERENCES repair_orders(id) ON DELETE CASCADE,
    filename TEXT NOT NULL,
    file_path TEXT NOT NULL,
    uploaded_by TEXT NOT NULL REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS process_records (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL REFERENCES repair_orders(id) ON DELETE CASCADE,
    action TEXT NOT NULL,
    operator_id TEXT NOT NULL REFERENCES users(id),
    operator_name TEXT NOT NULL,
    role TEXT NOT NULL,
    remark TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS audit_notes (
    id TEXT PRIMARY KEY,
    order_id TEXT REFERENCES repair_orders(id) ON DELETE SET NULL,
    batch_id TEXT,
    content TEXT NOT NULL,
    operator_id TEXT NOT NULL REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS exception_reasons (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL REFERENCES repair_orders(id) ON DELETE CASCADE,
    exception_type TEXT NOT NULL CHECK(exception_type IN ('material', 'permission', 'timeout', 'status_conflict')),
    description TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_orders_status ON repair_orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_creator ON repair_orders(creator_id);
CREATE INDEX IF NOT EXISTS idx_orders_batch ON repair_orders(batch_id);
CREATE INDEX IF NOT EXISTS idx_records_order ON process_records(order_id);
CREATE INDEX IF NOT EXISTS idx_audit_batch ON audit_notes(batch_id);
CREATE INDEX IF NOT EXISTS idx_exceptions_order ON exception_reasons(order_id);
CREATE INDEX IF NOT EXISTS idx_exceptions_type ON exception_reasons(exception_type);

-- 演示账号
INSERT OR IGNORE INTO users (id, username, password_hash, role) VALUES
    ('u1', 'kefu01', 'pbkdf2:sha256:260000$demo$demo', 'service_staff'),
    ('u2', 'diaodu01', 'pbkdf2:sha256:260000$demo$demo', 'dispatcher'),
    ('u3', 'jingli01', 'pbkdf2:sha256:260000$demo$demo', 'manager');
```
