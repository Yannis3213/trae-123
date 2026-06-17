## 1. 架构设计

```mermaid
flowchart TD
    subgraph "前端 (Qwik City - 端口 3009)"
        A["页面层<br/>列表/详情/导入/审计"] --> B["状态管理层<br/>角色/单据/筛选"]
        B --> C["API层<br/>fetch封装<br/>错误统一处理"]
    end
    
    subgraph "后端 (Go + Gin - 端口 8009)"
        D["Controller层<br/>RESTful API"] --> E["Service层<br/>业务逻辑<br/>校验规则"]
        E --> F["Repository层<br/>数据访问"]
        F --> G["SQLite数据库<br/>本地文件"]
    end
    
    subgraph "数据持久化"
        H["account_review 表<br/>开户复核单主表"]
        I["account_materials 表<br/>开户资料"]
        J["image_materials 表<br/>影像资料"]
        K["audit_logs 表<br/>审计日志"]
        L["batch_imports 表<br/>批量导入记录"]
        M["users 表<br/>用户表"]
    end
    
    C -->|HTTP + CORS| D
    F --> H & I & J & K & L & M
```

## 2. 技术描述

- **前端**：Qwik City v1.x + TypeScript + Tailwind CSS v3
- **前端构建**：Vite
- **后端**：Go 1.21 + Gin v1.9 + GORM v1.26
- **数据库**：SQLite 3（本地文件，路径：`./backend/data/app.db`）
- **ORM**：GORM
- **认证**：简单Token机制（演示用）
- **CORS**：白名单 `http://localhost:3009`

## 3. 目录结构

```
.
├── frontend/                    # Qwik City 前端项目
│   ├── src/
│   │   ├── components/          # 公共组件
│   │   ├── routes/              # 页面路由
│   │   ├── types/               # 类型定义
│   │   ├── utils/               # 工具函数
│   │   └── state/               # 状态管理
│   ├── public/
│   ├── vite.config.ts
│   └── package.json
├── backend/                     # Go 后端项目
│   ├── cmd/
│   │   └── server/              # 服务入口
│   ├── internal/
│   │   ├── controller/          # 控制器
│   │   ├── service/             # 业务逻辑
│   │   ├── repository/          # 数据访问
│   │   ├── model/               # 数据模型
│   │   ├── middleware/          # 中间件
│   │   └── dto/                 # 数据传输对象
│   ├── data/                    # SQLite 数据库文件
│   ├── pkg/
│   │   └── database/            # 数据库连接
│   ├── go.mod
│   ├── .env.example
│   └── main.go
├── .trae/documents/             # 项目文档
└── README.md                    # 项目说明
```

## 4. 路由定义

| 前端路由 | 页面 | 权限 |
|-------|------|------|
| `/login` | 登录页 | 公开 |
| `/` | 开户复核单列表 | 登录用户 |
| `/review/:id` | 开户复核单详情 | 登录用户 |
| `/import` | 批量导入 | 理财顾问/经理 |
| `/audit` | 审计查询 | 营业部经理 |

## 5. API 定义

### 5.1 统一响应格式
```typescript
interface ApiResponse<T> {
  code: number;      // 0成功，40001+错误码
  message: string;   // 前后端一致的提示信息
  data: T;
}
```

### 5.2 错误码定义
| 错误码 | 含义 |
|--------|------|
| 0 | 成功 |
| 40001 | 缺少开户资料 |
| 40002 | 缺少影像资料 |
| 40003 | 复核归档信息不完整 |
| 40004 | 单据已超时 |
| 40005 | 已退回补正 |
| 40009 | 状态冲突，请刷新重试 |
| 40100 | 未授权 |
| 40300 | 无权限 |
| 40400 | 资源不存在 |

### 5.3 接口列表

| Method | Path | 说明 | 请求体 | 响应 |
|--------|------|------|--------|------|
| POST | `/api/auth/login` | 登录 | `{username, password}` | `{token, user}` |
| GET | `/api/reviews` | 获取开户复核单列表 | query: status, priority, handler, page, pageSize | `{list, total}` |
| GET | `/api/reviews/:id` | 获取单据详情 | - | `ReviewDetail` |
| POST | `/api/reviews` | 新建开户复核单 | `{customerName, idCard, ...}` | `{id}` |
| PUT | `/api/reviews/:id/status` | 状态流转 | `{targetStatus, version, remark, rejectReason?}` | `{status}` |
| POST | `/api/reviews/:id/materials` | 保存开户资料 | `{idCardFront, idCardBack, bankCard, ...}` | `{success}` |
| POST | `/api/reviews/:id/images` | 保存影像资料 | `{signaturePhoto, scenePhoto, ...}` | `{success}` |
| POST | `/api/reviews/:id/archive` | 复核归档 | `{reviewOpinion, archiveStatus}` | `{success}` |
| GET | `/api/reviews/:id/audit` | 获取审计日志 | - | `AuditLog[]` |
| POST | `/api/batch/import` | 批量导入 | form-data: file | `{successCount, failCount, details}` |
| GET | `/api/batch/:id/result` | 导入结果查询 | - | `BatchImportResult` |
| GET | `/api/audit/stats` | 审计统计 | - | `AuditStats` |
| GET | `/api/audit/logs` | 审计日志列表 | query: operator, startTime, endTime | `{list, total}` |

### 5.4 核心数据结构

```typescript
// 开户复核单
interface AccountReview {
  id: number;
  orderNo: string;           // 单据编号
  customerName: string;      // 客户名称
  idCard: string;            // 身份证号
  priority: 'high' | 'medium' | 'low';
  status: 'pending' | 'processing' | 'closed';
  creator: string;           // 创建人（理财顾问）
  currentHandler: string;    // 当前处理人
  deadline: string;          // 截止时间
  responsiblePerson: string; // 责任人
  exceptionTags: string[];   // 异常标签：['缺料', '超时']
  version: number;           // 乐观锁版本
  createdAt: string;
  updatedAt: string;
  auditRemark: string;       // 审计备注
}

// 开户资料
interface AccountMaterials {
  reviewId: number;
  idCardFront: boolean;
  idCardBack: boolean;
  bankCard: boolean;
  riskAssessment: boolean;
  accountApplication: boolean;
}

// 影像资料
interface ImageMaterials {
  reviewId: number;
  signaturePhoto: boolean;
  scenePhoto: boolean;
  idCardHoldPhoto: boolean;
  bankCardHoldPhoto: boolean;
}

// 复核归档
interface ReviewArchive {
  reviewId: number;
  reviewOpinion: string;
  archiveStatus: 'pending' | 'completed';
  reviewer: string;
  reviewTime: string;
}

// 审计日志
interface AuditLog {
  id: number;
  reviewId: number;
  operator: string;
  operation: string;
  oldStatus: string;
  newStatus: string;
  remark: string;
  createdAt: string;
}

// 批量导入记录
interface BatchImport {
  id: number;
  batchNo: string;
  totalCount: number;
  successCount: number;
  failCount: number;
  operator: string;
  createdAt: string;
}
```

## 6. 服务器架构

```mermaid
flowchart LR
    A["HTTP Request<br/>Gin Engine"] --> B["Middleware<br/>CORS / Auth / Logger"]
    B --> C["Controller<br>/api/* 路由处理"]
    C --> D["Service<br/>业务逻辑 + 校验<br/>checkMaterials()<br/>checkImages()<br/>checkArchive()<br/>checkVersion()"]
    D --> E["Repository<br/>GORM CRUD"]
    E --> F["SQLite<br/>app.db"]
```

## 7. 数据模型

### 7.1 ER 图

```mermaid
erDiagram
    USERS ||--o{ ACCOUNT_REVIEW : creates
    USERS ||--o{ ACCOUNT_REVIEW : handles
    ACCOUNT_REVIEW ||--|| ACCOUNT_MATERIALS : has
    ACCOUNT_REVIEW ||--|| IMAGE_MATERIALS : has
    ACCOUNT_REVIEW ||--|| REVIEW_ARCHIVE : has
    ACCOUNT_REVIEW ||--o{ AUDIT_LOGS : has
    BATCH_IMPORTS ||--o{ ACCOUNT_REVIEW : produces
    USERS ||--o{ BATCH_IMPORTS : operates
    USERS ||--o{ AUDIT_LOGS : operates
```

### 7.2 DDL 语句

```sql
-- 用户表
CREATE TABLE users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('advisor', 'specialist', 'manager')),
    name TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 开户复核单主表
CREATE TABLE account_reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_no TEXT UNIQUE NOT NULL,
    customer_name TEXT NOT NULL,
    id_card TEXT NOT NULL,
    priority TEXT NOT NULL CHECK (priority IN ('high', 'medium', 'low')),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'closed', 'rejected')),
    creator TEXT NOT NULL,
    current_handler TEXT,
    deadline DATETIME NOT NULL,
    responsible_person TEXT,
    exception_tags TEXT DEFAULT '[]',
    version INTEGER NOT NULL DEFAULT 1,
    audit_remark TEXT,
    reject_reason TEXT,
    batch_id INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (creator) REFERENCES users(username),
    FOREIGN KEY (current_handler) REFERENCES users(username)
);

-- 开户资料表
CREATE TABLE account_materials (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    review_id INTEGER UNIQUE NOT NULL,
    id_card_front BOOLEAN DEFAULT 0,
    id_card_back BOOLEAN DEFAULT 0,
    bank_card BOOLEAN DEFAULT 0,
    risk_assessment BOOLEAN DEFAULT 0,
    account_application BOOLEAN DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (review_id) REFERENCES account_reviews(id)
);

-- 影像资料表
CREATE TABLE image_materials (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    review_id INTEGER UNIQUE NOT NULL,
    signature_photo BOOLEAN DEFAULT 0,
    scene_photo BOOLEAN DEFAULT 0,
    id_card_hold_photo BOOLEAN DEFAULT 0,
    bank_card_hold_photo BOOLEAN DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (review_id) REFERENCES account_reviews(id)
);

-- 复核归档表
CREATE TABLE review_archives (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    review_id INTEGER UNIQUE NOT NULL,
    review_opinion TEXT,
    archive_status TEXT DEFAULT 'pending' CHECK (archive_status IN ('pending', 'completed')),
    reviewer TEXT,
    review_time DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (review_id) REFERENCES account_reviews(id)
);

-- 审计日志表
CREATE TABLE audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    review_id INTEGER NOT NULL,
    operator TEXT NOT NULL,
    operation TEXT NOT NULL,
    old_status TEXT,
    new_status TEXT,
    remark TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (review_id) REFERENCES account_reviews(id)
);

-- 批量导入表
CREATE TABLE batch_imports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    batch_no TEXT UNIQUE NOT NULL,
    file_name TEXT NOT NULL,
    total_count INTEGER NOT NULL DEFAULT 0,
    success_count INTEGER NOT NULL DEFAULT 0,
    fail_count INTEGER NOT NULL DEFAULT 0,
    operator TEXT NOT NULL,
    fail_details TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (operator) REFERENCES users(username)
);

-- 索引
CREATE INDEX idx_reviews_status ON account_reviews(status);
CREATE INDEX idx_reviews_creator ON account_reviews(creator);
CREATE INDEX idx_reviews_handler ON account_reviews(current_handler);
CREATE INDEX idx_reviews_deadline ON account_reviews(deadline);
CREATE INDEX idx_audit_review ON audit_logs(review_id);
CREATE INDEX idx_audit_operator ON audit_logs(operator);
```

### 7.3 初始化数据

```sql
-- 演示账号
INSERT INTO users (username, password, role, name) VALUES
('advisor', '123456', 'advisor', '李顾问'),
('specialist', '123456', 'specialist', '王专员'),
('manager', '123456', 'manager', '张经理');

-- 演示单据
INSERT INTO account_reviews 
(order_no, customer_name, id_card, priority, status, creator, current_handler, deadline, responsible_person, exception_tags, audit_remark)
VALUES
('REV202506001', '张三', '310101199001011234', 'high', 'pending', 'advisor', 'specialist', datetime('now', '+3 days'), '李顾问', '[]', '正常开户复核'),
('REV202506002', '李四', '310101199102022345', 'medium', 'processing', 'advisor', 'specialist', datetime('now', '+1 days'), '李顾问', '["缺料"]', '缺少身份证反面'),
('REV202506003', '王五', '310101199203033456', 'low', 'closed', 'advisor', 'manager', datetime('now', '-1 days'), '李顾问', '[]', '已顺利办结'),
('REV202506004', '赵六', '310101199304044567', 'high', 'processing', 'advisor', 'specialist', datetime('now', '-2 days'), '李顾问', '["超时"]', '已超时未处理');

-- 开户资料示例
INSERT INTO account_materials (review_id, id_card_front, id_card_back, bank_card, risk_assessment, account_application) VALUES
(1, 1, 1, 1, 1, 1),
(2, 1, 0, 1, 0, 1),
(3, 1, 1, 1, 1, 1),
(4, 1, 1, 0, 1, 0);

-- 影像资料示例
INSERT INTO image_materials (review_id, signature_photo, scene_photo, id_card_hold_photo, bank_card_hold_photo) VALUES
(1, 1, 1, 1, 1),
(2, 0, 1, 1, 0),
(3, 1, 1, 1, 1),
(4, 1, 0, 1, 1);

-- 复核归档示例
INSERT INTO review_archives (review_id, review_opinion, archive_status, reviewer, review_time) VALUES
(3, '资料齐全，符合开户要求，同意办结', 'completed', 'manager', datetime('now', '-1 days'));

-- 审计日志示例
INSERT INTO audit_logs (review_id, operator, operation, old_status, new_status, remark) VALUES
(1, 'advisor', '创建单据', NULL, 'pending', '批量导入创建'),
(2, 'advisor', '创建单据', NULL, 'pending', '批量导入创建'),
(2, 'specialist', '开始处理', 'pending', 'processing', '领取处理'),
(2, 'specialist', '资料校验', 'processing', 'processing', '发现缺少身份证反面和风险测评'),
(3, 'advisor', '创建单据', NULL, 'pending', '手动创建'),
(3, 'specialist', '开始处理', 'pending', 'processing', '领取处理'),
(3, 'specialist', '资料补全', 'processing', 'processing', '所有资料已补全'),
(3, 'manager', '复核通过', 'processing', 'closed', '顺利办结');
```
