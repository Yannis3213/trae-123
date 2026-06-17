## 1. 架构设计

```mermaid
graph TD
    A["前端 React + Vite<br>端口 3006"] --> B["API 调用<br>http://localhost:8006"]
    B --> C["后端 Python + FastAPI<br>端口 8006"]
    C --> D["SQLite 数据库<br>本地文件存储"]
    E["CORS 中间件<br>白名单: http://localhost:3006"]
    C --> E
```

## 2. 技术选型

- **前端**：React@18 + TypeScript + Vite@5 + TailwindCSS@3 + Zustand + React Router@6 + Lucide React
- **后端**：Python@3.11 + FastAPI@0.109 + SQLAlchemy@2.0 + Pydantic@2 + Uvicorn
- **数据库**：SQLite3（本地文件）
- **初始化工具**：Vite 前端脚手架 + Python venv 虚拟环境

## 3. 路由定义

| 路由 | 用途 |
|------|------|
| /login | 登录页面，演示账号选择 |
| /dashboard | 主工作台，三栏工作区 + 队列边栏 |
| /applications/:id | 试驾申请详情页 |
| /queue/advisor | 服务顾问建单队列 |
| /queue/technician | 维修技师推进队列 |
| /queue/manager | 售后经理复核队列 |

## 4. API 定义

### 4.1 接口列表

| 方法 | 路径 | 描述 |
|------|------|------|
| POST | /api/auth/login | 登录接口，返回 token |
| GET | /api/applications | 获取试驾申请列表（支持按队列/状态筛选） |
| GET | /api/applications/:id | 获取试驾申请详情 |
| POST | /api/applications | 新建试驾申请 |
| PUT | /api/applications/:id/status | 更新试驾申请状态 |
| POST | /api/applications/batch-process | 批量推进试驾申请 |
| PUT | /api/applications/:id/rectify | 客户确认补正 |
| GET | /api/applications/:id/records | 获取处理记录 |
| POST | /api/applications/:id/notes | 添加审计备注 |
| GET | /api/queue/stats | 获取队列统计数据 |
| GET | /api/monthly-board | 获取月底队列看板数据 |

### 4.2 核心数据类型

```typescript
interface TestDriveApplication {
  id: string;
  customerName: string;
  phone: string;
  idCard: string;
  carModel: string;
  testDriveDate: string;
  testDriveTime: string;
  status: 'pending_review' | 'review_passed' | 'synced';
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  version: number;
  evidence: Evidence[];
  exceptionReason?: string;
  rectificationNote?: string;
}

interface Evidence {
  id: string;
  type: 'id_card' | 'driving_license' | 'signature' | 'other';
  name: string;
  url: string;
  uploadedAt: string;
}

interface ProcessRecord {
  id: string;
  applicationId: string;
  operator: string;
  operatorRole: string;
  action: string;
  fromStatus: string;
  toStatus: string;
  remark: string;
  createdAt: string;
}

interface AuditNote {
  id: string;
  applicationId: string;
  author: string;
  content: string;
  createdAt: string;
}

interface BatchResult {
  success: string[];
  failed: BatchFailure[];
}

interface BatchFailure {
  id: string;
  reason: 'missing_evidence' | 'unauthorized' | 'old_version' | 'status_conflict';
  message: string;
}

interface QueueStats {
  advisor: number;
  technician: number;
  manager: number;
}

interface MonthlyBoardItem {
  applicationId: string;
  customerName: string;
  carModel: string;
  status: string;
  responsiblePerson: string;
  deadline: string;
  warningLevel: 'normal' | 'warning' | 'danger';
}
```

## 5. 服务端架构

```mermaid
graph TD
    A["API Router Layer<br>FastAPI Routes"] --> B["Service Layer<br>业务逻辑"]
    B --> C["Repository Layer<br>SQLAlchemy ORM"]
    C --> D["SQLite Database"]
    E["Middleware<br>CORS / Auth / Logging"] --> A
    F["Exception Handler<br>统一错误处理"] --> A
```

## 6. 数据模型

### 6.1 ER 图

```mermaid
erDiagram
    TEST_DRIVE_APPLICATION ||--o{ EVIDENCE : has
    TEST_DRIVE_APPLICATION ||--o{ PROCESS_RECORD : has
    TEST_DRIVE_APPLICATION ||--o{ AUDIT_NOTE : has
    TEST_DRIVE_APPLICATION ||--o{ EXCEPTION_REASON : has

    TEST_DRIVE_APPLICATION {
        uuid id PK
        string customer_name
        string phone
        string id_card
        string car_model
        datetime test_drive_date
        string status
        string created_by
        datetime created_at
        datetime updated_at
        int version
    }

    EVIDENCE {
        uuid id PK
        uuid application_id FK
        string type
        string name
        string url
        datetime uploaded_at
    }

    PROCESS_RECORD {
        uuid id PK
        uuid application_id FK
        string operator
        string operator_role
        string action
        string from_status
        string to_status
        text remark
        datetime created_at
    }

    AUDIT_NOTE {
        uuid id PK
        uuid application_id FK
        string author
        text content
        datetime created_at
    }

    EXCEPTION_REASON {
        uuid id PK
        uuid application_id FK
        string reason_code
        text reason_detail
        string reported_by
        datetime created_at
    }
```

### 6.2 DDL 语句

```sql
-- 试驾申请表
CREATE TABLE test_drive_applications (
    id TEXT PRIMARY KEY,
    customer_name TEXT NOT NULL,
    phone TEXT NOT NULL,
    id_card TEXT NOT NULL,
    car_model TEXT NOT NULL,
    test_drive_date TEXT NOT NULL,
    test_drive_time TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending_review',
    created_by TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    version INTEGER NOT NULL DEFAULT 1,
    exception_reason TEXT,
    rectification_note TEXT
);

-- 附件表
CREATE TABLE evidences (
    id TEXT PRIMARY KEY,
    application_id TEXT NOT NULL,
    type TEXT NOT NULL,
    name TEXT NOT NULL,
    url TEXT NOT NULL,
    uploaded_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (application_id) REFERENCES test_drive_applications(id)
);

-- 处理记录表
CREATE TABLE process_records (
    id TEXT PRIMARY KEY,
    application_id TEXT NOT NULL,
    operator TEXT NOT NULL,
    operator_role TEXT NOT NULL,
    action TEXT NOT NULL,
    from_status TEXT,
    to_status TEXT,
    remark TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (application_id) REFERENCES test_drive_applications(id)
);

-- 审计备注表
CREATE TABLE audit_notes (
    id TEXT PRIMARY KEY,
    application_id TEXT NOT NULL,
    author TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (application_id) REFERENCES test_drive_applications(id)
);

-- 异常原因表
CREATE TABLE exception_reasons (
    id TEXT PRIMARY KEY,
    application_id TEXT NOT NULL,
    reason_code TEXT NOT NULL,
    reason_detail TEXT NOT NULL,
    reported_by TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (application_id) REFERENCES test_drive_applications(id)
);

-- 索引
CREATE INDEX idx_applications_status ON test_drive_applications(status);
CREATE INDEX idx_applications_created_by ON test_drive_applications(created_by);
CREATE INDEX idx_evidences_application_id ON evidences(application_id);
CREATE INDEX idx_records_application_id ON process_records(application_id);
CREATE INDEX idx_notes_application_id ON audit_notes(application_id);
CREATE INDEX idx_exceptions_application_id ON exception_reasons(application_id);
```

### 6.3 Seed 数据（演示数据）

```sql
-- 演示账号
INSERT INTO users (id, username, password, role, name) VALUES
('u1', 'advisor', 'advisor123', 'advisor', '张服务顾问'),
('u2', 'technician', 'tech123', 'technician', '李维修技师'),
('u3', 'manager', 'manager123', 'manager', '王售后经理');

-- 四类演示数据：正常流程
INSERT INTO test_drive_applications (id, customer_name, phone, id_card, car_model, test_drive_date, test_drive_time, status, created_by, version) VALUES
('app1', '陈先生', '13800138001', '110101199001011234', '宝马 325Li', '2026-06-20', '10:00', 'pending_review', 'u1', 1),
('app2', '刘女士', '13800138002', '110101199002022345', '奔驰 C260L', '2026-06-20', '14:00', 'review_passed', 'u1', 2),
('app3', '赵先生', '13800138003', '110101199003033456', '奥迪 A4L', '2026-06-21', '09:30', 'synced', 'u1', 3);

-- 四类演示数据：缺证据
INSERT INTO test_drive_applications (id, customer_name, phone, id_card, car_model, test_drive_date, test_drive_time, status, created_by, version, exception_reason) VALUES
('app4', '孙先生', '13800138004', '110101199004044567', '特斯拉 Model 3', '2026-06-21', '11:00', 'pending_review', 'u1', 1, 'missing_evidence:缺少驾驶证扫描件');

-- 四类演示数据：状态冲突（并发标记）
INSERT INTO test_drive_applications (id, customer_name, phone, id_card, car_model, test_drive_date, test_drive_time, status, created_by, version) VALUES
('app5', '周女士', '13800138005', '110101199005055678', '比亚迪汉 EV', '2026-06-22', '15:00', 'pending_review', 'u1', 1);

-- 证据附件
INSERT INTO evidences (id, application_id, type, name, url) VALUES
('e1', 'app1', 'id_card', '身份证正面.jpg', '/static/evidence/id1.jpg'),
('e2', 'app1', 'driving_license', '驾驶证.jpg', '/static/evidence/license1.jpg'),
('e3', 'app2', 'id_card', '身份证正面.jpg', '/static/evidence/id2.jpg'),
('e4', 'app2', 'signature', '试驾确认书签字.png', '/static/evidence/sign2.png'),
('e5', 'app3', 'id_card', '身份证正面.jpg', '/static/evidence/id3.jpg'),
('e6', 'app3', 'driving_license', '驾驶证.jpg', '/static/evidence/license3.jpg'),
('e7', 'app3', 'signature', '风险告知书签字.png', '/static/evidence/sign3.png');

-- 处理记录
INSERT INTO process_records (id, application_id, operator, operator_role, action, from_status, to_status, remark) VALUES
('r1', 'app1', '张服务顾问', 'advisor', '创建申请', NULL, 'pending_review', '客户主动到店预约试驾'),
('r2', 'app2', '张服务顾问', 'advisor', '创建申请', NULL, 'pending_review', '线上预约客户'),
('r3', 'app2', '李维修技师', 'technician', '确认客户信息', 'pending_review', 'review_passed', '资料齐全，客户信息确认无误'),
('r4', 'app3', '张服务顾问', 'advisor', '创建申请', NULL, 'pending_review', '老客户推荐'),
('r5', 'app3', '李维修技师', 'technician', '确认客户信息', 'pending_review', 'review_passed', '已确认'),
('r6', 'app3', '王售后经理', 'manager', '风险告知复核通过', 'review_passed', 'synced', '已完成风险告知，可安排试驾');

-- 异常记录
INSERT INTO exception_reasons (id, application_id, reason_code, reason_detail, reported_by) VALUES
('ex1', 'app4', 'missing_evidence', '缺少驾驶证扫描件，无法确认客户驾驶资质', '李维修技师');
```

## 7. 项目结构

```
trae-123-6/
├── backend/                    # Python FastAPI 后端
│   ├── app/
│   │   ├── main.py             # FastAPI 入口
│   │   ├── database.py         # 数据库连接
│   │   ├── models.py           # SQLAlchemy 模型
│   │   ├── schemas.py          # Pydantic 模式
│   │   ├── crud.py             # CRUD 操作
│   │   ├── auth.py             # 认证逻辑
│   │   ├── exceptions.py       # 异常定义
│   │   └── seed.py             # 初始化种子数据
│   ├── requirements.txt        # Python 依赖
│   ├── test_drive.db           # SQLite 数据库文件
│   └── static/                 # 静态资源（附件）
├── frontend/                   # React + Vite 前端
│   ├── src/
│   │   ├── main.tsx            # 入口文件
│   │   ├── App.tsx             # 根组件
│   │   ├── pages/              # 页面组件
│   │   ├── components/         # 公共组件
│   │   ├── store/              # Zustand 状态管理
│   │   ├── api/                # API 封装
│   │   ├── types/              # TypeScript 类型定义
│   │   └── utils/              # 工具函数
│   ├── package.json
│   ├── vite.config.ts          # 端口 3006 配置
│   └── tailwind.config.js
├── .trae/documents/            # 文档目录
└── README.md                   # 项目说明
```
