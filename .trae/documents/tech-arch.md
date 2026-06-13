## 1. 架构设计

```mermaid
graph TB
    subgraph "前端 SvelteKit :3101"
        A[列表页] --> B[详情页]
        A --> C[批量导入结果页]
        A --> D[审计轨迹页]
        E[角色切换组件]
    end
    subgraph "后端 NestJS :8101"
        F[进度报告Controller]
        G[批量导入Controller]
        H[审计日志Controller]
        I[进度报告Service]
        J[批量导入Service]
        K[审计日志Service]
        L[权限守卫Guard]
        M[状态校验Interceptor]
    end
    subgraph "数据层 SQLite"
        N[(progress_reports)]
        O[(attachments)]
        P[(processing_records)]
        Q[(audit_logs)]
        R[(import_batches)]
    end
    A --> F
    B --> F
    C --> G
    D --> H
    F --> L
    F --> M
    F --> I
    G --> J
    H --> K
    I --> N
    I --> O
    I --> P
    J --> R
    J --> N
    K --> Q
```

## 2. 技术说明

- **前端**：SvelteKit + TailwindCSS + Vite，端口 3101
- **后端**：NestJS + TypeScript，端口 8101，ESM 模块格式
- **数据库**：SQLite（better-sqlite3），本地运行
- **通信**：REST API，前端通过 `/api` 前缀代理到后端
- **CORS**：白名单 `http://localhost:3101`

## 3. 路由定义

| 路由 | 用途 |
|------|------|
| `/` | 进度报告列表页（首页） |
| `/reports/[id]` | 进度报告详情页 |
| `/batch/[batchId]` | 批量导入结果页 |
| `/audit` | 审计轨迹页 |

## 4. API 定义

### 4.1 进度报告 API

```typescript
interface ProgressReport {
  id: string;
  reportNo: string;
  title: string;
  module: 'weekly' | 'deviation' | 'owner';
  status: 'draft' | 'pending_review' | 'pending_approval' | 'approved' | 'returned';
  currentHandlerId: string;
  currentHandlerRole: 'registrar' | 'reviewer' | 'approver';
  creatorId: string;
  version: number;
  importBatchId: string | null;
  importSource: string | null;
  offlineLedgerNo: string | null;
  content: ReportContent;
  createdAt: string;
  updatedAt: string;
}

interface ReportContent {
  weekly?: {
    reportingPeriod: string;
    progressSummary: string;
    completedItems: string;
    nextWeekPlan: string;
    issues: string;
  };
  deviation?: {
    plannedProgress: number;
    actualProgress: number;
    deviationRate: number;
    deviationReason: string;
    correctiveAction: string;
  };
  owner?: {
    milestoneAchieved: string[];
    riskWarnings: string[];
    overallAssessment: string;
    ownerComments: string;
  };
}

interface ProcessingRecord {
  id: string;
  reportId: string;
  action: 'submit' | 'approve_review' | 'approve_final' | 'return' | 'correct';
  fromStatus: string;
  toStatus: string;
  operatorId: string;
  operatorRole: string;
  comment: string;
  processedAt: string;
}

interface AuditLog {
  id: string;
  reportId: string;
  action: string;
  operatorId: string;
  operatorRole: string;
  beforeStatus: string;
  afterStatus: string;
  detail: string;
  failureReason: string | null;
  createdAt: string;
}

interface ImportBatch {
  id: string;
  batchNo: string;
  importSource: string;
  totalCount: number;
  successCount: number;
  failCount: number;
  importedAt: string;
  results: ImportResult[];
}

interface ImportResult {
  rowNo: number;
  reportNo: string;
  success: boolean;
  reason: string | null;
  reportId: string | null;
}
```

### 4.2 API 端点

| 方法 | 路径 | 描述 | 权限 |
|------|------|------|------|
| GET | `/api/reports` | 获取进度报告列表（支持筛选） | 全角色 |
| GET | `/api/reports/:id` | 获取进度报告详情 | 全角色 |
| POST | `/api/reports` | 创建进度报告 | registrar |
| PUT | `/api/reports/:id` | 更新草稿报告 | registrar |
| POST | `/api/reports/:id/submit` | 提交报告（草稿→待审核） | registrar |
| POST | `/api/reports/:id/review` | 审核报告（待审核→待复核） | reviewer |
| POST | `/api/reports/:id/approve` | 复核归档（待复核→已归档） | approver |
| POST | `/api/reports/:id/return` | 退回报告 | reviewer/approver |
| POST | `/api/reports/:id/correct` | 补正提交（已退回→待审核） | registrar |
| POST | `/api/reports/batch` | 批量导入进度报告 | registrar |
| GET | `/api/batch/:batchId` | 获取批量导入结果 | 全角色 |
| GET | `/api/audit` | 获取审计日志 | 全角色 |
| GET | `/api/audit/:reportId` | 获取单份报告审计日志 | 全角色 |
| GET | `/api/export` | 导出当前筛选结果 | 全角色 |

### 4.3 校验规则接口层

每个状态变更请求需校验：

```typescript
interface ValidationRequest {
  reportId: string;
  action: string;
  currentUserId: string;
  currentUserRole: string;
  expectedStatus: string;
  version: number;
}

interface ValidationResult {
  valid: boolean;
  errors: string[];
}
```

校验项：
1. `currentUserRole` 必须匹配该 `action` 允许的角色
2. `currentUserId` 必须匹配报告的 `currentHandlerId`
3. 报告当前状态必须等于 `expectedStatus`
4. 请求中的 `version` 必须等于报告当前 `version`（乐观锁）
5. 必填字段和附件必须完整
6. 同一报告在处理中不可重复提交（基于处理锁）

## 5. 服务器架构图

```mermaid
graph LR
    A[Controller] --> B[Guard-角色校验]
    B --> C[Interceptor-状态校验]
    C --> D[Service-业务逻辑]
    D --> E[Repository-数据访问]
    E --> F[(SQLite)]
```

## 6. 数据模型

### 6.1 数据模型定义

```mermaid
erDiagram
    "progress_reports" {
        string id PK
        string reportNo
        string title
        string module
        string status
        string currentHandlerId FK
        string currentHandlerRole
        string creatorId FK
        number version
        string importBatchId FK
        string importSource
        string offlineLedgerNo
        text content
        datetime createdAt
        datetime updatedAt
    }
    "users" {
        string id PK
        string name
        string role
    }
    "attachments" {
        string id PK
        string reportId FK
        string fileName
        string fileType
        number fileSize
        text content
        datetime uploadedAt
    }
    "processing_records" {
        string id PK
        string reportId FK
        string action
        string fromStatus
        string toStatus
        string operatorId FK
        string operatorRole
        text comment
        datetime processedAt
    }
    "audit_logs" {
        string id PK
        string reportId FK
        string action
        string operatorId FK
        string operatorRole
        string beforeStatus
        string afterStatus
        text detail
        text failureReason
        datetime createdAt
    }
    "import_batches" {
        string id PK
        string batchNo
        string importSource
        number totalCount
        number successCount
        number failCount
        datetime importedAt
    }
    "import_results" {
        string id PK
        string batchId FK
        number rowNo
        string reportNo
        boolean success
        text reason
        string reportId FK
    }
    "progress_reports" ||--o{ "attachments" : "has"
    "progress_reports" ||--o{ "processing_records" : "has"
    "progress_reports" ||--o{ "audit_logs" : "has"
    "users" ||--o{ "progress_reports" : "creates"
    "import_batches" ||--o{ "import_results" : "contains"
    "import_batches" ||--o{ "progress_reports" : "imports"
```

### 6.2 数据定义语言

```sql
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('registrar', 'reviewer', 'approver'))
);

CREATE TABLE progress_reports (
  id TEXT PRIMARY KEY,
  reportNo TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  module TEXT NOT NULL CHECK(module IN ('weekly', 'deviation', 'owner')),
  status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft', 'pending_review', 'pending_approval', 'approved', 'returned')),
  currentHandlerId TEXT NOT NULL REFERENCES users(id),
  currentHandlerRole TEXT NOT NULL,
  creatorId TEXT NOT NULL REFERENCES users(id),
  version INTEGER NOT NULL DEFAULT 1,
  importBatchId TEXT REFERENCES import_batches(id),
  importSource TEXT,
  offlineLedgerNo TEXT,
  content TEXT NOT NULL DEFAULT '{}',
  createdAt TEXT NOT NULL DEFAULT (datetime('now')),
  updatedAt TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE attachments (
  id TEXT PRIMARY KEY,
  reportId TEXT NOT NULL REFERENCES progress_reports(id) ON DELETE CASCADE,
  fileName TEXT NOT NULL,
  fileType TEXT NOT NULL,
  fileSize INTEGER NOT NULL DEFAULT 0,
  content TEXT,
  uploadedAt TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE processing_records (
  id TEXT PRIMARY KEY,
  reportId TEXT NOT NULL REFERENCES progress_reports(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  fromStatus TEXT NOT NULL,
  toStatus TEXT NOT NULL,
  operatorId TEXT NOT NULL REFERENCES users(id),
  operatorRole TEXT NOT NULL,
  comment TEXT,
  processedAt TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE audit_logs (
  id TEXT PRIMARY KEY,
  reportId TEXT REFERENCES progress_reports(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  operatorId TEXT NOT NULL REFERENCES users(id),
  operatorRole TEXT NOT NULL,
  beforeStatus TEXT,
  afterStatus TEXT,
  detail TEXT,
  failureReason TEXT,
  createdAt TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE import_batches (
  id TEXT PRIMARY KEY,
  batchNo TEXT NOT NULL UNIQUE,
  importSource TEXT NOT NULL,
  totalCount INTEGER NOT NULL DEFAULT 0,
  successCount INTEGER NOT NULL DEFAULT 0,
  failCount INTEGER NOT NULL DEFAULT 0,
  importedAt TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE import_results (
  id TEXT PRIMARY KEY,
  batchId TEXT NOT NULL REFERENCES import_batches(id) ON DELETE CASCADE,
  rowNo INTEGER NOT NULL,
  reportNo TEXT NOT NULL,
  success INTEGER NOT NULL DEFAULT 0,
  reason TEXT,
  reportId TEXT REFERENCES progress_reports(id)
);

CREATE INDEX idx_reports_status ON progress_reports(status);
CREATE INDEX idx_reports_module ON progress_reports(module);
CREATE INDEX idx_reports_handler ON progress_reports(currentHandlerId);
CREATE INDEX idx_reports_creator ON progress_reports(creatorId);
CREATE INDEX idx_audit_report ON audit_logs(reportId);
CREATE INDEX idx_audit_created ON audit_logs(createdAt);
CREATE INDEX idx_processing_report ON processing_records(reportId);
CREATE INDEX idx_import_batch ON import_results(batchId);
```

### 6.3 初始数据

```sql
INSERT INTO users (id, name, role) VALUES
  ('u1', '张监理（进度登记员）', 'registrar'),
  ('u2', '李主管（进度审核主管）', 'reviewer'),
  ('u3', '王总监（复核负责人）', 'approver');
```
