## 1. 架构设计

```mermaid
graph TB
    subgraph "前端 (React + Vite :3006)"
        A[采购单队列页] --> B[采购单详情页]
        A --> C[侧栏证据摘要]
        B --> D[原始记录栏]
        B --> E[补录记录栏]
        B --> F[轨迹时间线]
        B --> G[附件管理]
        A --> H[批量操作]
    end
    subgraph "后端 (Go + Gin :8006)"
        I[路由层] --> J[中间件层: 认证/权限/CORS]
        J --> K[控制器层]
        K --> L[服务层]
        L --> M[仓库层]
        M --> N[(SQLite)]
    end
    A -- "HTTP API" --> I
    B -- "HTTP API" --> I
    C -- "HTTP API" --> I
    H -- "HTTP API" --> I
```

## 2. 技术说明

- 前端：React@18 + Vite + TailwindCSS@3 + Zustand
- 初始化工具：vite-init (react-ts 模板)
- 后端：Go 1.21+ / Gin@1.9
- 数据库：SQLite（本地文件 `data/fresh_purchase.db`）
- 端口：前端 3006 / 后端 8006

## 3. 路由定义

| 路由 | 用途 |
|------|------|
| `/` | 采购单队列首页 |
| `/order/:id` | 采购单详情页 |
| `/order/:id/evidence` | 证据摘要详情（供应商报价/采购下单/到货验收） |
| `/statistics` | 统计面板 |

## 4. API 定义

### 4.1 认证相关

```typescript
interface LoginRequest {
  username: string
  password: string
}

interface LoginResponse {
  token: string
  user: {
    id: number
    username: string
    role: "registrar" | "audit_supervisor" | "review_manager" | "purchaser" | "store_manager" | "area_supervisor"
    display_name: string
  }
}
```

### 4.2 采购单相关

```typescript
interface PurchaseOrder {
  id: number
  order_no: string
  supplier_name: string
  amount: number
  status: "pending_verify" | "verify_failed" | "verify_passed" | "reviewed" | "archived"
  created_by: number
  created_at: string
  updated_at: string
}

interface PurchaseOrderListRequest {
  page: number
  page_size: number
  status?: string
  supplier?: string
  date_from?: string
  date_to?: string
  created_by?: number
}

interface PurchaseOrderListResponse {
  total: number
  items: PurchaseOrder[]
}

interface PurchaseOrderCreateRequest {
  supplier_name: string
  amount: number
  items: OrderItem[]
  remark?: string
}

interface OrderItem {
  product_name: string
  quantity: number
  unit: string
  unit_price: number
}

interface PurchaseOrderActionRequest {
  action: "verify_pass" | "verify_fail" | "review" | "archive" | "reject" | "correct"
  reason?: string
  items?: OrderItem[]
  remark?: string
}

interface BatchActionRequest {
  order_ids: number[]
  action: "batch_verify_pass" | "batch_verify_fail" | "batch_archive"
  reason?: string
}
```

### 4.3 记录与轨迹

```typescript
interface OrderRecord {
  id: number
  order_id: number
  record_type: "original" | "supplementary"
  source: string
  submitted_by: number
  submitted_at: string
  content: string
  items: OrderItem[]
}

interface OrderTrace {
  id: number
  order_id: number
  action: string
  operator_id: number
  operator_name: string
  operator_role: string
  operated_at: string
  detail: string
}

interface FailureRecord {
  id: number
  order_id: number
  failure_type: "missing_material" | "overdue" | "returned" | "concurrent_conflict"
  description: string
  occurred_at: string
  resolved: boolean
}
```

### 4.4 证据摘要

```typescript
interface EvidenceSummary {
  id: number
  order_id: number
  evidence_type: "supplier_quote" | "purchase_order" | "arrival_inspection"
  summary: string
  attachment_ids: number[]
  created_at: string
  created_by: number
}
```

## 5. 服务端架构图

```mermaid
graph LR
    A[Router] --> B[Auth Middleware]
    B --> C[Role Middleware]
    C --> D[Controller]
    D --> E[Service]
    E --> F[Repository]
    F --> G[(SQLite)]
```

## 6. 数据模型

### 6.1 数据模型定义

```mermaid
erDiagram
    "users" {
        int id PK
        string username
        string password_hash
        string role
        string display_name
        datetime created_at
    }
    "purchase_orders" {
        int id PK
        string order_no
        string supplier_name
        float amount
        string status
        int created_by FK
        datetime created_at
        datetime updated_at
    }
    "order_items" {
        int id PK
        int order_id FK
        int record_id FK
        string product_name
        float quantity
        string unit
        float unit_price
    }
    "order_records" {
        int id PK
        int order_id FK
        string record_type
        string source
        int submitted_by FK
        datetime submitted_at
        string content
    }
    "order_traces" {
        int id PK
        int order_id FK
        string action
        int operator_id FK
        string operator_role
        datetime operated_at
        string detail
    }
    "failure_records" {
        int id PK
        int order_id FK
        string failure_type
        string description
        datetime occurred_at
        boolean resolved
    }
    "evidence_summaries" {
        int id PK
        int order_id FK
        string evidence_type
        string summary
        int created_by FK
        datetime created_at
    }
    "attachments" {
        int id PK
        int order_id FK
        string file_name
        string file_path
        string file_type
        int uploaded_by FK
        datetime uploaded_at
    }
    "purchase_orders" ||--o{ "order_items" : "contains"
    "purchase_orders" ||--o{ "order_records" : "has"
    "purchase_orders" ||--o{ "order_traces" : "tracks"
    "purchase_orders" ||--o{ "failure_records" : "may have"
    "purchase_orders" ||--o{ "evidence_summaries" : "includes"
    "purchase_orders" ||--o{ "attachments" : "has"
    "order_records" ||--o{ "order_items" : "contains"
    "users" ||--o{ "purchase_orders" : "creates"
```

### 6.2 数据定义语言

```sql
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('registrar', 'audit_supervisor', 'review_manager', 'purchaser', 'store_manager', 'area_supervisor')),
    display_name TEXT NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS purchase_orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_no TEXT NOT NULL UNIQUE,
    supplier_name TEXT NOT NULL,
    amount REAL NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'pending_verify' CHECK(status IN ('pending_verify', 'verify_failed', 'verify_passed', 'reviewed', 'archived')),
    created_by INTEGER NOT NULL REFERENCES users(id),
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS order_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL REFERENCES purchase_orders(id),
    record_type TEXT NOT NULL CHECK(record_type IN ('original', 'supplementary')),
    source TEXT NOT NULL,
    submitted_by INTEGER NOT NULL REFERENCES users(id),
    submitted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    content TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL REFERENCES purchase_orders(id),
    record_id INTEGER REFERENCES order_records(id),
    product_name TEXT NOT NULL,
    quantity REAL NOT NULL,
    unit TEXT NOT NULL,
    unit_price REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS order_traces (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL REFERENCES purchase_orders(id),
    action TEXT NOT NULL,
    operator_id INTEGER NOT NULL REFERENCES users(id),
    operator_name TEXT NOT NULL,
    operator_role TEXT NOT NULL,
    operated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    detail TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS failure_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL REFERENCES purchase_orders(id),
    failure_type TEXT NOT NULL CHECK(failure_type IN ('missing_material', 'overdue', 'returned', 'concurrent_conflict')),
    description TEXT NOT NULL,
    occurred_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    resolved INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS evidence_summaries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL REFERENCES purchase_orders(id),
    evidence_type TEXT NOT NULL CHECK(evidence_type IN ('supplier_quote', 'purchase_order', 'arrival_inspection')),
    summary TEXT NOT NULL,
    created_by INTEGER NOT NULL REFERENCES users(id),
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS attachments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL REFERENCES purchase_orders(id),
    file_name TEXT NOT NULL,
    file_path TEXT NOT NULL,
    file_type TEXT NOT NULL DEFAULT '',
    uploaded_by INTEGER NOT NULL REFERENCES users(id),
    uploaded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_purchase_orders_status ON purchase_orders(status);
CREATE INDEX IF NOT EXISTS idx_purchase_orders_created_by ON purchase_orders(created_by);
CREATE INDEX IF NOT EXISTS idx_purchase_orders_created_at ON purchase_orders(created_at);
CREATE INDEX IF NOT EXISTS idx_order_records_order_id ON order_records(order_id);
CREATE INDEX IF NOT EXISTS idx_order_traces_order_id ON order_traces(order_id);
CREATE INDEX IF NOT EXISTS idx_failure_records_order_id ON failure_records(order_id);
CREATE INDEX IF NOT EXISTS idx_evidence_summaries_order_id ON evidence_summaries(order_id);
CREATE INDEX IF NOT EXISTS idx_attachments_order_id ON attachments(order_id);

INSERT INTO users (username, password_hash, role, display_name) VALUES
    ('registrar1', '$2a$10$dummy_hash_registrar1', 'registrar', '张登记'),
    ('audit1', '$2a$10$dummy_hash_audit1', 'audit_supervisor', '李审核'),
    ('review1', '$2a$10$dummy_hash_review1', 'review_manager', '王复核'),
    ('purchaser1', '$2a$10$dummy_hash_purchaser1', 'purchaser', '赵采购'),
    ('store_mgr1', '$2a$10$dummy_hash_store_mgr1', 'store_manager', '钱店长'),
    ('area_sup1', '$2a$10$dummy_hash_area_sup1', 'area_supervisor', '孙督导');
```

## 7. 角色权限矩阵

| 操作 | 登记员 | 审核主管 | 复核负责人 | 采购员 | 门店主管 | 区域督导 |
|------|--------|----------|------------|--------|----------|----------|
| 发起采购单 | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| 补正采购单 | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| 办理（审核） | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ |
| 复核 | ❌ | ❌ | ✅ | ❌ | ❌ | ✅(只读) |
| 归档 | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ |
| 查看本人记录 | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ |
| 查看本店记录 | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ |
| 复核前查看采购员/门店主管记录 | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
