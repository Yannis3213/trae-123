## 1. 架构设计

```mermaid
graph TD
    subgraph "前端层 (React + Rsbuild)"
        A["App.tsx 路由入口"]
        B["预约记录队列页"]
        C["预约记录详情页"]
        D["状态操作组件"]
        E["证据侧栏组件"]
        F["处理轨迹时间轴"]
        G["权限拦截 Hook"]
    end
    
    subgraph "后端层 (Python + Flask)"
        H["API 路由层"]
        I["权限校验中间件"]
        J["预约记录服务"]
        K["状态机服务"]
        L["批量处理服务"]
        M["异常日志服务"]
    end
    
    subgraph "数据层 (SQLite)"
        N["appointments 预约记录表"]
        O["appointment_tracks 处理轨迹表"]
        P["evidences 证据附件表"]
        Q["users 用户表"]
        R["exception_logs 异常日志表"]
    end
    
    A --> B
    A --> C
    B --> D
    B --> E
    C --> D
    C --> F
    G --> D
    
    H --> I
    H --> J
    H --> K
    H --> L
    H --> M
    I --> J
    I --> K
    J --> N
    J --> O
    J --> P
    K --> N
    L --> N
    M --> R
    
    G <--> H
```

## 2. 技术选型说明

- **前端**：React 18 + TypeScript + Rsbuild 1.x + React Router 6 + TailwindCSS 3
- **前端状态管理**：React Context + useReducer（轻量场景），避免过度设计
- **后端**：Python 3.10 + Flask 3.x + Flask-CORS + SQLite3
- **数据库**：SQLite 本地文件数据库，无需额外安装
- **端口约定**：前端 3006，后端 8006
- **CORS 白名单**：`http://localhost:3006`

## 3. 路由定义

### 3.1 前端路由

| 路由 | 页面 | 说明 |
|------|------|------|
| `/` | 预约记录队列页 | 首页，展示所有预约记录列表 |
| `/appointment/:id` | 预约记录详情页 | 展示单条记录的处理轨迹、证据、状态操作 |
| `/login` | 登录页 | 角色选择登录 |

### 3.2 后端 API 路由

| 方法 | 路由 | 说明 |
|------|------|------|
| POST | `/api/auth/login` | 用户登录，返回 token 和角色信息 |
| GET | `/api/appointments` | 获取预约记录列表（支持筛选、分页） |
| GET | `/api/appointments/:id` | 获取单条预约记录详情（含轨迹、证据） |
| POST | `/api/appointments/:id/status` | 变更预约记录状态（权限校验） |
| POST | `/api/appointments/batch/status` | 批量变更状态（按单据返回结果） |
| POST | `/api/appointments/:id/evidence` | 上传证据附件 |
| GET | `/api/statistics` | 获取统计数据（基于持久化记录） |
| GET | `/api/appointments/:id/exceptions` | 获取异常日志（仅作证据展示） |

## 4. API 数据模型

### 4.1 TypeScript 类型定义

```typescript
type UserRole = 'front_desk' | 'dentist' | 'director';

type AppointmentStatus = 'pending_assign' | 'transferred' | 'followed_up';

type WarningLevel = 'normal' | 'approaching' | 'overdue';

interface User {
  id: string;
  name: string;
  role: UserRole;
  avatar?: string;
}

interface Appointment {
  id: string;
  patientName: string;
  patientPhone: string;
  appointmentTime: string;
  status: AppointmentStatus;
  currentHandler: string;
  warningLevel: WarningLevel;
  deadline: string;
  createdAt: string;
  updatedAt: string;
  version: number;
  scheduleEvidence?: EvidenceSummary;
  arrivalEvidence?: EvidenceSummary;
  noShowEvidence?: EvidenceSummary;
}

interface EvidenceSummary {
  count: number;
  lastUpdated: string;
  hasRequired: boolean;
}

interface AppointmentTrack {
  id: string;
  appointmentId: string;
  operatorId: string;
  operatorName: string;
  operatorRole: UserRole;
  action: string;
  fromStatus: AppointmentStatus | null;
  toStatus: AppointmentStatus;
  remark: string;
  createdAt: string;
}

interface Evidence {
  id: string;
  appointmentId: string;
  type: 'schedule' | 'arrival' | 'no_show' | 'other';
  name: string;
  url: string;
  uploadedBy: string;
  createdAt: string;
}

interface BatchResult {
  appointmentId: string;
  success: boolean;
  errorCode?: 'missing_evidence' | 'unauthorized' | 'old_version' | 'status_conflict';
  errorMessage?: string;
}

interface ExceptionLog {
  id: string;
  appointmentId: string;
  operatorId: string;
  errorType: string;
  errorMessage: string;
  requestData: string;
  createdAt: string;
}
```

## 5. 服务端架构

```mermaid
graph TD
    A["API 请求"] --> B["CORS 中间件"]
    B --> C["Token 认证中间件"]
    C --> D["权限校验中间件"]
    D --> E["路由控制器"]
    E --> F["业务服务层"]
    F --> G["数据访问层"]
    G --> H["SQLite 数据库"]
    I["异常捕获"] --> J["异常日志记录"]
    J --> H
    D --> I
    E --> I
    F --> I
```

## 6. 数据模型

### 6.1 ER 图

```mermaid
erDiagram
    USERS ||--o{ APPOINTMENTS : "处理"
    USERS ||--o{ APPOINTMENT_TRACKS : "操作"
    USERS ||--o{ EVIDENCES : "上传"
    APPOINTMENTS ||--o{ APPOINTMENT_TRACKS : "包含"
    APPOINTMENTS ||--o{ EVIDENCES : "关联"
    APPOINTMENTS ||--o{ EXCEPTION_LOGS : "产生"

    USERS {
        string id PK
        string username
        string password_hash
        string name
        string role
        datetime created_at
    }

    APPOINTMENTS {
        string id PK
        string patient_name
        string patient_phone
        datetime appointment_time
        string status
        string current_handler_id FK
        datetime deadline
        int version
        datetime created_at
        datetime updated_at
    }

    APPOINTMENT_TRACKS {
        string id PK
        string appointment_id FK
        string operator_id FK
        string operator_role
        string action
        string from_status
        string to_status
        text remark
        datetime created_at
    }

    EVIDENCES {
        string id PK
        string appointment_id FK
        string type
        string name
        string url
        string uploaded_by FK
        datetime created_at
    }

    EXCEPTION_LOGS {
        string id PK
        string appointment_id FK
        string operator_id FK
        string error_type
        text error_message
        text request_data
        datetime created_at
    }
```

### 6.2 DDL 初始化脚本

```sql
-- 用户表
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    name TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('front_desk', 'dentist', 'director')),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 预约记录表
CREATE TABLE IF NOT EXISTS appointments (
    id TEXT PRIMARY KEY,
    patient_name TEXT NOT NULL,
    patient_phone TEXT NOT NULL,
    appointment_time DATETIME NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending_assign' CHECK (status IN ('pending_assign', 'transferred', 'followed_up')),
    current_handler_id TEXT REFERENCES users(id),
    deadline DATETIME NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 处理轨迹表
CREATE TABLE IF NOT EXISTS appointment_tracks (
    id TEXT PRIMARY KEY,
    appointment_id TEXT NOT NULL REFERENCES appointments(id),
    operator_id TEXT NOT NULL REFERENCES users(id),
    operator_role TEXT NOT NULL,
    action TEXT NOT NULL,
    from_status TEXT,
    to_status TEXT NOT NULL,
    remark TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 证据附件表
CREATE TABLE IF NOT EXISTS evidences (
    id TEXT PRIMARY KEY,
    appointment_id TEXT NOT NULL REFERENCES appointments(id),
    type TEXT NOT NULL CHECK (type IN ('schedule', 'arrival', 'no_show', 'other')),
    name TEXT NOT NULL,
    url TEXT NOT NULL,
    uploaded_by TEXT NOT NULL REFERENCES users(id),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 异常日志表
CREATE TABLE IF NOT EXISTS exception_logs (
    id TEXT PRIMARY KEY,
    appointment_id TEXT REFERENCES appointments(id),
    operator_id TEXT REFERENCES users(id),
    error_type TEXT NOT NULL,
    error_message TEXT NOT NULL,
    request_data TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 索引
CREATE INDEX IF NOT EXISTS idx_appointments_status ON appointments(status);
CREATE INDEX IF NOT EXISTS idx_appointments_handler ON appointments(current_handler_id);
CREATE INDEX IF NOT EXISTS idx_tracks_appointment ON appointment_tracks(appointment_id);
CREATE INDEX IF NOT EXISTS idx_evidences_appointment ON evidences(appointment_id);
CREATE INDEX IF NOT EXISTS idx_exceptions_appointment ON exception_logs(appointment_id);

-- 演示账号
INSERT OR IGNORE INTO users (id, username, password_hash, name, role) VALUES 
('u001', 'frontdesk', 'pbkdf2:sha256:100000$demo$7a70d41f2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e', '张前台', 'front_desk'),
('u002', 'dentist', 'pbkdf2:sha256:100000$demo$7a70d41f2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e', '李医生', 'dentist'),
('u003', 'director', 'pbkdf2:sha256:100000$demo$7a70d41f2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e', '王院长', 'director');
```

### 6.3 状态流转规则

| 当前状态 | 目标状态 | 允许角色 | 前置条件 |
|---------|---------|----------|----------|
| - (新建) | pending_assign | front_desk | 必须有预约排班证据 |
| pending_assign | transferred | dentist | 必须有到诊确认或爽约处理证据 |
| transferred | followed_up | director | 前序轨迹完整，证据齐全 |

**禁止操作**：
- 跨角色操作（如前台直接转已回访）
- 逆向状态变更（如已回访 → 已转办）
- 跳变状态（如待分派 → 已回访）
- 重复提交相同状态变更
