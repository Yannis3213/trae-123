# 服装加工厂-月底集中处理外协派工单系统

## 项目简介

本系统是服装加工厂月底集中处理外协派工单的闭环管理系统，实现了外协派工单从登记、过程核验到复核归档的全流程管理。系统支持三类角色权限控制，状态变化、证据补齐和异常说明在页面上联动，确保外协派工单管理的高效性和可追溯性。

## 技术栈

### 前端
- **框架**: Solid.js 1.8
- **构建工具**: Vite 5.0
- **路由**: @solidjs/router 0.13
- **HTTP 客户端**: Axios 1.6
- **日期处理**: Day.js 1.11
- **消息提示**: solid-toast 0.5
- **运行端口**: 3001

### 后端
- **语言**: Go 1.21+
- **路由框架**: Chi v5
- **数据库**: SQLite 3
- **数据库驱动**: mattn/go-sqlite3
- **运行端口**: 8001

### 数据库
- **类型**: SQLite（本地文件存储）
- **数据库文件**: `backend/app.db`

## 系统架构

```
┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│   外协派登记员   │────▶│  外协派审核主管  │────▶│ 服装加工厂复核负 │
│  (发起补正)     │     │   (处理办理)    │     │   责人(归档)    │
└─────────────────┘     └─────────────────┘     └─────────────────┘
          │                       │                       │
          └───────────────────────┼───────────────────────┘
                                  ▼
                        ┌─────────────────┐
                        │  SQLite 数据库  │
                        │  (app.db)       │
                        └─────────────────┘
```

## 业务流程

### 主流程三段式
1. **外协派工单登记**（外协派登记员）
   - 创建外协派工单
   - 编辑工单信息
   - 提交核验

2. **过程核验**（外协派审核主管）
   - 开始核验
   - 通过核验 / 退回补正
   - 标记异常（缺料、逾期）
   - 提交复核

3. **复核归档**（服装加工厂复核负责人）
   - 复核工单
   - 通过复核（归档）
   - 标记状态冲突
   - 标记逾期

### 状态流转图
```
已登记(registered)
    │
    ▼
待核验(pending_check)
    │
    ▼
核验中(checking) ───────┐
    │                   │
    ├───────────┐       │
    │           ▼       │
    │       缺料(shortage)
    │           │       │
    │           ▼       │
    │       逾期(overdue)
    │           │       │
    │           ▼       │
    │       状态冲突(conflict)
    │           │       │
    ▼           │       │
核验通过(checked) ◀─────┘
    │
    ▼
待复核(pending_review)
    │
    ▼
已归档(archived)

退回补正(returned) ──▶ 重新提交核验
```

### 五类数据类型
| 数据类型 | 说明 | 场景 |
|---------|------|------|
| 顺利(smooth) | 正常流转的工单 | 流程顺畅，无异常 |
| 缺料(shortage) | 物料短缺异常 | 核验过程中发现缺料 |
| 超时(overdue) | 超过截止日期 | 未在截止日期前完成 |
| 退回补正(returned) | 需要补正信息 | 核验不通过，退回登记员 |
| 状态冲突(conflict) | 状态不一致 | 复核时发现状态冲突 |

## 数据库初始化

### 自动初始化
系统启动时会自动完成以下操作：
1. 创建数据库文件 `backend/app.db`
2. 创建所有数据表
3. 加载演示数据（10条工单、5个异常、41条审计日志）

### 数据表结构

#### users（用户表）
| 字段 | 类型 | 说明 |
|------|------|------|
| id | INTEGER PRIMARY KEY | 用户ID |
| username | VARCHAR(50) UNIQUE | 用户名 |
| password | VARCHAR(100) | 密码 |
| name | VARCHAR(50) | 姓名 |
| role | VARCHAR(20) | 角色 |
| created_at | DATETIME | 创建时间 |

#### outsourcing_orders（外协派工单表）
| 字段 | 类型 | 说明 |
|------|------|------|
| id | INTEGER PRIMARY KEY | 工单ID |
| order_no | VARCHAR(50) UNIQUE | 工单号 |
| style_name | VARCHAR(100) | 款式名称 |
| quantity | INTEGER | 数量 |
| unit_price | DECIMAL(10,2) | 单价 |
| total_amount | DECIMAL(12,2) | 总金额 |
| supplier | VARCHAR(100) | 供应商 |
| delivery_date | DATE | 交货日期 |
| deadline | DATETIME | 截止日期 |
| status | VARCHAR(30) | 状态 |
| data_type | VARCHAR(20) | 数据类型 |
| current_group | VARCHAR(20) | 分组(normal/expiring/overdue) |
| registrar_id | INTEGER | 登记员ID |
| supervisor_id | INTEGER | 主管ID |
| reviewer_id | INTEGER | 复核人ID |
| remark | TEXT | 备注 |
| created_at | DATETIME | 创建时间 |
| updated_at | DATETIME | 更新时间 |

#### order_evidence（工单凭证表）
| 字段 | 类型 | 说明 |
|------|------|------|
| id | INTEGER PRIMARY KEY | 凭证ID |
| order_id | INTEGER | 工单ID |
| type | VARCHAR(50) | 凭证类型 |
| url | VARCHAR(255) | 凭证URL |
| description | TEXT | 描述 |
| uploaded_by | INTEGER | 上传人ID |
| created_at | DATETIME | 创建时间 |

#### order_exceptions（工单异常表）
| 字段 | 类型 | 说明 |
|------|------|------|
| id | INTEGER PRIMARY KEY | 异常ID |
| order_id | INTEGER | 工单ID |
| type | VARCHAR(20) | 异常类型 |
| description | TEXT | 异常描述 |
| resolved | BOOLEAN | 是否已解决 |
| resolved_at | DATETIME | 解决时间 |
| reported_by | INTEGER | 报告人ID |
| created_at | DATETIME | 创建时间 |

#### order_corrections（工单补正表）
| 字段 | 类型 | 说明 |
|------|------|------|
| id | INTEGER PRIMARY KEY | 补正ID |
| order_id | INTEGER | 工单ID |
| type | VARCHAR(50) | 补正类型 |
| description | TEXT | 补正说明 |
| correction_content | TEXT | 补正内容 |
| handled | BOOLEAN | 是否已处理 |
| handled_at | DATETIME | 处理时间 |
| requested_by | INTEGER | 请求人ID |
| handled_by | INTEGER | 处理人ID |
| created_at | DATETIME | 创建时间 |

#### audit_logs（审计日志表）
| 字段 | 类型 | 说明 |
|------|------|------|
| id | INTEGER PRIMARY KEY | 日志ID |
| order_id | INTEGER | 工单ID |
| user_id | INTEGER | 操作人ID |
| user_name | VARCHAR(50) | 操作人姓名 |
| action | VARCHAR(50) | 操作类型 |
| old_status | VARCHAR(30) | 原状态 |
| new_status | VARCHAR(30) | 新状态 |
| remark | TEXT | 备注 |
| created_at | DATETIME | 创建时间 |

## 演示账号

系统预置了三个演示账号，密码均为 `123456`：

| 用户名 | 角色 | 角色标签 | 姓名 | 权限说明 |
|--------|------|----------|------|----------|
| registrar | registrar | 外协派登记员 | 张跟单 | 创建、编辑、提交核验、处理补正 |
| supervisor | supervisor | 外协派审核主管 | 李主管 | 开始核验、通过核验、退回补正、标记缺料/逾期、提交复核、批量操作 |
| reviewer | reviewer | 服装加工厂复核负责人 | 王厂长 | 通过复核、标记状态冲突、标记逾期、批量操作 |

### 快速登录
1. 打开系统登录页：http://localhost:3001/login
2. 点击演示账号按钮快速填充
3. 输入密码 `123456` 登录

## 异常样例

系统预置了5个异常样例，覆盖所有异常类型：

### 1. 缺料异常
- **工单**: WX2024060003（夏季连衣裙 1500件）
- **类型**: shortage（缺料）
- **描述**: 缺少蕾丝面料500米，预计3天后到货
- **状态**: 核验中 → 缺料

### 2. 逾期异常
- **工单**: WX2024060004（商务西装 800件）
- **类型**: overdue（逾期）
- **描述**: 供应商反馈生产线故障，需延期5天交付
- **状态**: 核验通过 → 逾期

### 3. 退回补正
- **工单**: WX2024060005（休闲裤 2000条）
- **类型**: returned（退回补正）
- **描述**: 缺少面料检验报告，需补充
- **状态**: 核验中 → 已退回

### 4. 状态冲突
- **工单**: WX2024060007（羽绒服 600件）
- **类型**: conflict（状态冲突）
- **描述**: 系统状态与实际进度不符，已完成80%但系统显示核验中
- **状态**: 待复核 → 状态冲突

### 5. 多异常叠加
- **工单**: WX2024060010（儿童套装 1200套）
- **类型**: 缺料 → 逾期 → 状态冲突
- **描述**: 先缺料导致逾期，后发现系统状态冲突
- **状态**: 核验中 → 缺料 → 逾期 → 状态冲突

## 本地运行说明

### 前置要求
- Node.js >= 16.0.0
- Go >= 1.21.0
- SQLite 3（已内置在 Go 驱动中）

### 配置说明

#### CORS 白名单配置
- **配置文件**: `backend/middleware/middleware.go` (第34行)
- **默认值**: `http://localhost:3001`
- **如需修改**: 更改 `Access-Control-Allow-Origin` 头部值

```go
w.Header().Set("Access-Control-Allow-Origin", "http://localhost:3001")
```

#### 前端接口地址配置
- **配置文件**: `frontend/src/api/index.js` (第4行)
- **默认值**: `http://localhost:8001/api`
- **如需修改**: 更改 `baseURL` 值

```javascript
baseURL: 'http://localhost:8001/api'
```

#### 端口配置
- **前端端口**: 3001（配置文件: `frontend/vite.config.js`, `frontend/package.json`）
- **后端端口**: 8001（配置文件: `backend/main.go`）

### 步骤 1：启动后端服务

```bash
# 进入后端目录
cd /Users/kuzhiluoya/Desktop/zqzl/yannis3213/trae-123-1/backend

# 安装依赖（首次运行）
go mod download

# 编译
go build -o server main.go

# 运行
./server
```

后端服务启动成功后会显示：
```
2024/06/19 10:30:00 Database initialized successfully
2024/06/19 10:30:00 Demo data loaded successfully
2024/06/19 10:30:00 Server starting on port 8001...
```

### 步骤 2：启动前端服务

```bash
# 进入前端目录
cd /Users/kuzhiluoya/Desktop/zqzl/yannis3213/trae-123-1/frontend

# 安装依赖（首次运行）
npm install

# 启动开发服务器
npm run dev
```

前端服务启动成功后会显示：
```
  ➜  Local:   http://localhost:3001/
  ➜  Network: use --host to expose
```

### 步骤 3：访问系统

打开浏览器访问：http://localhost:3001

### 生产构建

```bash
# 前端构建
cd frontend
npm run build

# 构建产物位于 frontend/dist 目录
```

## API 接口文档

### 认证接口
| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| POST | /api/auth/login | 登录 | 公开 |

### 工单接口
| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| GET | /api/orders | 获取工单列表 | 已登录 |
| GET | /api/orders/{id} | 获取工单详情 | 已登录 |
| POST | /api/orders | 创建工单 | 登记员 |
| PUT | /api/orders/{id} | 更新工单 | 登记员 |
| DELETE | /api/orders/{id} | 删除工单 | 登记员 |

### 状态流转接口
| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| POST | /api/orders/{id}/submit | 提交核验 | 登记员 |
| POST | /api/orders/{id}/start-check | 开始核验 | 主管 |
| POST | /api/orders/{id}/pass-check | 通过核验 | 主管 |
| POST | /api/orders/{id}/return | 退回补正 | 主管 |
| POST | /api/orders/{id}/mark-shortage | 标记缺料 | 主管 |
| POST | /api/orders/{id}/mark-overdue | 标记逾期 | 主管/厂长 |
| POST | /api/orders/{id}/submit-review | 提交复核 | 主管 |
| POST | /api/orders/{id}/pass-review | 通过复核 | 厂长 |
| POST | /api/orders/{id}/mark-conflict | 标记冲突 | 厂长 |

### 其他接口
| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| POST | /api/orders/batch | 批量操作 | 主管/厂长 |
| POST | /api/orders/{id}/evidence | 上传凭证 | 已登录 |
| POST | /api/orders/{id}/corrections/{cid}/handle | 处理补正 | 登记员 |
| GET | /api/orders/{id}/audit-logs | 获取操作记录 | 已登录 |
| GET | /api/statistics | 获取统计数据 | 已登录 |
| GET | /api/audit-logs | 获取审计日志 | 已登录 |

## 功能特性

### 1. 角色权限控制
- 每个页面和按钮根据当前角色动态显示
- 后端接口级别的权限校验
- 未授权操作自动拦截

### 2. 状态联动
- 状态变化实时同步到列表、详情、统计
- 操作记录完整记录每次状态变更
- 异常和补正信息与工单状态联动

### 3. 临期/逾期分组
- 工单自动按正常/临期/逾期分组
- 筛选条件本地持久化，刷新不丢失
- 分组可展开/折叠

### 4. 批量操作
- 支持批量通过核验
- 支持批量提交复核
- 支持批量标记缺料/逾期
- 操作结果区分成功/失败

### 5. 审计追踪
- 每次操作自动记录审计日志
- 记录操作人、操作时间、新旧状态
- 支持按工单、按用户筛选

### 6. 数据持久化
- 筛选条件存储在 localStorage
- 用户登录状态持久化
- 分页信息刷新不丢失

### 7. 响应式设计
- 适配桌面端和移动端
- 清晰的视觉层次
- 统一的设计语言

## 目录结构

```
trae-123-1/
├── backend/                    # 后端 Go 项目
│   ├── database/               # 数据库相关
│   │   └── database.go         # 数据库初始化、表创建、演示数据
│   ├── handlers/               # 业务处理层
│   │   └── handlers.go         # API 处理函数
│   ├── middleware/             # 中间件
│   │   └── middleware.go       # CORS、认证、权限中间件
│   ├── models/                 # 数据模型
│   │   └── models.go           # 结构体和常量定义
│   ├── routes/                 # 路由配置
│   │   └── routes.go           # 路由定义
│   ├── main.go                 # 应用入口
│   ├── go.mod                  # Go 模块定义
│   ├── go.sum                  # 依赖锁文件
│   ├── server                  # 编译后的可执行文件
│   └── app.db                  # SQLite 数据库文件
├── frontend/                   # 前端 Solid.js 项目
│   ├── src/
│   │   ├── api/                # API 接口
│   │   │   └── index.js        # Axios 实例和接口封装
│   │   ├── components/         # 公共组件
│   │   │   ├── Layout.jsx      # 布局组件
│   │   │   └── index.jsx       # 组件导出
│   │   ├── pages/              # 页面组件
│   │   │   ├── Login.jsx       # 登录页
│   │   │   ├── OrderList.jsx   # 工单列表
│   │   │   ├── OrderDetail.jsx # 工单详情
│   │   │   ├── OrderForm.jsx   # 创建/编辑工单
│   │   │   ├── ReturnForm.jsx  # 退回补正
│   │   │   ├── ExceptionForm.jsx # 标记异常
│   │   │   ├── CorrectionForm.jsx # 处理补正
│   │   │   ├── Statistics.jsx  # 统计看板
│   │   │   ├── AuditLogs.jsx   # 操作记录
│   │   │   └── index.jsx       # 页面导出
│   │   ├── store/              # 状态管理
│   │   │   └── index.js        # 响应式状态
│   │   ├── types/              # 类型定义
│   │   │   └── types.ts        # TypeScript 类型
│   │   ├── utils/              # 工具函数
│   │   │   └── index.js        # 通用工具
│   │   ├── App.jsx             # 应用根组件
│   │   ├── main.jsx            # 应用入口
│   │   └── index.css           # 全局样式
│   ├── index.html              # HTML 模板
│   ├── package.json            # 前端依赖
│   ├── package-lock.json       # 依赖锁文件
│   └── vite.config.js          # Vite 配置
├── .gitignore                  # Git 忽略文件
└── README.md                   # 项目说明文档
```

## 常见问题

### 1. 后端启动失败，提示端口被占用
```bash
# 查看端口占用
lsof -i :8001

# 杀掉占用进程
kill -9 <PID>
```

### 2. 前端启动失败，提示端口被占用
```bash
# 查看端口占用
lsof -i :3001

# 杀掉占用进程
kill -9 <PID>
```

### 3. 跨域问题
确保 `backend/middleware/middleware.go` 中的 CORS 配置与前端地址一致。

### 4. 数据库损坏
删除 `backend/app.db` 文件，重新启动后端服务会自动重建数据库。

### 5. 演示数据不完整
删除 `backend/app.db` 文件，重新启动后端服务会重新加载演示数据。

## 开发说明

### 后端开发
```bash
cd backend
go run main.go  # 直接运行，无需编译
```

### 前端开发
```bash
cd frontend
npm run dev    # 启动开发服务器，支持热更新
```

### 代码规范
- 后端：遵循 Go 官方代码规范
- 前端：Solid.js 组件使用函数式风格，状态管理使用 createSignal
- 数据库操作：使用参数化查询，防止 SQL 注入

## License

MIT
