# 中医馆-批量导入后校验理疗服务单系统

围绕理疗排班先运转起来的「中医馆-批量导入后校验理疗服务单系统」。权限设计围绕理疗服务单责任链展开：**理疗服务登记员 → 理疗服务审核主管 → 中医馆复核负责人**，依次承担**补正、办理、归档**。

核心工作台围绕**理疗排班、项目登记、疗效反馈**推进理疗服务单，通知、统计和导出作为辅助入口。

---

## 技术栈

- **前端**：Solid.js + Vite
- **后端**：Rust + Axum
- **数据库**：SQLite（本地文件）
- **前端端口**：3009
- **后端端口**：8009

---

## 项目结构

```
.
├── backend/                    # Rust + Axum 后端
│   ├── src/
│   │   ├── main.rs            # 程序入口
│   │   ├── auth.rs            # JWT 认证、密码哈希
│   │   ├── error.rs           # 统一错误处理
│   │   ├── middleware.rs      # 状态管理、Auth 中间件
│   │   ├── routes.rs          # API 路由定义
│   │   ├── services.rs        # 业务逻辑层
│   │   ├── seed.rs            # SQLite seed 数据
│   │   └── db/
│   │       ├── mod.rs         # 数据库初始化
│   │       ├── models.rs      # 数据模型
│   │       └── migrations.rs  # 建表语句
│   └── Cargo.toml
├── frontend/                  # Solid.js + Vite 前端
│   ├── src/
│   │   ├── index.jsx         # 入口
│   │   ├── App.jsx           # 布局组件
│   │   ├── api.js            # API 客户端
│   │   ├── components/       # 通用组件
│   │   │   ├── Sidebar.jsx
│   │   │   ├── Header.jsx
│   │   │   └── ProtectedRoute.jsx
│   │   ├── pages/            # 页面
│   │   │   ├── Login.jsx
│   │   │   ├── Workbench.jsx
│   │   │   ├── OrderList.jsx
│   │   │   ├── OrderDetail.jsx
│   │   │   ├── ImportPage.jsx
│   │   │   ├── Notifications.jsx
│   │   │   ├── Statistics.jsx
│   │   │   └── ExportPage.jsx
│   │   └── styles/
│   │       └── global.css
│   ├── index.html
│   ├── vite.config.js
│   └── package.json
└── README.md
```

---

## SQLite Seed 数据

系统首次启动时自动建表并写入种子数据：

### 用户表（users）

| 用户名 | 密码 | 姓名 | 角色 | 说明 |
|--------|------|------|------|------|
| registrar | 123456 | 张登记 | 理疗服务登记员 | 负责创建、补正、转办服务单 |
| supervisor | 123456 | 李主管 | 理疗服务审核主管 | 负责办理、回访、驳回 |
| reviewer | 123456 | 王复核 | 中医馆复核负责人 | 负责归档、复核 |
| pharmacy | 123456 | 赵药管 | 药房管理员 | 查看接诊和坐诊记录 |

### 理疗服务单（therapy_service_orders）

预填充 8 条演示数据，覆盖「待分派」「已转办」「已回访」三种状态，包含不同患者、诊断和理疗项目。

### 审计轨迹（audit_trails）

每条服务单都有对应的创建、转办、回访等审计记录。

---

## 四类演示数据

1. **待分派数据**：由登记员创建，等待转办
2. **已转办数据**：登记员转办后，等待审核主管回访
3. **已回访数据**：审核主管回访完成，等待复核负责人归档
4. **批量导入数据**：在导入页面可一键导入演示数据，包含新增、冲突（重复排班）等场景

---

## 角色权限与责任链

```
待分派 ──转办──→ 已转办 ──回访──→ 已回访 ──归档──→ 已归档
   ↑                ↑                ↑
登记员            审核主管         复核负责人
 补正              办理              归档
```

- **理疗服务登记员（registrar）**：创建服务单、编辑待分派服务单、转办、批量导入、补正处理
- **理疗服务审核主管（supervisor）**：查看已转办服务单、回访完成、驳回
- **中医馆复核负责人（reviewer）**：查看已回访服务单、归档
- **药房管理员（pharmacy）**：查看服务单和处理轨迹，可看到接诊助理和坐诊医师的记录

---

## 页面标签

页面标签只出现三类状态：

- **待分派**：待登记员处理
- **已转办**：待审核主管办理
- **已回访**：待复核负责人归档

---

## 核心功能

### 1. 批量导入
- 区分**新增**（无重复）、**覆盖**（冲突后选择覆盖）、**冲突**（存在相同排班）
- 失败记录可**重试**，重试次数会保留
- 导入批次记录完整，可查看每一条的状态

### 2. 补正入口
- 在「批量导入」→「补正处理」标签页
- 列出所有存在失败或冲突的导入批次
- 支持单条重试、覆盖导入
- 重试记录不丢失，保留重试次数

### 3. 审计轨迹
- 每次补正、办理、复核、驳回都有审计记录
- 详情页按时间顺序展示处理轨迹
- 可追溯操作人、操作角色、操作时间、备注

### 4. 通知中心
- 状态变更自动通知相关角色
- 支持全部/未读筛选、全部标记已读
- 点击通知可跳转到对应服务单

### 5. 统计分析
- 全部、待分派、已转办、已回访数量统计
- 今日/本周/本月新增统计
- 状态分布进度条展示

### 6. 数据导出
- 导出 CSV 格式
- 支持按日期范围、状态筛选

---

## 本地运行

### 前置要求

- Rust 工具链（1.70+）
- Node.js（18+）和 npm

### 启动后端（端口 8009）

```bash
cd backend

# 首次运行会自动创建 SQLite 数据库和 seed 数据
cargo run
```

数据库文件默认位置：`backend/tcm_therapy.db`

也可以通过环境变量指定：

```bash
DATABASE_URL=sqlite:./my_db.db cargo run
```

### 启动前端（端口 3009）

```bash
cd frontend

# 安装依赖
npm install

# 启动开发服务器
npm run dev
```

前端开发服务器已配置代理，`/api/*` 请求会转发到 `http://localhost:8009`。

### CORS 白名单

后端已配置为允许所有来源（`Any`），方便本地开发。生产环境请改为指定域名。

接口地址配置：
- 前端通过 `/api` 前缀访问后端
- 开发模式下由 Vite 代理到 `http://localhost:8009`
- 生产部署请在 `frontend/vite.config.js` 中修改目标地址

---

## API 接口一览

### 认证
- `POST /auth/login` - 登录
- `GET /auth/me` - 获取当前用户

### 理疗服务单
- `GET /orders` - 分页列表
- `GET /orders/:id` - 详情（含审计轨迹）
- `POST /orders` - 创建
- `PUT /orders/:id` - 更新
- `POST /orders/:id/process` - 状态流转（transfer/visit/archive/reject）

### 批量导入
- `POST /import` - 批量导入
- `GET /import/batches` - 导入批次列表
- `GET /import/records/:batch_id` - 批次详情
- `POST /import/retry/:record_id` - 重试/覆盖

### 通知
- `GET /notifications` - 通知列表
- `PUT /notifications/:id/read` - 标记已读
- `PUT /notifications/read-all` - 全部已读
- `GET /notifications/unread-count` - 未读数量

### 统计
- `GET /statistics` - 统计数据

---

## 状态流转说明

| 状态 | 值 | 说明 |
|------|----|------|
| 待分派 | pending_assignment | 初始状态，登记员创建后 |
| 已转办 | transferred | 登记员转办后 |
| 已回访 | visited | 审核主管回访后 |
| 已归档 | archived | 复核负责人归档后（列表不显示） |

每次状态变更都会：
1. 更新服务单状态和处理人
2. 写入审计轨迹
3. 通知下一环节相关角色

---

## 数据存储说明

所有数据均存储在本地 SQLite 数据库中，包括：

- 用户账号和角色
- 理疗服务单主数据
- 审计轨迹（每次操作都可查）
- 导入批次和导入记录
- 通知消息

直接查询数据库可验证所有操作记录：

```bash
sqlite3 backend/tcm_therapy.db
```

常用查询：

```sql
-- 查看所有理疗服务单
SELECT order_no, patient_name, status FROM therapy_service_orders;

-- 查看审计轨迹
SELECT * FROM audit_trails ORDER BY created_at DESC;

-- 查看导入批次
SELECT * FROM import_batches ORDER BY created_at DESC;
```
