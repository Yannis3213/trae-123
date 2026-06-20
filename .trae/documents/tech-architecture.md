## 1. 架构设计

```mermaid
graph TB
    subgraph "前端 Vue 3 + Vite :3002"
        A["发布确认单列表页"]
        B["发布确认单详情页"]
        C["批量导入页"]
        D["批量结果查询页"]
        E["审计轨迹页"]
    end
    subgraph "后端 Go + Gin :8002"
        F["发布确认单 Controller"]
        G["批量导入 Controller"]
        H["审计轨迹 Controller"]
        I["认证 Middleware"]
        J["发布确认单 Service"]
        K["批量导入 Service"]
        L["审计轨迹 Service"]
    end
    subgraph "数据层 SQLite"
        M["confirmation_forms"]
        N["form_evidence"]
        O["audit_trails"]
        P["batch_imports"]
        Q["batch_import_items"]
        R["users"]
    end
    A --> F
    B --> F
    C --> G
    D --> G
    E --> H
    F --> J
    G --> K
    H --> L
    J --> M
    J --> N
    J --> O
    K --> P
    K --> Q
    L --> O
    I --> J
```

## 2. 技术说明

- 前端：Vue 3 + Vite + Pinia + Vue Router + Element Plus
- 初始化工具：create-vite
- 后端：Go 1.21+ / Gin v1.9+
- 数据库：SQLite（含 seed 数据）
- 认证：JWT Token 简易认证
- CORS 白名单：http://localhost:3002

## 3. 路由定义

| 路由 | 用途 |
|------|------|
| / | 发布确认单列表页 |
| /confirmation/:id | 发布确认单详情页 |
| /batch-import | 批量导入页 |
| /batch-result/:batchId | 批量结果查询页 |
| /audit-trail | 审计轨迹页 |

## 4. API 定义

### 4.1 认证

```
POST /api/login
Request:  { username: string, password: string }
Response: { token: string, role: string, username: string }
```

### 4.2 发布确认单

```
GET    /api/confirmation-forms          列表（分页、状态筛选）
GET    /api/confirmation-forms/:id       详情
POST   /api/confirmation-forms          创建
PUT    /api/confirmation-forms/:id/rectify   补正
PUT    /api/confirmation-forms/:id/process   办理
PUT    /api/confirmation-forms/:id/review    复核归档
```

### 4.3 批量导入

```
POST   /api/batch-imports               批量导入
GET    /api/batch-imports               批量导入列表
GET    /api/batch-imports/:batchId      批量导入详情及失败明细
POST   /api/batch-imports/:batchId/advance 批量推进
```

### 4.4 证据

```
POST   /api/confirmation-forms/:id/evidence  上传证据
GET    /api/confirmation-forms/:id/evidence  获取证据列表
```

### 4.5 审计轨迹

```
GET    /api/audit-trails                审计轨迹列表
GET    /api/confirmation-forms/:id/audit-trails 发布确认单维度审计轨迹
```

### 4.6 统计

```
GET    /api/stats                       发布确认单统计（各状态数量）
```

### 4.7 TypeScript 类型

```typescript
interface ConfirmationForm {
  id: number
  form_no: string
  title: string
  version: number
  status: 'draft' | 'pending_rectify' | 'rectifying' | 'pending_process' | 'processing' | 'pending_review' | 'reviewing' | 'archived' | 'rejected'
  conflict_type: '' | 'version_conflict' | 'status_conflict'
  conflict_reason: string
  created_by: string
  current_handler: string
  created_at: string
  updated_at: string
}

interface AuditTrail {
  id: number
  form_id: number
  form_no: string
  action: 'create' | 'rectify' | 'process' | 'review' | 'reject' | 'batch_import' | 'batch_advance'
  operator: string
  operator_role: string
  from_status: string
  to_status: string
  evidence_ids: string
  exception_reason: string
  created_at: string
}

interface BatchImport {
  id: number
  batch_no: string
  total: number
  success_count: number
  fail_count: number
  status: 'importing' | 'completed'
  created_at: string
}

interface BatchImportItem {
  id: number
  batch_id: number
  form_no: string
  title: string
  result: 'success' | 'fail'
  fail_reason: '' | 'missing_evidence' | 'unauthorized' | 'old_version' | 'status_conflict'
  fail_detail: string
}

interface User {
  id: number
  username: string
  password: string
  role: 'registrar' | 'supervisor' | 'reviewer'
  display_name: string
}
```

## 5. 服务端架构图

```mermaid
graph LR
    A["Router"] --> B["Auth Middleware"]
    B --> C["ConfirmationForm Controller"]
    B --> D["BatchImport Controller"]
    B --> E["AuditTrail Controller"]
    C --> F["ConfirmationForm Service"]
    D --> G["BatchImport Service"]
    E --> H["AuditTrail Service"]
    F --> I["ConfirmationForm Repository"]
    G --> J["BatchImport Repository"]
    H --> I
    I --> K["SQLite"]
    J --> K
```

## 6. 数据模型

### 6.1 数据模型定义

```mermaid
erDiagram
    users {
        int id PK
        string username
        string password
        string role
        string display_name
    }
    confirmation_forms {
        int id PK
        string form_no
        string title
        int version
        string status
        string conflict_type
        string conflict_reason
        string created_by
        string current_handler
        datetime created_at
        datetime updated_at
    }
    form_evidence {
        int id PK
        int form_id FK
        string file_name
        string file_path
        string uploaded_by
        datetime uploaded_at
    }
    audit_trails {
        int id PK
        int form_id FK
        string form_no
        string action
        string operator
        string operator_role
        string from_status
        string to_status
        string evidence_ids
        string exception_reason
        datetime created_at
    }
    batch_imports {
        int id PK
        string batch_no
        int total
        int success_count
        int fail_count
        string status
        datetime created_at
    }
    batch_import_items {
        int id PK
        int batch_id FK
        string form_no
        string title
        string result
        string fail_reason
        string fail_detail
    }
    confirmation_forms ||--o{ form_evidence : "has"
    confirmation_forms ||--o{ audit_trails : "has"
    batch_imports ||--o{ batch_import_items : "contains"
```

### 6.2 数据定义语言

```sql
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    password TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('registrar', 'supervisor', 'reviewer')),
    display_name TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS confirmation_forms (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    form_no TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','pending_rectify','rectifying','pending_process','processing','pending_review','reviewing','archived','rejected')),
    conflict_type TEXT NOT NULL DEFAULT '' CHECK(conflict_type IN ('','version_conflict','status_conflict')),
    conflict_reason TEXT NOT NULL DEFAULT '',
    created_by TEXT NOT NULL,
    current_handler TEXT NOT NULL DEFAULT '',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS form_evidence (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    form_id INTEGER NOT NULL,
    file_name TEXT NOT NULL,
    file_path TEXT NOT NULL,
    uploaded_by TEXT NOT NULL,
    uploaded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (form_id) REFERENCES confirmation_forms(id)
);

CREATE TABLE IF NOT EXISTS audit_trails (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    form_id INTEGER NOT NULL,
    form_no TEXT NOT NULL,
    action TEXT NOT NULL CHECK(action IN ('create','rectify','process','review','reject','batch_import','batch_advance')),
    operator TEXT NOT NULL,
    operator_role TEXT NOT NULL,
    from_status TEXT NOT NULL DEFAULT '',
    to_status TEXT NOT NULL DEFAULT '',
    evidence_ids TEXT NOT NULL DEFAULT '',
    exception_reason TEXT NOT NULL DEFAULT '',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (form_id) REFERENCES confirmation_forms(id)
);

CREATE TABLE IF NOT EXISTS batch_imports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    batch_no TEXT NOT NULL UNIQUE,
    total INTEGER NOT NULL DEFAULT 0,
    success_count INTEGER NOT NULL DEFAULT 0,
    fail_count INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'importing' CHECK(status IN ('importing','completed')),
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS batch_import_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    batch_id INTEGER NOT NULL,
    form_no TEXT NOT NULL,
    title TEXT NOT NULL,
    result TEXT NOT NULL CHECK(result IN ('success','fail')),
    fail_reason TEXT NOT NULL DEFAULT '' CHECK(fail_reason IN ('','missing_evidence','unauthorized','old_version','status_conflict')),
    fail_detail TEXT NOT NULL DEFAULT '',
    FOREIGN KEY (batch_id) REFERENCES batch_imports(id)
);

-- Seed: 演示账号
INSERT INTO users (username, password, role, display_name) VALUES ('registrar', '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', 'registrar', '发布确认登记员');
INSERT INTO users (username, password, role, display_name) VALUES ('supervisor', '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', 'supervisor', '发布确认审核主管');
INSERT INTO users (username, password, role, display_name) VALUES ('reviewer', '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', 'reviewer', '公关传播团队复核负责人');

-- Seed: 四类演示数据（缺证据、越权、旧版本、状态冲突）
INSERT INTO confirmation_forms (form_no, title, version, status, conflict_type, conflict_reason, created_by, current_handler) VALUES
('CF-2026-001', '新产品发布确认单-缺证据', 1, 'pending_rectify', '', '', 'registrar', 'registrar'),
('CF-2026-002', '品牌活动发布确认单-越权', 1, 'pending_process', '', '', 'registrar', 'supervisor'),
('CF-2026-003', '危机公关发布确认单-旧版本', 2, 'pending_review', 'version_conflict', '服务端版本已更新至v3', 'registrar', 'reviewer'),
('CF-2026-004', '媒体沟通发布确认单-状态冲突', 1, 'rectifying', 'status_conflict', '另一用户正在办理中', 'registrar', 'registrar'),
('CF-2026-005', '年度报告发布确认单-正常流程', 1, 'pending_rectify', '', '', 'registrar', 'registrar'),
('CF-2026-006', '社交媒体发布确认单-办理中', 1, 'pending_process', '', '', 'registrar', 'supervisor'),
('CF-2026-007', '投资者关系发布确认单-复核中', 1, 'pending_review', '', '', 'supervisor', 'reviewer'),
('CF-2026-008', '内部公告发布确认单-已归档', 1, 'archived', '', '', 'reviewer', 'reviewer');

-- Seed: 审计轨迹
INSERT INTO audit_trails (form_id, form_no, action, operator, operator_role, from_status, to_status, evidence_ids, exception_reason) VALUES
(1, 'CF-2026-001', 'create', 'registrar', 'registrar', '', 'draft', '', ''),
(1, 'CF-2026-001', 'rectify', 'registrar', 'registrar', 'draft', 'pending_rectify', '', '缺少支撑证据文件'),
(5, 'CF-2026-005', 'create', 'registrar', 'registrar', '', 'draft', '', ''),
(5, 'CF-2026-005', 'rectify', 'registrar', 'registrar', 'draft', 'pending_rectify', '', ''),
(8, 'CF-2026-008', 'create', 'registrar', 'registrar', '', 'draft', '', ''),
(8, 'CF-2026-008', 'rectify', 'registrar', 'registrar', 'draft', 'pending_rectify', '', ''),
(8, 'CF-2026-008', 'process', 'supervisor', 'supervisor', 'pending_process', 'pending_review', '1', ''),
(8, 'CF-2026-008', 'review', 'reviewer', 'reviewer', 'pending_review', 'archived', '2', '');

-- Seed: 批量导入示例
INSERT INTO batch_imports (batch_no, total, success_count, fail_count, status) VALUES
('BI-2026-001', 4, 2, 2, 'completed');

INSERT INTO batch_import_items (batch_id, form_no, title, result, fail_reason, fail_detail) VALUES
(1, 'CF-2026-009', '批量导入-成功单1', 'success', '', ''),
(1, 'CF-2026-010', '批量导入-成功单2', 'success', '', ''),
(1, 'CF-2026-011', '批量导入-缺证据', 'fail', 'missing_evidence', '未上传支撑证据文件'),
(1, 'CF-2026-012', '批量导入-状态冲突', 'fail', 'status_conflict', '该发布确认单正在被其他用户处理');
```
