## 1. 架构设计

```mermaid
graph TB
    subgraph "前端 SvelteKit :3104"
        A[页面路由] --> B[角色工作台]
        A --> C[核查单列表]
        A --> D[核查单详情]
        A --> E[批量处理]
        A --> F[离线台账]
        B --> G[Svelte Store 状态管理]
        C --> G
        D --> G
        E --> G
        F --> G
        G --> H[API Client]
    end
    subgraph "后端 NestJS :8104"
        I[Controller 层] --> J[Service 层]
        J --> K[Guard - 角色校验]
        J --> L[Interceptor - 审计日志]
        J --> M[Validation Pipe]
        K --> N[SQLite Repository]
        L --> N
    end
    H -->|"HTTP :8104/api"| I
    N --> O[(SQLite 数据库)]
```

## 2. 技术说明

- **前端**：SvelteKit + TypeScript + TailwindCSS + lucide-svelte
- **后端**：NestJS + TypeScript + better-sqlite3（同步驱动，无需异步ORM）
- **数据库**：SQLite（文件存储，seed 脚本初始化）
- **前后端通信**：RESTful API，前端通过 `+page.server.ts` 的 `fetch` 调用后端
- **端口约定**：前端 3104，后端 8104，CORS 白名单 `http://localhost:3104`

## 3. 路由定义

| 路由 | 用途 |
|------|------|
| `/` | 工作台首页（按角色展示待办） |
| `/checks` | 核查单列表页（分组筛选） |
| `/checks/[id]` | 核查单详情页（办理操作） |
| `/batch` | 批量处理页 |
| `/ledger` | 离线台账管理页 |

## 4. API 定义

### 4.1 认证与角色

```
POST   /api/auth/login          { username, password } → { token, user: { id, role, name } }
GET    /api/auth/me             → { id, role, name }
```

### 4.2 交易核查单

```
GET    /api/checks              ?status=...&role=...&page=...&size=... → { data: Check[], total, groups }
GET    /api/checks/:id          → CheckDetail
POST   /api/checks              { abnormalTradeId, ... } → Check
PATCH  /api/checks/:id/submit   { evidence, attachments } → Check  （理财顾问提交）
PATCH  /api/checks/:id/review   { opinion, passed, attachments } → Check （合规专员复核）
PATCH  /api/checks/:id/confirm  { opinion, passed, attachments } → Check （营业部经理确认）
PATCH  /api/checks/:id/return   { reason } → Check （退回补正）
```

### 4.3 批量操作

```
POST   /api/batch/submit        { checkIds: string[] } → BatchResult
POST   /api/batch/review        { checkIds: string[], opinion, passed } → BatchResult
POST   /api/batch/confirm       { checkIds: string[], opinion, passed } → BatchResult
```

### 4.4 附件

```
POST   /api/attachments         { file, checkId, type } → Attachment
DELETE /api/attachments/:id     → void
```

### 4.5 离线台账

```
POST   /api/ledger/import       { file } → { batchNo, imported, conflicts, differences }
GET    /api/ledger/batches      → LedgerBatch[]
GET    /api/ledger/batches/:id  → LedgerBatchDetail
POST   /api/ledger/backfill     { batchNo, records[] } → BatchResult
```

### 4.6 审计与处理记录

```
GET    /api/checks/:id/records  → ProcessingRecord[]
GET    /api/audit               ?checkId=...&page=... → AuditLog[]
```

### 4.7 TypeScript 类型定义

```typescript
type Role = 'advisor' | 'compliance' | 'manager'

type CheckStatus = 'pending_correction' | 'under_review' | 'completed'

interface Check {
  id: string
  abnormalTradeId: string
  abnormalType: string
  customerName: string
  customerCode: string
  tradeDetail: string
  tradeTime: string
  abnormalAmount: number
  status: CheckStatus
  currentHandler: string
  currentHandlerRole: Role
  version: number
  deadline: string
  createdAt: string
  updatedAt: string
}

interface CheckDetail extends Check {
  registrationForm: RegistrationForm | null
  reviewForm: ReviewForm | null
  confirmForm: ConfirmForm | null
  attachments: Attachment[]
  records: ProcessingRecord[]
  abnormalReasons: AbnormalReason[]
}

interface RegistrationForm {
  checkConclusion: string
  supplementaryMaterials: string
  submittedAt: string | null
  submittedBy: string | null
}

interface ReviewForm {
  reviewOpinion: string
  passed: boolean | null
  reviewedAt: string | null
  reviewedBy: string | null
}

interface ConfirmForm {
  confirmOpinion: string
  passed: boolean | null
  confirmedAt: string | null
  confirmedBy: string | null
}

interface Attachment {
  id: string
  checkId: string
  fileName: string
  fileType: string
  fileSize: number
  category: 'abnormal_material' | 'registration_evidence' | 'review_evidence' | 'confirm_evidence'
  uploadedBy: string
  uploadedAt: string
}

interface ProcessingRecord {
  id: string
  checkId: string
  action: 'create' | 'submit' | 'review_pass' | 'review_reject' | 'confirm_pass' | 'confirm_reject' | 'return' | 'abnormal_stop'
  operator: string
  operatorRole: Role
  remark: string
  createdAt: string
}

interface AbnormalReason {
  id: string
  checkId: string
  reason: string
  category: 'missing_material' | 'timeout' | 'missing_evidence' | 'status_conflict' | 'version_conflict'
  createdAt: string
}

interface BatchResult {
  total: number
  succeeded: number
  failed: number
  results: Array<{
    checkId: string
    success: boolean
    reason?: string
  }>
}

interface LedgerBatch {
  id: string
  batchNo: string
  source: string
  importedAt: string
  recordCount: number
  conflictCount: number
  differenceCount: number
}

interface LedgerBatchDetail extends LedgerBatch {
  differences: Array<{
    field: string
    onlineValue: string
    offlineValue: string
  }>
  conflicts: Array<{
    type: 'duplicate_backfill' | 'online_offline_conflict' | 'overwrite_request'
    description: string
    checkId: string
  }>
}
```

## 5. 服务端架构图

```mermaid
graph LR
    C[CheckController] --> S[CheckService]
    C2[BatchController] --> BS[BatchService]
    C3[LedgerController] --> LS[LedgerService]
    C4[AuthController] --> AS[AuthService]
    S --> R[CheckRepository]
    BS --> R
    LS --> LR[LedgerRepository]
    AS --> UR[UserRepository]
    R --> DB[(SQLite)]
    LR --> DB
    UR --> DB
```

## 6. 数据模型

### 6.1 数据模型定义

```mermaid
erDiagram
    "User" ||--o{ "ProcessingRecord" : "creates"
    "User" ||--o{ "Attachment" : "uploads"
    "Check" ||--o{ "Attachment" : "has"
    "Check" ||--o{ "ProcessingRecord" : "has"
    "Check" ||--o{ "AbnormalReason" : "has"
    "Check" ||--o{ "LedgerMapping" : "maps"
    "LedgerBatch" ||--o{ "LedgerMapping" : "contains"
    
    User {
        string id PK
        string username
        string password
        string name
        string role
    }
    
    Check {
        string id PK
        string abnormal_trade_id
        string abnormal_type
        string customer_name
        string customer_code
        string trade_detail
        string trade_time
        real abnormal_amount
        string status
        string current_handler_id
        string current_handler_role
        integer version
        string deadline
        string check_conclusion
        string supplementary_materials
        string submitted_at
        string submitted_by
        string review_opinion
        integer review_passed
        string reviewed_at
        string reviewed_by
        string confirm_opinion
        integer confirm_passed
        string confirmed_at
        string confirmed_by
        string created_at
        string updated_at
    }
    
    Attachment {
        string id PK
        string check_id FK
        string file_name
        string file_type
        integer file_size
        string file_path
        string category
        string uploaded_by
        string uploaded_at
    }
    
    ProcessingRecord {
        string id PK
        string check_id FK
        string action
        string operator_id
        string operator_role
        string remark
        string created_at
    }
    
    AbnormalReason {
        string id PK
        string check_id FK
        string reason
        string category
        string created_at
    }
    
    LedgerBatch {
        string id PK
        string batch_no
        string source
        string imported_at
        integer record_count
        integer conflict_count
        integer difference_count
    }
    
    LedgerMapping {
        string id PK
        string check_id FK
        string batch_id FK
        string offline_data
        string difference_note
    }
```

### 6.2 数据定义语言

```sql
CREATE TABLE user (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    password TEXT NOT NULL,
    name TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('advisor', 'compliance', 'manager'))
);

CREATE TABLE check (
    id TEXT PRIMARY KEY,
    abnormal_trade_id TEXT NOT NULL,
    abnormal_type TEXT NOT NULL,
    customer_name TEXT NOT NULL,
    customer_code TEXT NOT NULL,
    trade_detail TEXT NOT NULL,
    trade_time TEXT NOT NULL,
    abnormal_amount REAL NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending_correction' CHECK(status IN ('pending_correction', 'under_review', 'completed')),
    current_handler_id TEXT NOT NULL,
    current_handler_role TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    deadline TEXT NOT NULL,
    check_conclusion TEXT,
    supplementary_materials TEXT,
    submitted_at TEXT,
    submitted_by TEXT,
    review_opinion TEXT,
    review_passed INTEGER,
    reviewed_at TEXT,
    reviewed_by TEXT,
    confirm_opinion TEXT,
    confirm_passed INTEGER,
    confirmed_at TEXT,
    confirmed_by TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE attachment (
    id TEXT PRIMARY KEY,
    check_id TEXT NOT NULL,
    file_name TEXT NOT NULL,
    file_type TEXT NOT NULL,
    file_size INTEGER NOT NULL,
    file_path TEXT NOT NULL,
    category TEXT NOT NULL CHECK(category IN ('abnormal_material', 'registration_evidence', 'review_evidence', 'confirm_evidence')),
    uploaded_by TEXT NOT NULL,
    uploaded_at TEXT NOT NULL,
    FOREIGN KEY (check_id) REFERENCES check(id) ON DELETE CASCADE
);

CREATE TABLE processing_record (
    id TEXT PRIMARY KEY,
    check_id TEXT NOT NULL,
    action TEXT NOT NULL CHECK(action IN ('create', 'submit', 'review_pass', 'review_reject', 'confirm_pass', 'confirm_reject', 'return', 'abnormal_stop')),
    operator_id TEXT NOT NULL,
    operator_role TEXT NOT NULL,
    remark TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (check_id) REFERENCES check(id) ON DELETE CASCADE
);

CREATE TABLE abnormal_reason (
    id TEXT PRIMARY KEY,
    check_id TEXT NOT NULL,
    reason TEXT NOT NULL,
    category TEXT NOT NULL CHECK(category IN ('missing_material', 'timeout', 'missing_evidence', 'status_conflict', 'version_conflict')),
    created_at TEXT NOT NULL,
    FOREIGN KEY (check_id) REFERENCES check(id) ON DELETE CASCADE
);

CREATE TABLE ledger_batch (
    id TEXT PRIMARY KEY,
    batch_no TEXT NOT NULL UNIQUE,
    source TEXT NOT NULL,
    imported_at TEXT NOT NULL,
    record_count INTEGER NOT NULL,
    conflict_count INTEGER NOT NULL DEFAULT 0,
    difference_count INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE ledger_mapping (
    id TEXT PRIMARY KEY,
    check_id TEXT NOT NULL,
    batch_id TEXT NOT NULL,
    offline_data TEXT NOT NULL,
    difference_note TEXT,
    FOREIGN KEY (check_id) REFERENCES check(id) ON DELETE CASCADE,
    FOREIGN KEY (batch_id) REFERENCES ledger_batch(id) ON DELETE CASCADE
);

CREATE INDEX idx_check_status ON check(status);
CREATE INDEX idx_check_handler ON check(current_handler_id);
CREATE INDEX idx_check_abnormal_trade ON check(abnormal_trade_id);
CREATE INDEX idx_attachment_check ON attachment(check_id);
CREATE INDEX idx_record_check ON processing_record(check_id);
CREATE INDEX idx_reason_check ON abnormal_reason(check_id);
CREATE INDEX idx_mapping_batch ON ledger_mapping(batch_id);
```

### 6.3 种子数据

**用户账号：**

| 用户名 | 密码 | 角色 | 姓名 |
|--------|------|------|------|
| advisor1 | demo123 | advisor | 张理财 |
| advisor2 | demo123 | advisor | 李理财 |
| compliance1 | demo123 | compliance | 王合规 |
| manager1 | demo123 | manager | 赵经理 |

**核查单种子：**

1. **正常流转** - `CHK-001`：状态 pending_correction，所有材料齐全，可正常走完全流程
2. **缺材料** - `CHK-002`：状态 pending_correction，缺少异常交易材料附件，提交时应被拦截
3. **超时/逾期** - `CHK-003`：状态 under_review，deadline 已过，复核时应标记逾期
4. **退回补正/状态冲突** - `CHK-004`：状态 pending_correction，version=2（已被退回过一次），模拟再次提交时的版本冲突
5. **已办结** - `CHK-005`：状态 completed，提供已完成的参考案例
6. **复核中** - `CHK-006`：状态 under_review，合规专员可正常复核
7. **批量演示1** - `CHK-007`：正常可提交
8. **批量演示2** - `CHK-008`：缺材料，批量提交时应失败
9. **批量演示3** - `CHK-009`：状态冲突，批量提交时应失败
10. **批量演示4** - `CHK-010`：正常可提交
