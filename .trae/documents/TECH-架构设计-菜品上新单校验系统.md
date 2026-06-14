## 1. 架构设计

```mermaid
graph LR
    subgraph "前端层 (端口 3009)"
        A["Astro 静态渲染"] --> B["React Islands 交互组件"]
        B --> C["列表筛选组件"]
        B --> D["详情页编辑组件"]
        B --> E["批量操作组件"]
        B --> F["角色切换组件"]
    end
    
    subgraph "后端层 (端口 8009)"
        G["Express 服务器"] --> H["认证中间件"]
        H --> I["权限校验中间件"]
        I --> J["状态/版本校验中间件"]
        J --> K["业务控制器"]
        K --> L["服务层"]
        L --> M["数据访问层"]
    end
    
    subgraph "数据层 (本地文件)"
        N["SQLite 数据库"] --> O["菜品上新单表"]
        N --> P["附件表"]
        N --> Q["处理记录表"]
        N --> R["审计备注表"]
        N --> S["异常原因表"]
        N --> T["导入批次表"]
    end
    
    C --> G
    D --> G
    E --> G
    F --> G
    M --> N
```

## 2. 技术选型说明

- **前端**：Astro 4 + React 18 Islands + TypeScript
  - Astro 负责页面路由和静态渲染，首屏性能优化
  - React Islands 负责交互组件（列表筛选、表单编辑、批量操作）
  - 前端端口固定：3009
  - 前端请求地址：`http://localhost:8009/api`
  
- **后端**：Node.js + Express 4 + TypeScript
  - Express 提供 RESTful API
  - 中间件链：CORS → 认证 → 权限 → 状态校验 → 业务逻辑
  - 后端监听端口：8009
  - CORS 白名单：`http://localhost:3009`
  
- **数据库**：SQLite 3 (better-sqlite3)
  - 本地文件存储：`./backend/data/dish_verification.db`
  - 无需额外数据库服务，开箱即用

## 3. 路由定义

| 前端路由 | 页面用途 |
|---------|---------|
| /login | 登录页，支持角色切换 |
| /dashboard | 统计概览页 |
| /orders | 菜品上新单列表页 |
| /orders/new | 新建菜品上新单 |
| /orders/:id | 菜品上新单详情页 |
| /import | 批量导入页 |

| 后端API路由 | 方法 | 用途 |
|------------|------|------|
| /api/auth/login | POST | 用户登录 |
| /api/orders | GET | 获取单据列表（支持筛选） |
| /api/orders | POST | 创建单据 |
| /api/orders/:id | GET | 获取单据详情 |
| /api/orders/:id | PUT | 更新单据（带版本校验） |
| /api/orders/:id/submit | POST | 提交审核（店长） |
| /api/orders/:id/verify | POST | 核验处理（品控专员） |
| /api/orders/:id/review | POST | 复核归档（营运经理） |
| /api/orders/:id/reject | POST | 退回补正 |
| /api/orders/batch | POST | 批量处理 |
| /api/orders/:id/records | GET | 获取处理记录 |
| /api/import | POST | 批量导入离线台账 |
| /api/import/:batchId | GET | 查询导入批次详情 |
| /api/orders/:id/attachments | POST | 上传证据附件 |

## 4. API 数据结构定义

```typescript
// 单据状态枚举
type OrderStatus = 'DRAFT' | 'PENDING_SUBMIT' | 'PENDING_VERIFY' | 
                   'VERIFIED' | 'PENDING_REVIEW' | 'ARCHIVED' | 
                   'REJECTED' | 'EXCEPTION';

// 优先级枚举
type Priority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

// 用户角色枚举
type UserRole = 'STORE_MANAGER' | 'QC_SPECIALIST' | 'OPERATIONS_MANAGER';

// 菜品上新单
interface DishOrder {
  id: string;
  orderNo: string;
  title: string;
  status: OrderStatus;
  priority: Priority;
  creatorId: string;
  creatorName: string;
  currentHandlerId: string;
  currentHandlerName: string;
  deadline: string;
  version: number;
  
  // 菜单上新字段
  dishName: string;
  dishCategory: string;
  recipe: string;
  dishImage: string;
  
  // 价格审批字段
  costPrice: number;
  salePrice: number;
  grossMargin: number;
  promotionStrategy: string;
  
  // 门店发布字段
  storeScope: string[];
  launchDate: string;
  salePeriod: string;
  
  createdAt: string;
  updatedAt: string;
}

// 处理记录
interface ProcessRecord {
  id: string;
  orderId: string;
  operatorId: string;
  operatorName: string;
  operatorRole: UserRole;
  action: string;
  fromStatus: OrderStatus;
  toStatus: OrderStatus;
  remark: string;
  createdAt: string;
}

// 附件证据
interface Attachment {
  id: string;
  orderId: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  uploadedBy: string;
  uploadedAt: string;
  evidenceType: 'MENU' | 'PRICE' | 'STORE' | 'OTHER';
}

// 异常原因
interface ExceptionReason {
  id: string;
  orderId: string;
  type: 'MISSING_EVIDENCE' | 'STATUS_CONFLICT' | 'VERSION_EXPIRED' | 
        'PERMISSION_DENIED' | 'TIME_OUT' | 'DATA_CONFLICT';
  message: string;
  operatorId: string;
  createdAt: string;
  resolved: boolean;
}

// 导入批次
interface ImportBatch {
  id: string;
  batchNo: string;
  source: string;
  totalCount: number;
  successCount: number;
  failCount: number;
  importedBy: string;
  importedAt: string;
  conflicts: ImportConflict[];
}

// 批量处理请求
interface BatchProcessRequest {
  ids: string[];
  action: 'SUBMIT' | 'VERIFY' | 'REVIEW' | 'REJECT';
  remark?: string;
}

// 批量处理结果
interface BatchProcessResult {
  success: BatchResultItem[];
  failed: BatchResultItem[];
}

interface BatchResultItem {
  id: string;
  orderNo: string;
  success: boolean;
  message: string;
}
```

## 5. 服务器架构分层

```mermaid
graph TD
    A["HTTP 请求"] --> B["CORS 中间件"]
    B --> C["认证中间件"]
    C --> D["权限校验中间件"]
    D --> E["状态/版本校验中间件"]
    E --> F["Controller 控制器"]
    F --> G["Service 服务层"]
    G --> H["Repository 数据访问层"]
    H --> I["SQLite 数据库"]
    
    E --> J["校验失败返回"]
    J --> K["异常原因记录"]
    K --> I
```

**各层职责**：
- **中间件层**：统一处理跨域、认证、权限、状态冲突检测
- **Controller 层**：参数校验、请求响应格式化
- **Service 层**：业务逻辑、状态流转规则、证据校验
- **Repository 层**：数据持久化、事务管理、SQL 封装

## 6. 数据模型

### 6.1 ER 图

```mermaid
erDiagram
    USER ||--o{ DISH_ORDER : creates
    USER ||--o{ PROCESS_RECORD : operates
    DISH_ORDER ||--o{ PROCESS_RECORD : has
    DISH_ORDER ||--o{ ATTACHMENT : has
    DISH_ORDER ||--o{ EXCEPTION_REASON : has
    IMPORT_BATCH ||--o{ DISH_ORDER : generates
    USER ||--o{ IMPORT_BATCH : imports
    
    USER {
        string id PK
        string username
        string password
        string role
        string name
        string store
    }
    
    DISH_ORDER {
        string id PK
        string orderNo UK
        string title
        string status
        string priority
        string creatorId FK
        string currentHandlerId FK
        datetime deadline
        int version
        string dishName
        string dishCategory
        text recipe
        string dishImage
        decimal costPrice
        decimal salePrice
        decimal grossMargin
        text promotionStrategy
        text storeScope
        date launchDate
        string salePeriod
        string importBatchId FK
        datetime createdAt
        datetime updatedAt
    }
    
    ATTACHMENT {
        string id PK
        string orderId FK
        string fileName
        string fileType
        int fileSize
        string filePath
        string evidenceType
        string uploadedBy FK
        datetime uploadedAt
    }
    
    PROCESS_RECORD {
        string id PK
        string orderId FK
        string operatorId FK
        string operatorRole
        string action
        string fromStatus
        string toStatus
        text remark
        datetime createdAt
    }
    
    EXCEPTION_REASON {
        string id PK
        string orderId FK
        string type
        text message
        string operatorId FK
        boolean resolved
        datetime createdAt
    }
    
    IMPORT_BATCH {
        string id PK
        string batchNo UK
        string source
        int totalCount
        int successCount
        int failCount
        string importedBy FK
        datetime importedAt
        text conflictDetails
    }
```

### 6.2 DDL 语句

```sql
-- 用户表
CREATE TABLE IF NOT EXISTS USER (
  id TEXT PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  password TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('STORE_MANAGER', 'QC_SPECIALIST', 'OPERATIONS_MANAGER')),
  name TEXT NOT NULL,
  store TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 菜品上新单表
CREATE TABLE IF NOT EXISTS DISH_ORDER (
  id TEXT PRIMARY KEY,
  order_no TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'PENDING_SUBMIT', 'PENDING_VERIFY', 'VERIFIED', 'PENDING_REVIEW', 'ARCHIVED', 'REJECTED', 'EXCEPTION')),
  priority TEXT NOT NULL DEFAULT 'MEDIUM' CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH', 'URGENT')),
  creator_id TEXT NOT NULL,
  creator_name TEXT NOT NULL,
  current_handler_id TEXT NOT NULL,
  current_handler_name TEXT NOT NULL,
  deadline DATETIME,
  version INTEGER NOT NULL DEFAULT 1,
  dish_name TEXT,
  dish_category TEXT,
  recipe TEXT,
  dish_image TEXT,
  cost_price DECIMAL(10,2),
  sale_price DECIMAL(10,2),
  gross_margin DECIMAL(5,2),
  promotion_strategy TEXT,
  store_scope TEXT,
  launch_date DATE,
  sale_period TEXT,
  import_batch_id TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (creator_id) REFERENCES USER(id),
  FOREIGN KEY (current_handler_id) REFERENCES USER(id),
  FOREIGN KEY (import_batch_id) REFERENCES IMPORT_BATCH(id)
);

-- 附件表
CREATE TABLE IF NOT EXISTS ATTACHMENT (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_type TEXT NOT NULL,
  file_size INTEGER NOT NULL,
  file_path TEXT NOT NULL,
  evidence_type TEXT NOT NULL CHECK (evidence_type IN ('MENU', 'PRICE', 'STORE', 'OTHER')),
  uploaded_by TEXT NOT NULL,
  uploaded_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (order_id) REFERENCES DISH_ORDER(id),
  FOREIGN KEY (uploaded_by) REFERENCES USER(id)
);

-- 处理记录表
CREATE TABLE IF NOT EXISTS PROCESS_RECORD (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  operator_id TEXT NOT NULL,
  operator_name TEXT NOT NULL,
  operator_role TEXT NOT NULL,
  action TEXT NOT NULL,
  from_status TEXT NOT NULL,
  to_status TEXT NOT NULL,
  remark TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (order_id) REFERENCES DISH_ORDER(id),
  FOREIGN KEY (operator_id) REFERENCES USER(id)
);

-- 异常原因表
CREATE TABLE IF NOT EXISTS EXCEPTION_REASON (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('MISSING_EVIDENCE', 'STATUS_CONFLICT', 'VERSION_EXPIRED', 'PERMISSION_DENIED', 'TIME_OUT', 'DATA_CONFLICT', 'DUPLICATE_SUBMIT')),
  message TEXT NOT NULL,
  operator_id TEXT NOT NULL,
  resolved BOOLEAN DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (order_id) REFERENCES DISH_ORDER(id),
  FOREIGN KEY (operator_id) REFERENCES USER(id)
);

-- 导入批次表
CREATE TABLE IF NOT EXISTS IMPORT_BATCH (
  id TEXT PRIMARY KEY,
  batch_no TEXT UNIQUE NOT NULL,
  source TEXT NOT NULL,
  total_count INTEGER NOT NULL DEFAULT 0,
  success_count INTEGER NOT NULL DEFAULT 0,
  fail_count INTEGER NOT NULL DEFAULT 0,
  imported_by TEXT NOT NULL,
  conflict_details TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (imported_by) REFERENCES USER(id)
);

-- 索引
CREATE INDEX IF NOT EXISTS idx_order_status ON DISH_ORDER(status);
CREATE INDEX IF NOT EXISTS idx_order_handler ON DISH_ORDER(current_handler_id);
CREATE INDEX IF NOT EXISTS idx_order_creator ON DISH_ORDER(creator_id);
CREATE INDEX IF NOT EXISTS idx_order_deadline ON DISH_ORDER(deadline);
CREATE INDEX IF NOT EXISTS idx_record_order ON PROCESS_RECORD(order_id);
CREATE INDEX IF NOT EXISTS idx_attachment_order ON ATTACHMENT(order_id);
CREATE INDEX IF NOT EXISTS idx_exception_order ON EXCEPTION_REASON(order_id);
```

## 7. 核心校验逻辑

### 7.1 状态流转校验

| 当前状态 | 操作 | 目标状态 | 允许角色 | 必填证据 |
|---------|------|---------|----------|----------|
| DRAFT | 提交 | PENDING_VERIFY | 门店店长 | 菜单上新字段完整 |
| PENDING_VERIFY | 核验通过 | PENDING_REVIEW | 品控专员 | 菜单+价格证据齐全 |
| PENDING_VERIFY | 退回 | REJECTED | 品控专员 | 异常原因说明 |
| REJECTED | 重新提交 | PENDING_VERIFY | 门店店长 | 补正后的材料 |
| PENDING_REVIEW | 复核通过 | ARCHIVED | 营运经理 | 所有区域核验完成 |
| PENDING_REVIEW | 退回 | REJECTED | 营运经理 | 异常原因说明 |

### 7.2 版本控制机制

每次更新单据时必须携带当前版本号，后端校验：
1. 数据库版本 == 请求版本 → 允许更新，版本号+1
2. 数据库版本 > 请求版本 → 拒绝更新，返回 VERSION_EXPIRED 异常
3. 更新操作使用乐观锁，防止并发覆盖

### 7.3 批量处理校验

批量操作逐条校验，每条独立事务：
- 校验当前登录角色是否有权限执行该操作
- 校验每条单据当前状态是否允许该操作
- 校验每条单据版本号是否有效
- 校验必填证据是否齐全
- 成功/失败分别返回，支持失败项单独重试
