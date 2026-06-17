## 1. 架构设计

```mermaid
graph TD
    subgraph "前端 (Port 3008"
        A["React + Vite"] --> B["页面组件
        B --> C["API 调用层 (Axios)"]
        C --> D["状态管理 (Context)"]
    end
    
    subgraph "后端 (Port 8008"
        E["Express 4.x"] --> F["路由层 (Routes)"]
        F --> G["业务逻辑层 (Services)"]
        G --> H["数据访问层 (DAO)"]
        H --> I["SQLite (better-sqlite3"]
    end
    
    D -->|HTTP/JSON| F
    J["CORS 白名单: http://localhost:3008"]
```

## 2. 技术描述

- **前端**: React 18 + Vite 5 + React Router 6 + Axios + Tailwind CSS 3 + Lucide React
- **前端构建工具**: Vite 初始化 `npm create vite@latest`
- **后端**: Node.js + Express 4.x + better-sqlite3 + bcryptjs + jsonwebtoken + cors
- **数据库**: SQLite (本地文件 `./backend/data/complaint.db`)
- **认证**: JWT Token，过期时间 24小时

## 3. 路由定义

| 路由 | 页面 | 说明 |
|------|------|------|
| /login | 登录页 | 角色选择登录 |
| / | 客诉整改单列表 | 默认首页，按角色展示队列 |
| /complaints | 客诉整改单列表 | 支持筛选、搜索、批量操作 |
| /complaints/:id | 客诉整改单详情 | 三阶段展示 + 操作 |
| /import | 批量导入结果 | 导入校验结果展示 |
| /audit | 审计轨迹 | 全流程操作日志 |
| /ledger | 线下台账 | 批次管理 |

## 4. API 定义

### 4.1 TypeScript 类型定义

```typescript
// 用户角色
type UserRole = 'registrar' | 'supervisor' | 'manager' | 'material' | 'quality' | 'production';

// 整改单状态
type ComplaintStatus = 'pending_correction' | 'under_review' | 'pending_archive' | 'completed';

// 整改阶段
type ComplaintPhase = 'analysis' | '8d_correction' | 'recurrence_verification';

interface User {
  id: number;
  username: string;
  name: string;
  role: UserRole;
  roleName: string;
}

interface Complaint {
  id: number;
  complaintNo: string;
  productModel: string;
  complaintType: string;
  status: ComplaintStatus;
  phase: ComplaintPhase;
  currentHandler: string;
  handlerRole: UserRole;
  version: number;
  createdAt: string;
  updatedAt: string;
  dueDate: string;
  isOverdue: boolean;
  // 客诉分析
  complaintSource: string;
  problemDescription: string;
  preliminaryAnalysis: string;
  // 8D整改
  d1Team: string;
  d2Problem: string;
  d3Containment: string;
  d4RootCause: string;
  d5Corrective: string;
  d6Verification: string;
  d7Prevention: string;
  d8Closure: string;
  // 复发验证
  verificationCycle: string;
  verificationResult: string;
  verificationConclusion: string;
  // 线下台账
  batchNo: string;
  sourceType: string;
  originalText: string;
  difference: string;
  duplicateBlocked: boolean;
}

interface AuditLog {
  id: number;
  complaintId: number;
  operator: string;
  operatorRole: string;
  action: string;
  oldStatus: string;
  newStatus: string;
  remark: string;
  createdAt: string;
}

interface ImportResult {
  success: number;
  failed: number;
  duplicates: number;
  details: ImportDetail[];
}

interface ImportDetail {
  row: number;
  complaintNo: string;
  status: 'success' | 'failed' | 'duplicate';
  message: string;
}
```

### 4.2 RESTful API

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| POST | /api/auth/login | 登录 | 公开 |
| GET | /api/complaints | 获取整改单列表（按角色筛选） | 登录用户 |
| GET | /api/complaints/:id | 获取整改单详情 | 登录用户 |
| PUT | /api/complaints/:id | 更新整改单 | 对应角色 |
| POST | /api/complaints/:id/submit | 提交审核 | 登记员 |
| POST | /api/complaints/:id/approve | 审核通过 | 审核主管 |
| POST | /api/complaints/:id/reject | 审核退回 | 审核主管/工厂负责人 |
| POST | /api/complaints/:id/archive | 归档办结 | 工厂负责人 |
| POST | /api/complaints/import | 批量导入 | 登记员 |
| GET | /api/complaints/:id/audit-logs | 获取审计日志 | 登录用户 |
| GET | /api/ledger | 获取线下台账 | 登录用户 |

## 5. 服务器架构图

```mermaid
graph LR
    A["Client (React)"] -->|HTTP Request| B["Express Server"]
    B --> C["Auth Middleware"]
    C --> D["Role Middleware"]
    D --> E["Routes"]
    E --> F["Services (Business Logic)"]
    F --> G["DAO (Data Access)"]
    G --> H["SQLite Database"]
    I["Audit Service"] --> G
    J["Import Validation Service"] --> F
```

## 6. 数据模型

### 6.1 ER 图

```mermaid
erDiagram
    USERS ||--o{ COMPLAINTS : handles
    USERS ||--o{ AUDIT_LOGS : creates
    COMPLAINTS ||--o{ AUDIT_LOGS : has
    COMPLAINTS ||--o{ IMPORT_RECORDS : produces
    IMPORT_RECORDS ||--|| LEDGER : links
    
    USERS {
        INTEGER id PK
        VARCHAR username UK
        VARCHAR password_hash
        VARCHAR name
        VARCHAR role
        VARCHAR role_name
    }
    
    COMPLAINTS {
        INTEGER id PK
        VARCHAR complaint_no UK
        VARCHAR product_model
        VARCHAR complaint_type
        VARCHAR status
        VARCHAR phase
        VARCHAR current_handler
        VARCHAR handler_role
        INTEGER version
        DATETIME created_at
        DATETIME updated_at
        DATETIME due_date
        TEXT complaint_source
        TEXT problem_description
        TEXT preliminary_analysis
        TEXT d1_team
        TEXT d2_problem
        TEXT d3_containment
        TEXT d4_root_cause
        TEXT d5_corrective
        TEXT d6_verification
        TEXT d7_prevention
        TEXT d8_closure
        TEXT verification_cycle
        TEXT verification_result
        TEXT verification_conclusion
        VARCHAR batch_no
        VARCHAR source_type
        TEXT original_text
        TEXT difference
        BOOLEAN duplicate_blocked
    }
    
    AUDIT_LOGS {
        INTEGER id PK
        INTEGER complaint_id FK
        VARCHAR operator
        VARCHAR operator_role
        VARCHAR action
        VARCHAR old_status
        VARCHAR new_status
        TEXT remark
        DATETIME created_at
    }
    
    LEDGER {
        INTEGER id PK
        VARCHAR batch_no
        VARCHAR source_type
        TEXT original_text
        TEXT difference
        BOOLEAN duplicate_blocked
        DATETIME import_time
    }
```

### 6.2 DDL 语句

```sql
CREATE TABLE users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username VARCHAR(50) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  name VARCHAR(100) NOT NULL,
  role VARCHAR(20) NOT NULL,
  role_name VARCHAR(50) NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE complaints (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  complaint_no VARCHAR(50) UNIQUE NOT NULL,
  product_model VARCHAR(100) NOT NULL,
  complaint_type VARCHAR(50) NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'pending_correction',
  phase VARCHAR(30) NOT NULL DEFAULT 'analysis',
  current_handler VARCHAR(50) NOT NULL,
  handler_role VARCHAR(20) NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  due_date DATETIME,
  complaint_source TEXT,
  problem_description TEXT,
  preliminary_analysis TEXT,
  d1_team TEXT,
  d2_problem TEXT,
  d3_containment TEXT,
  d4_root_cause TEXT,
  d5_corrective TEXT,
  d6_verification TEXT,
  d7_prevention TEXT,
  d8_closure TEXT,
  verification_cycle TEXT,
  verification_result TEXT,
  verification_conclusion TEXT,
  batch_no VARCHAR(50),
  source_type VARCHAR(50),
  original_text TEXT,
  difference TEXT,
  duplicate_blocked BOOLEAN DEFAULT 0
);

CREATE TABLE audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  complaint_id INTEGER NOT NULL,
  operator VARCHAR(100) NOT NULL,
  operator_role VARCHAR(50) NOT NULL,
  action VARCHAR(50) NOT NULL,
  old_status VARCHAR(30),
  new_status VARCHAR(30),
  remark TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (complaint_id) REFERENCES complaints(id)
);

CREATE TABLE ledger (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  batch_no VARCHAR(50) NOT NULL,
  source_type VARCHAR(50) NOT NULL,
  original_text TEXT,
  difference TEXT,
  duplicate_blocked BOOLEAN DEFAULT 0,
  import_time DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_complaints_status ON complaints(status);
CREATE INDEX idx_complaints_handler ON complaints(current_handler);
CREATE INDEX idx_audit_complaint ON audit_logs(complaint_id);
```

## 7. 技术关键点

1. **状态机控制**：后端严格校验状态流转，防止越权操作
2. **乐观锁**：使用 version 字段检测并发修改冲突
3. **角色中间件**：每个接口校验用户角色权限
4. **SQLite 持久化**：刷新页面后状态保留，可继续办理
5. **批量导入校验**：重复客诉编号自动拦截，记录差异
6. **审计日志**：所有状态变更自动记录，不可篡改
7. **CORS 配置**：仅允许 `http://localhost:3008` 访问后端
8. **API 基址**：前端统一使用 `http://localhost:8008/api`
