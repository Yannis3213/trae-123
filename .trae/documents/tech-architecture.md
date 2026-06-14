## 1. 架构设计

```mermaid
graph TB
    subgraph "前端 (React + Vite, 端口3009)"
        A[登录页] --> B[申报单列表]
        B --> C[申报单详情]
        B --> D[批量处理]
        C --> E[审计轨迹]
        B --> F[统计面板]
    end
    subgraph "后端 (NestJS, 端口8009)"
        G[AuthModule] --> H[DeclarationsModule]
        H --> I[AttachmentsModule]
        H --> J[ProcessRecordsModule]
        H --> K[AuditModule]
        H --> L[BatchModule]
        H --> M[StatsModule]
    end
    subgraph "数据层 (SQLite)"
        N[(declarations)]
        O[(attachments)]
        P[(process_records)]
        Q[(audit_notes)]
        R[(exception_reasons)]
        S[(users)]
    end
    A --> G
    B --> H
    C --> H
    D --> L
    E --> K
    F --> M
    H --> N
    I --> O
    J --> P
    K --> Q
    H --> R
    G --> S
```

## 2. 技术说明

- 前端：React@18 + TailwindCSS@3 + Vite + Zustand + React Router
- 初始化工具：vite-init
- 后端：NestJS + better-sqlite3
- 数据库：SQLite（本地文件 data/database.sqlite）
- 端口：前端 3009，后端 8009
- CORS：白名单 http://localhost:3009

## 3. 路由定义

| 路由 | 用途 |
|------|------|
| /login | 角色登录页 |
| /declarations | 交易申报单列表 |
| /declarations/:id | 交易申报单详情 |
| /declarations/batch | 批量处理页 |
| /audit/:id | 审计轨迹页 |
| /stats | 统计面板 |

## 4. API 定义

### 4.1 认证

```
POST   /api/auth/login          { username, password } → { user, token }
GET    /api/auth/me             → { user }
```

### 4.2 交易申报单

```
GET    /api/declarations        ?status=&role=&overdue=&keyword= → Declaration[]
GET    /api/declarations/:id    → DeclarationDetail
POST   /api/declarations        { title, type, deadline, ... } → Declaration
PATCH  /api/declarations/:id/status  { status, assigneeId, reason, attachments[] } → Declaration
DELETE /api/declarations/:id    → { success }
```

### 4.3 批量处理

```
POST   /api/declarations/batch  { declarationIds[], action, reason? } → BatchResult[]
```

### 4.4 附件

```
POST   /api/attachments         { declarationId, file, type } → Attachment
GET    /api/attachments/:id     → File
DELETE /api/attachments/:id     → { success }
```

### 4.5 审计轨迹

```
GET    /api/audit/:declarationId → AuditRecord[]
```

### 4.6 统计

```
GET    /api/stats               → { byStatus, overdueCount, byRole }
```

### 4.7 TypeScript 类型定义

```typescript
type DeclarationStatus = 'pending' | 'transferred' | 'processing' | 'reviewed' | 'archived' | 'returned';

type OverdueLevel = 'normal' | 'approaching' | 'overdue';

type UserRole = 'customer_manager' | 'transaction_specialist' | 'risk_manager';

interface Declaration {
  id: string;
  serialNo: string;
  title: string;
  type: string;
  status: DeclarationStatus;
  overdueLevel: OverdueLevel;
  deadline: string;
  creatorId: string;
  creatorName: string;
  assigneeId: string | null;
  assigneeName: string | null;
  version: number;
  requiredAttachments: string[];
  hasAllAttachments: boolean;
  createdAt: string;
  updatedAt: string;
}

interface DeclarationDetail extends Declaration {
  attachments: Attachment[];
  processRecords: ProcessRecord[];
  auditNotes: AuditNote[];
  exceptionReasons: ExceptionReason[];
}

interface Attachment {
  id: string;
  declarationId: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  category: string;
  uploadedBy: string;
  uploadedAt: string;
}

interface ProcessRecord {
  id: string;
  declarationId: string;
  fromStatus: DeclarationStatus;
  toStatus: DeclarationStatus;
  operatorId: string;
  operatorName: string;
  operatorRole: UserRole;
  action: string;
  remark: string;
  createdAt: string;
}

interface AuditNote {
  id: string;
  declarationId: string;
  content: string;
  authorId: string;
  authorName: string;
  authorRole: UserRole;
  createdAt: string;
}

interface ExceptionReason {
  id: string;
  declarationId: string;
  reason: string;
  category: 'missing_attachment' | 'curve_check_failed' | 'timeout' | 'status_conflict' | 'other';
  recordedBy: string;
  recordedAt: string;
}

interface BatchResult {
  declarationId: string;
  serialNo: string;
  success: boolean;
  reason?: string;
}

interface User {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
}
```

## 5. 服务端架构图

```mermaid
graph LR
    "Controller" --> "Service"
    "Service" --> "Repository"
    "Repository" --> "SQLite"
    "Service" --> "Guard"
    "Guard" --> "角色+状态+版本校验"
    "Service" --> "AuditService"
    "AuditService" --> "审计记录写入"
```

## 6. 数据模型

### 6.1 数据模型定义

```mermaid
erDiagram
    users {
        string id PK
        string username
        string password
        string display_name
        string role
    }
    declarations {
        string id PK
        string serial_no
        string title
        string type
        string status
        string overdue_level
        string deadline
        string creator_id FK
        string assignee_id FK
        integer version
        string required_attachments
        datetime created_at
        datetime updated_at
    }
    attachments {
        string id PK
        string declaration_id FK
        string file_name
        string file_type
        integer file_size
        string category
        string uploaded_by FK
        datetime uploaded_at
    }
    process_records {
        string id PK
        string declaration_id FK
        string from_status
        string to_status
        string operator_id FK
        string action
        string remark
        datetime created_at
    }
    audit_notes {
        string id PK
        string declaration_id FK
        string content
        string author_id FK
        datetime created_at
    }
    exception_reasons {
        string id PK
        string declaration_id FK
        string reason
        string category
        string recorded_by FK
        datetime recorded_at
    }
    users ||--o{ declarations : "creates"
    users ||--o{ declarations : "assigned_to"
    declarations ||--o{ attachments : "has"
    declarations ||--o{ process_records : "has"
    declarations ||--o{ audit_notes : "has"
    declarations ||--o{ exception_reasons : "has"
```

### 6.2 数据定义语言

```sql
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  password TEXT NOT NULL,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('customer_manager', 'transaction_specialist', 'risk_manager'))
);

CREATE TABLE declarations (
  id TEXT PRIMARY KEY,
  serial_no TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','transferred','processing','reviewed','archived','returned')),
  overdue_level TEXT NOT NULL DEFAULT 'normal' CHECK(overdue_level IN ('normal','approaching','overdue')),
  deadline TEXT NOT NULL,
  creator_id TEXT NOT NULL REFERENCES users(id),
  assignee_id TEXT REFERENCES users(id),
  version INTEGER NOT NULL DEFAULT 1,
  required_attachments TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE attachments (
  id TEXT PRIMARY KEY,
  declaration_id TEXT NOT NULL REFERENCES declarations(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  file_type TEXT NOT NULL,
  file_size INTEGER NOT NULL DEFAULT 0,
  category TEXT NOT NULL,
  uploaded_by TEXT NOT NULL REFERENCES users(id),
  uploaded_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE process_records (
  id TEXT PRIMARY KEY,
  declaration_id TEXT NOT NULL REFERENCES declarations(id) ON DELETE CASCADE,
  from_status TEXT NOT NULL,
  to_status TEXT NOT NULL,
  operator_id TEXT NOT NULL REFERENCES users(id),
  action TEXT NOT NULL,
  remark TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE audit_notes (
  id TEXT PRIMARY KEY,
  declaration_id TEXT NOT NULL REFERENCES declarations(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  author_id TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE exception_reasons (
  id TEXT PRIMARY KEY,
  declaration_id TEXT NOT NULL REFERENCES declarations(id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  category TEXT NOT NULL CHECK(category IN ('missing_attachment','curve_check_failed','timeout','status_conflict','other')),
  recorded_by TEXT NOT NULL REFERENCES users(id),
  recorded_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_declarations_status ON declarations(status);
CREATE INDEX idx_declarations_creator ON declarations(creator_id);
CREATE INDEX idx_declarations_assignee ON declarations(assignee_id);
CREATE INDEX idx_declarations_overdue ON declarations(overdue_level);
CREATE INDEX idx_attachments_declaration ON attachments(declaration_id);
CREATE INDEX idx_process_records_declaration ON process_records(declaration_id);
CREATE INDEX idx_audit_notes_declaration ON audit_notes(declaration_id);
CREATE INDEX idx_exception_reasons_declaration ON exception_reasons(declaration_id);
```
