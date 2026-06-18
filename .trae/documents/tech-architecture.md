## 1. 架构设计

```mermaid
graph TB
    subgraph "前端 Nuxt 3 :3004"
        A["导游派单列表页"]
        B["派单详情页"]
        C["派单创建/编辑页"]
        D["统计概览页"]
    end
    subgraph "后端 Go+Chi :8004"
        E["API 路由层"]
        F["业务逻辑层"]
        G["数据访问层"]
    end
    subgraph "数据层"
        H["SQLite 本地文件"]
    end
    A --> E
    B --> E
    C --> E
    D --> E
    E --> F
    F --> G
    G --> H
```

## 2. 技术说明

- 前端：Nuxt 3 + TailwindCSS + Pinia
- 初始化工具：npx nuxi@latest init
- 后端：Go 1.21+ + Chi v5 路由
- 数据库：SQLite（项目内本地文件 data/guide_dispatch.db）
- 前端端口：3004，后端端口：8004
- CORS 白名单：http://localhost:3004
- API 基址：http://localhost:8004/api/v1

## 3. 路由定义

| 路由 | 用途 |
|------|------|
| / | 统计概览页，展示派单状态分布和到期分析 |
| /dispatch | 导游派单列表页，筛选、列表、批量操作 |
| /dispatch/create | 派单创建页，计调专员录入入口数据 |
| /dispatch/:id | 派单详情页，三段证据 Tab、状态流转、轨迹记录 |
| /dispatch/:id/edit | 派单编辑页，补正入口 |

## 4. API 定义

### 4.1 数据类型

```typescript
type DispatchStatus = "pending_correction" | "under_review" | "completed"

type ExpiryStatus = "normal" | "approaching" | "overdue"

type DispatchStage = "dispatch" | "confirmation" | "evaluation"

interface GuideDispatch {
  id: string
  group_no: string
  guide_name: string
  guide_phone: string
  route_name: string
  departure_date: string
  return_date: string
  tourist_count: number
  status: DispatchStatus
  expiry_status: ExpiryStatus
  due_date: string
  current_stage: DispatchStage
  created_by: string
  created_at: string
  updated_at: string
}

interface DispatchInfo {
  id: string
  dispatch_id: string
  guide_id_card: string
  guide_license_no: string
  dispatch_date: string
  dispatch_remark: string
  attachments: Attachment[]
}

interface ItineraryConfirmation {
  id: string
  dispatch_id: string
  confirmation_date: string
  confirmed_by: string
  confirmation_remark: string
  is_confirmed: boolean
  attachments: Attachment[]
}

interface PostEvaluation {
  id: string
  dispatch_id: string
  evaluation_score: number
  evaluation_content: string
  evaluator: string
  evaluation_date: string
  attachments: Attachment[]
}

interface Attachment {
  id: string
  dispatch_id: string
  file_name: string
  file_path: string
  file_size: number
  uploaded_by: string
  uploaded_at: string
}

interface AuditTrail {
  id: string
  dispatch_id: string
  operator: string
  operator_role: string
  action: string
  detail: string
  created_at: string
}

interface User {
  id: string
  username: string
  password_hash: string
  display_name: string
  role: "ops_specialist" | "guide_supervisor" | "ops_manager"
}
```

### 4.2 API 端点

| 方法 | 路径 | 用途 |
|------|------|------|
| POST | /api/v1/auth/login | 用户登录 |
| GET | /api/v1/dispatches | 获取派单列表（支持筛选参数） |
| GET | /api/v1/dispatches/:id | 获取派单详情（含三段证据） |
| POST | /api/v1/dispatches | 创建派单 |
| PUT | /api/v1/dispatches/:id | 更新派单（补正） |
| POST | /api/v1/dispatches/:id/submit | 提交派单（待补正→复核中） |
| POST | /api/v1/dispatches/:id/review | 复核操作（导游主管复核） |
| POST | /api/v1/dispatches/:id/confirm | 确认操作（运营负责人确认） |
| POST | /api/v1/dispatches/:id/return | 退回补正 |
| POST | /api/v1/dispatches/batch-submit | 批量提交 |
| POST | /api/v1/dispatches/batch-return | 批量退回 |
| GET | /api/v1/dispatches/stats | 获取统计数据 |
| POST | /api/v1/dispatches/:id/attachments | 上传附件 |
| GET | /api/v1/dispatches/:id/trails | 获取操作轨迹 |
| GET | /api/v1/users/me | 获取当前用户信息 |

### 4.3 请求/响应

**POST /api/v1/dispatches 请求体**
```json
{
  "group_no": "TG202406001",
  "guide_name": "张导",
  "guide_phone": "13800138001",
  "route_name": "张家界三日游",
  "departure_date": "2024-06-28",
  "return_date": "2024-06-30",
  "tourist_count": 25,
  "due_date": "2024-06-25",
  "guide_id_card": "430102199001011234",
  "guide_license_no": "GL-2024-001",
  "dispatch_remark": "请携带讲解设备"
}
```

**POST /api/v1/dispatches/:id/review 请求体**
```json
{
  "is_confirmed": true,
  "confirmation_remark": "行程确认无误"
}
```

**POST /api/v1/dispatches/batch-submit 请求体**
```json
{
  "ids": ["id1", "id2", "id3"]
}
```

**POST /api/v1/dispatches/batch-submit 响应体**
```json
{
  "results": [
    {"id": "id1", "success": true},
    {"id": "id2", "success": false, "reason": "状态冲突：当前状态非待补正"},
    {"id": "id3", "success": false, "reason": "缺少必填字段：导游身份证号"}
  ]
}
```

## 5. 服务端架构图

```mermaid
graph LR
    A["Chi Router"] --> B["Auth Middleware"]
    B --> C["Role Middleware"]
    C --> D["Dispatch Handler"]
    C --> E["Stats Handler"]
    C --> F["Attachment Handler"]
    D --> G["Dispatch Service"]
    E --> G
    F --> G
    G --> H["Repository"]
    H --> I["SQLite"]
```

## 6. 数据模型

### 6.1 数据模型定义

```mermaid
erDiagram
    "users" {
        string id PK
        string username
        string password_hash
        string display_name
        string role
    }
    "guide_dispatches" {
        string id PK
        string group_no
        string guide_name
        string guide_phone
        string route_name
        string departure_date
        string return_date
        int tourist_count
        string status
        string expiry_status
        string due_date
        string current_stage
        string created_by FK
        string created_at
        string updated_at
    }
    "dispatch_infos" {
        string id PK
        string dispatch_id FK
        string guide_id_card
        string guide_license_no
        string dispatch_date
        string dispatch_remark
    }
    "itinerary_confirmations" {
        string id PK
        string dispatch_id FK
        string confirmation_date
        string confirmed_by FK
        string confirmation_remark
        boolean is_confirmed
    }
    "post_evaluations" {
        string id PK
        string dispatch_id FK
        int evaluation_score
        string evaluation_content
        string evaluator FK
        string evaluation_date
    }
    "attachments" {
        string id PK
        string dispatch_id FK
        string file_name
        string file_path
        int file_size
        string uploaded_by FK
        string uploaded_at
    }
    "audit_trails" {
        string id PK
        string dispatch_id FK
        string operator FK
        string operator_role
        string action
        string detail
        string created_at
    }
    "guide_dispatches" ||--o{ "dispatch_infos" : has
    "guide_dispatches" ||--o{ "itinerary_confirmations" : has
    "guide_dispatches" ||--o{ "post_evaluations" : has
    "guide_dispatches" ||--o{ "attachments" : has
    "guide_dispatches" ||--o{ "audit_trails" : has
    "users" ||--o{ "guide_dispatches" : creates
    "users" ||--o{ "itinerary_confirmations" : confirms
    "users" ||--o{ "post_evaluations" : evaluates
```

### 6.2 数据定义语言

```sql
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    display_name TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('ops_specialist', 'guide_supervisor', 'ops_manager'))
);

CREATE TABLE IF NOT EXISTS guide_dispatches (
    id TEXT PRIMARY KEY,
    group_no TEXT NOT NULL,
    guide_name TEXT NOT NULL,
    guide_phone TEXT NOT NULL,
    route_name TEXT NOT NULL,
    departure_date TEXT NOT NULL,
    return_date TEXT NOT NULL,
    tourist_count INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'pending_correction' CHECK(status IN ('pending_correction', 'under_review', 'completed')),
    expiry_status TEXT NOT NULL DEFAULT 'normal' CHECK(expiry_status IN ('normal', 'approaching', 'overdue')),
    due_date TEXT NOT NULL,
    current_stage TEXT NOT NULL DEFAULT 'dispatch' CHECK(current_stage IN ('dispatch', 'confirmation', 'evaluation')),
    created_by TEXT NOT NULL REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS dispatch_infos (
    id TEXT PRIMARY KEY,
    dispatch_id TEXT NOT NULL REFERENCES guide_dispatches(id) ON DELETE CASCADE,
    guide_id_card TEXT NOT NULL DEFAULT '',
    guide_license_no TEXT NOT NULL DEFAULT '',
    dispatch_date TEXT NOT NULL DEFAULT '',
    dispatch_remark TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS itinerary_confirmations (
    id TEXT PRIMARY KEY,
    dispatch_id TEXT NOT NULL REFERENCES guide_dispatches(id) ON DELETE CASCADE,
    confirmation_date TEXT NOT NULL DEFAULT '',
    confirmed_by TEXT NOT NULL REFERENCES users(id),
    confirmation_remark TEXT NOT NULL DEFAULT '',
    is_confirmed INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS post_evaluations (
    id TEXT PRIMARY KEY,
    dispatch_id TEXT NOT NULL REFERENCES guide_dispatches(id) ON DELETE CASCADE,
    evaluation_score INTEGER NOT NULL DEFAULT 0,
    evaluation_content TEXT NOT NULL DEFAULT '',
    evaluator TEXT NOT NULL REFERENCES users(id),
    evaluation_date TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS attachments (
    id TEXT PRIMARY KEY,
    dispatch_id TEXT NOT NULL REFERENCES guide_dispatches(id) ON DELETE CASCADE,
    file_name TEXT NOT NULL,
    file_path TEXT NOT NULL,
    file_size INTEGER NOT NULL DEFAULT 0,
    uploaded_by TEXT NOT NULL REFERENCES users(id),
    uploaded_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS audit_trails (
    id TEXT PRIMARY KEY,
    dispatch_id TEXT NOT NULL REFERENCES guide_dispatches(id) ON DELETE CASCADE,
    operator TEXT NOT NULL,
    operator_role TEXT NOT NULL,
    action TEXT NOT NULL,
    detail TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_dispatches_status ON guide_dispatches(status);
CREATE INDEX IF NOT EXISTS idx_dispatches_expiry ON guide_dispatches(expiry_status);
CREATE INDEX IF NOT EXISTS idx_dispatches_created_by ON guide_dispatches(created_by);
CREATE INDEX IF NOT EXISTS idx_dispatches_due_date ON guide_dispatches(due_date);
CREATE INDEX IF NOT EXISTS idx_trails_dispatch_id ON audit_trails(dispatch_id);
CREATE INDEX IF NOT EXISTS idx_attachments_dispatch_id ON attachments(dispatch_id);
```
