## 1. 架构设计

```mermaid
graph TB
    subgraph "前端 - Qwik City (端口 3002)"
        A["Qwik City SSR/SPA"] --> B["页面组件"]
        A --> C["状态管理 (Zustand)"]
        B --> D["登录页"]
        B --> E["仪表盘"]
        B --> F["安全整改单列表"]
        B --> G["安全整改单详情"]
    end

    subgraph "后端 - Hono (端口 8002)"
        H["Hono 路由"] --> I["中间件层"]
        I --> J["角色鉴权中间件"]
        I --> K["CORS 中间件"]
        H --> L["控制器层"]
        L --> M["安全整改单控制器"]
        L --> N["操作记录控制器"]
        L --> O["认证控制器"]
        L --> P["批量操作控制器"]
        H --> Q["服务层"]
        Q --> R["安全整改单服务"]
        Q --> S["预警计算服务"]
        Q --> T["批量处理服务"]
    end

    subgraph "数据层 - SQLite"
        U["rectification_orders"] --> V["安全整改单表"]
        W["operation_logs"] --> X["操作记录表"]
        Y["audit_trails"] --> Z["审计追踪表"]
        AA["users"] --> AB["用户表"]
    end

    A -->|"HTTP API"| H
    Q --> U
    Q --> W
    Q --> Y
    Q --> AA
```

## 2. 技术说明

- **前端**：Qwik City + TypeScript + Tailwind CSS，构建工具 Vite
- **后端**：Hono + Node.js + TypeScript，ESM 模块格式
- **数据库**：SQLite（better-sqlite3），本地文件存储
- **状态管理**：Zustand
- **图标库**：Lucide React（兼容 Qwik 的 lucide-qwik 或内联 SVG）
- **端口配置**：前端 3002，后端 8002
- **CORS**：后端 8002 统一配置，允许前端 3002 跨域

## 3. 路由定义

### 前端路由（Qwik City）

| 路由 | 用途 |
|------|------|
| /login | 登录页，角色选择与密码验证 |
| /dashboard | 仪表盘，统计概览与到期预警 |
| /orders | 安全整改单列表，筛选/搜索/批量操作 |
| /orders/[id] | 安全整改单详情，三功能面板+操作记录 |

### 后端路由（Hono）

| 路由 | 方法 | 用途 |
|------|------|------|
| /api/auth/login | POST | 登录认证，返回角色信息 |
| /api/auth/me | GET | 获取当前用户信息及角色 |
| /api/orders | GET | 获取安全整改单列表（支持筛选/分页） |
| /api/orders | POST | 创建安全整改单 |
| /api/orders/:id | GET | 获取安全整改单详情 |
| /api/orders/:id/correct | PUT | 登记员补正（修改证据/异常原因） |
| /api/orders/:id/process | PUT | 审核主管办理（推进状态） |
| /api/orders/:id/review | PUT | 复核负责人归档（复核确认） |
| /api/orders/:id/inspect | PUT | 复查销项操作 |
| /api/orders/:id/confirm | PUT | 业主确认操作 |
| /api/orders/batch | POST | 批量操作（按单据返回结果） |
| /api/orders/:id/logs | GET | 获取安全整改单操作记录 |
| /api/dashboard/stats | GET | 仪表盘统计数据 |
| /api/dashboard/warnings | GET | 到期预警数据 |

## 4. API 定义

### 通用响应格式

```typescript
interface ApiResponse<T> {
  success: boolean;
  data: T;
  message: string;
  currentRole: string;
}

interface BatchResult {
  orderId: string;
  success: boolean;
  reason?: string;
}

interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}
```

### 安全整改单

```typescript
interface RectificationOrder {
  id: string;
  orderNo: string;
  projectName: string;
  hazardDescription: string;
  status: "pending" | "inspecting" | "completed" | "failed" | "archived";
  dueDate: string;
  assigneeId: string;
  assigneeName: string;
  evidence: string[];
  correctionNote: string;
  exceptionReason: string;
  version: number;
  createdAt: string;
  updatedAt: string;
}

type OrderStatus = "pending" | "inspecting" | "completed" | "failed" | "archived";

type WarningLevel = "normal" | "approaching" | "overdue";
```

### 操作记录

```typescript
interface OperationLog {
  id: string;
  orderId: string;
  operatorId: string;
  operatorName: string;
  operatorRole: string;
  action: string;
  fromStatus: OrderStatus;
  toStatus: OrderStatus;
  detail: string;
  exceptionReason: string;
  createdAt: string;
}
```

### 审计追踪

```typescript
interface AuditTrail {
  id: string;
  orderId: string;
  action: string;
  actorRole: string;
  actorName: string;
  fromStatus: OrderStatus;
  toStatus: OrderStatus;
  remark: string;
  createdAt: string;
}
```

### 批量操作请求

```typescript
interface BatchRequest {
  orderIds: string[];
  action: "process" | "review" | "inspect" | "confirm";
  payload: Record<string, unknown>;
}

interface BatchResponse {
  results: BatchResult[];
  successCount: number;
  failCount: number;
}
```

## 5. 服务端架构图

```mermaid
graph LR
    A["Hono 路由层"] --> B["角色鉴权中间件"]
    B --> C["控制器层"]
    C --> D["服务层"]
    D --> E["数据访问层"]
    E --> F["SQLite"]
```

## 6. 数据模型

### 6.1 数据模型 ER 图

```mermaid
erDiagram
    users ||--o{ rectification_orders : "assigned_to"
    users ||--o{ operation_logs : "operated_by"
    rectification_orders ||--o{ operation_logs : "has"
    rectification_orders ||--o{ audit_trails : "has"

    users {
        TEXT id PK
        TEXT username
        TEXT password_hash
        TEXT role
        TEXT display_name
        TEXT created_at
    }

    rectification_orders {
        TEXT id PK
        TEXT order_no
        TEXT project_name
        TEXT hazard_description
        TEXT status
        TEXT due_date
        TEXT assignee_id FK
        TEXT evidence
        TEXT correction_note
        TEXT exception_reason
        INTEGER version
        TEXT created_at
        TEXT updated_at
    }

    operation_logs {
        TEXT id PK
        TEXT order_id FK
        TEXT operator_id FK
        TEXT operator_name
        TEXT operator_role
        TEXT action
        TEXT from_status
        TEXT to_status
        TEXT detail
        TEXT exception_reason
        TEXT created_at
    }

    audit_trails {
        TEXT id PK
        TEXT order_id FK
        TEXT action
        TEXT actor_role
        TEXT actor_name
        TEXT from_status
        TEXT to_status
        TEXT remark
        TEXT created_at
    }
```

### 6.2 数据定义语言

```sql
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('clerk', 'supervisor', 'manager')),
    display_name TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS rectification_orders (
    id TEXT PRIMARY KEY,
    order_no TEXT NOT NULL UNIQUE,
    project_name TEXT NOT NULL,
    hazard_description TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'inspecting', 'completed', 'failed', 'archived')),
    due_date TEXT NOT NULL,
    assignee_id TEXT NOT NULL,
    evidence TEXT DEFAULT '[]',
    correction_note TEXT DEFAULT '',
    exception_reason TEXT DEFAULT '',
    version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (assignee_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS operation_logs (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL,
    operator_id TEXT NOT NULL,
    operator_name TEXT NOT NULL,
    operator_role TEXT NOT NULL,
    action TEXT NOT NULL,
    from_status TEXT NOT NULL,
    to_status TEXT NOT NULL,
    detail TEXT DEFAULT '',
    exception_reason TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (order_id) REFERENCES rectification_orders(id),
    FOREIGN KEY (operator_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS audit_trails (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL,
    action TEXT NOT NULL,
    actor_role TEXT NOT NULL,
    actor_name TEXT NOT NULL,
    from_status TEXT NOT NULL,
    to_status TEXT NOT NULL,
    remark TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (order_id) REFERENCES rectification_orders(id)
);

CREATE INDEX IF NOT EXISTS idx_orders_status ON rectification_orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_assignee ON rectification_orders(assignee_id);
CREATE INDEX IF NOT EXISTS idx_orders_due_date ON rectification_orders(due_date);
CREATE INDEX IF NOT EXISTS idx_logs_order_id ON operation_logs(order_id);
CREATE INDEX IF NOT EXISTS idx_trails_order_id ON audit_trails(order_id);

-- 演示账号
INSERT INTO users (id, username, password_hash, role, display_name) VALUES
    ('u1', 'clerk1', 'clerk123', 'clerk', '张登记'),
    ('u2', 'supervisor1', 'super123', 'supervisor', '李审核'),
    ('u3', 'manager1', 'manager123', 'manager', '王复核');

-- 演示数据
INSERT INTO rectification_orders (id, order_no, project_name, hazard_description, status, due_date, assignee_id, evidence, correction_note, exception_reason, version) VALUES
    ('o1', 'AQZG-2026-001', '城东商业综合体', '脚手架连墙件缺失', 'pending', '2026-06-25', 'u1', '[]', '', '', 1),
    ('o2', 'AQZG-2026-002', '城东商业综合体', '临边防护栏杆松动', 'inspecting', '2026-06-22', 'u1', '["photo1.jpg"]', '已加固处理', '', 2),
    ('o3', 'AQZG-2026-003', '城南住宅项目', '塔吊限位器失灵', 'completed', '2026-06-20', 'u1', '["photo2.jpg","photo3.jpg"]', '已更换限位器', '', 3),
    ('o4', 'AQZG-2026-004', '城南住宅项目', '配电箱未接地', 'failed', '2026-06-18', 'u1', '[]', '', '证据不足，需补充照片', 1),
    ('o5', 'AQZG-2026-005', '城东商业综合体', '深基坑监测点位移超限', 'pending', '2026-06-21', 'u1', '[]', '', '', 1);
```
