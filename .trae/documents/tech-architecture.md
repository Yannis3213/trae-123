## 1. 架构设计

```mermaid
graph TB
    subgraph "前端 (Port 3010)"
        A["TanStack Start + React + TypeScript + Tailwind"]
        A1["页面路由"]
        A2["状态管理 Zustand"]
        A3["API Client"]
    end
    subgraph "后端 (Port 8010)"
        B["Node.js + Fastify + TypeScript"]
        B1["路由控制器"]
        B2["业务服务层"]
        B3["数据访问层"]
    end
    subgraph "数据层"
        C["SQLite (better-sqlite3)"]
        C1["游客投诉单"]
        C2["附件"]
        C3["处理记录"]
        C4["审计备注"]
        C5["异常原因"]
        C6["导入记录"]
        C7["用户账号"]
    end
    A -->|"HTTP/JSON"| B
    B --> C
```

## 2. 技术说明

- 前端：TanStack Start + React 18 + TypeScript + Tailwind CSS 3 + Zustand
- 前端初始化：使用 `npm create @tanstack/start@latest`
- 后端：Node.js + Fastify 4 + TypeScript (ESM)
- 数据库：SQLite (better-sqlite3)，本地文件持久化
- 前后端分离，CORS 配置允许 localhost:3010 访问 localhost:8010

## 3. 路由定义

| 路由 | 用途 |
|------|------|
| /login | 登录页面 |
| / | 核心工作台首页（游客投诉列表） |
| /complaints/:id | 投诉单详情页 |
| /assignment | 责任分派列表 |
| /review | 闭环回访列表 |
| /import | 批量导入页 |
| /notifications | 通知中心 |
| /statistics | 统计面板 |
| /export | 数据导出 |

## 4. API 定义

### 4.1 认证相关

```typescript
interface LoginRequest {
  username: string;
  password: string;
}

interface LoginResponse {
  token: string;
  user: {
    id: number;
    username: string;
    role: "ticket_staff" | "dispatcher" | "manager";
    displayName: string;
  };
}

// POST /api/auth/login
```

### 4.2 游客投诉单

```typescript
type ComplaintStatus = "pending_verify" | "verify_failed" | "verify_passed";

interface Complaint {
  id: number;
  title: string;
  content: string;
  visitorName: string;
  visitorPhone: string;
  complaintType: string;
  scenicSpot: string;
  status: ComplaintStatus;
  isOverdue: boolean;
  createdBy: number;
  assignedTo: number | null;
  reviewedBy: number | null;
  createdAt: string;
  updatedAt: string;
}

interface CreateComplaintRequest {
  title: string;
  content: string;
  visitorName: string;
  visitorPhone: string;
  complaintType: string;
  scenicSpot: string;
}

interface CorrectComplaintRequest {
  complaintId: number;
  correctionNote: string;
 补充材料?: File[];
}

interface ProcessComplaintRequest {
  complaintId: number;
  processNote: string;
  assignedTo: number;
}

interface ReviewComplaintRequest {
  complaintId: number;
  reviewNote: string;
  approved: boolean;
}

interface ReturnVisitRequest {
  complaintId: number;
  visitResult: "success" | "failed";
  visitNote: string;
}

// GET    /api/complaints          - 列表（支持筛选、分页）
// GET    /api/complaints/:id      - 详情
// POST   /api/complaints          - 创建
// POST   /api/complaints/:id/correct   - 补正
// POST   /api/complaints/:id/process   - 处理（责任分派+办理）
// POST   /api/complaints/:id/review    - 复核
// POST   /api/complaints/:id/visit     - 闭环回访
// POST   /api/complaints/:id/return    - 退回
```

### 4.3 批量导入

```typescript
interface ImportRequest {
  file: File;
  mode: "new_only" | "overwrite" | "mixed";
}

interface ImportResult {
  total: number;
  inserted: number;
  updated: number;
  conflicts: ImportConflict[];
  failed: ImportError[];
}

interface ImportConflict {
  rowIndex: number;
  field: string;
  existingValue: string;
  newValue: string;
}

interface ImportError {
  rowIndex: number;
  reason: string;
  data: Record<string, string>;
}

// POST   /api/import/upload       - 上传并校验
// POST   /api/import/confirm      - 确认导入
// POST   /api/import/retry/:id    - 重试失败记录
// GET    /api/import/history      - 导入历史
```

### 4.4 辅助接口

```typescript
// GET    /api/notifications       - 通知列表
// GET    /api/statistics          - 统计数据
// GET    /api/export              - 导出数据
// GET    /api/attachments/:id     - 下载附件
// POST   /api/attachments         - 上传附件
```

## 5. 服务端架构图

```mermaid
graph LR
    A["Fastify 路由"] --> B["认证中间件"]
    B --> C["角色权限中间件"]
    C --> D["业务服务层"]
    D --> E["数据访问层"]
    E --> F["SQLite"]
    
    D --> G["导入服务"]
    G --> H["文件解析"]
    H --> I["冲突检测"]
    I --> E
```

## 6. 数据模型

### 6.1 数据模型定义

```mermaid
erDiagram
    users {
        int id PK
        string username
        string password_hash
        string role
        string display_name
        datetime created_at
    }
    
    complaints {
        int id PK
        string title
        string content
        string visitor_name
        string visitor_phone
        string complaint_type
        string scenic_spot
        string status
        boolean is_overdue
        int created_by FK
        int assigned_to FK
        int reviewed_by FK
        datetime created_at
        datetime updated_at
        int version
    }
    
    attachments {
        int id PK
        int complaint_id FK
        string filename
        string filepath
        string mimetype
        int size
        int uploaded_by FK
        datetime created_at
    }
    
    processing_records {
        int id PK
        int complaint_id FK
        string action_type
        string action_detail
        int operator_id FK
        datetime created_at
    }
    
    audit_notes {
        int id PK
        int complaint_id FK
        string note_content
        int created_by FK
        datetime created_at
    }
    
    exception_reasons {
        int id PK
        int complaint_id FK
        string reason_type
        string reason_detail
        int created_by FK
        datetime created_at
    }
    
    import_records {
        int id PK
        string filename
        string mode
        int total
        int inserted
        int updated
        int conflicts
        int failed
        int operator_id FK
        datetime created_at
    }
    
    import_errors {
        int id PK
        int import_id FK
        int row_index
        string reason
        string data
        boolean retried
        datetime created_at
    }
    
    notifications {
        int id PK
        int user_id FK
        string title
        string content
        boolean is_read
        datetime created_at
    }
    
    users ||--o{ complaints : "creates"
    users ||--o{ complaints : "assigned_to"
    users ||--o{ complaints : "reviewed_by"
    complaints ||--o{ attachments : "has"
    complaints ||--o{ processing_records : "has"
    complaints ||--o{ audit_notes : "has"
    complaints ||--o{ exception_reasons : "has"
    users ||--o{ processing_records : "operates"
    users ||--o{ audit_notes : "writes"
    users ||--o{ notifications : "receives"
    import_records ||--o{ import_errors : "has"
```

### 6.2 数据定义语言

```sql
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('ticket_staff', 'dispatcher', 'manager')),
    display_name TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS complaints (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    visitor_name TEXT NOT NULL,
    visitor_phone TEXT NOT NULL,
    complaint_type TEXT NOT NULL,
    scenic_spot TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending_verify' CHECK(status IN ('pending_verify', 'verify_failed', 'verify_passed')),
    is_overdue INTEGER NOT NULL DEFAULT 0,
    created_by INTEGER NOT NULL REFERENCES users(id),
    assigned_to INTEGER REFERENCES users(id),
    reviewed_by INTEGER REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    version INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS attachments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    complaint_id INTEGER NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
    filename TEXT NOT NULL,
    filepath TEXT NOT NULL,
    mimetype TEXT NOT NULL,
    size INTEGER NOT NULL,
    uploaded_by INTEGER NOT NULL REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS processing_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    complaint_id INTEGER NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
    action_type TEXT NOT NULL CHECK(action_type IN ('create', 'correct', 'process', 'review_pass', 'review_fail', 'return', 'visit')),
    action_detail TEXT NOT NULL DEFAULT '',
    operator_id INTEGER NOT NULL REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS audit_notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    complaint_id INTEGER NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
    note_content TEXT NOT NULL,
    created_by INTEGER NOT NULL REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS exception_reasons (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    complaint_id INTEGER NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
    reason_type TEXT NOT NULL CHECK(reason_type IN ('missing_evidence', 'overdue', 'return', 'conflict')),
    reason_detail TEXT NOT NULL DEFAULT '',
    created_by INTEGER NOT NULL REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS import_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    filename TEXT NOT NULL,
    mode TEXT NOT NULL CHECK(mode IN ('new_only', 'overwrite', 'mixed')),
    total INTEGER NOT NULL DEFAULT 0,
    inserted INTEGER NOT NULL DEFAULT 0,
    updated INTEGER NOT NULL DEFAULT 0,
    conflicts INTEGER NOT NULL DEFAULT 0,
    failed INTEGER NOT NULL DEFAULT 0,
    operator_id INTEGER NOT NULL REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS import_errors (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    import_id INTEGER NOT NULL REFERENCES import_records(id) ON DELETE CASCADE,
    row_index INTEGER NOT NULL,
    reason TEXT NOT NULL,
    data TEXT NOT NULL DEFAULT '{}',
    retried INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 索引
CREATE INDEX IF NOT EXISTS idx_complaints_status ON complaints(status);
CREATE INDEX IF NOT EXISTS idx_complaints_created_by ON complaints(created_by);
CREATE INDEX IF NOT EXISTS idx_complaints_assigned_to ON complaints(assigned_to);
CREATE INDEX IF NOT EXISTS idx_processing_records_complaint ON processing_records(complaint_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read);

-- 种子数据：演示账号
INSERT INTO users (username, password_hash, role, display_name) VALUES
    ('ticket01', '$2b$10$placeholder_hash_ticket01', 'ticket_staff', '票务专员-张丽'),
    ('dispatch01', '$2b$10$placeholder_hash_dispatch01', 'dispatcher', '现场调度-王强'),
    ('manager01', '$2b$10$placeholder_hash_manager01', 'manager', '景区经理-李明');

-- 种子数据：四类演示投诉单
-- 1. 顺利流转
INSERT INTO complaints (title, content, visitor_name, visitor_phone, complaint_type, scenic_spot, status, created_by, assigned_to, reviewed_by) VALUES
    ('购票排队时间过长', '在东门售票处排队超过1小时，严重影响游览体验', '赵先生', '13800001001', '服务质量', '东门景区', 'verify_passed', 1, 2, 3);

-- 2. 缺证据（核验失败，待补正）
INSERT INTO complaints (title, content, visitor_name, visitor_phone, complaint_type, scenic_spot, status, is_overdue, created_by) VALUES
    ('景区指示牌不清晰', '多处指示牌模糊不清导致迷路，但无照片证据', '孙女士', '13800001002', '设施问题', '西门景区', 'verify_failed', 0, 1);

-- 3. 逾期
INSERT INTO complaints (title, content, visitor_name, visitor_phone, complaint_type, scenic_spot, status, is_overdue, created_by, assigned_to) VALUES
    ('卫生间卫生状况差', '南区卫生间长期未清洁，异味严重', '周先生', '13800001003', '环境卫生', '南区景点', 'verify_failed', 1, 1, 2);

-- 4. 退回补正
INSERT INTO complaints (title, content, visitor_name, visitor_phone, complaint_type, scenic_spot, status, created_by, assigned_to, reviewed_by) VALUES
    ('停车场收费不合理', '停车场收费标准与公示不一致，多收费30元', '吴女士', '13800001004', '收费问题', '北门停车场', 'verify_failed', 1, 2, 3);

-- 5. 状态冲突（待核验，未分派）
INSERT INTO complaints (title, content, visitor_name, visitor_phone, complaint_type, scenic_spot, status, created_by) VALUES
    ('导游服务态度恶劣', '导游在讲解过程中态度粗暴，对游客出言不逊', '郑先生', '13800001005', '服务质量', '中心景区', 'pending_verify', 1);
```
