# 社区团购平台-历史记录追溯团购订单

Community Group-Buying Platform — Historical Record Traceability for Group-Buying Orders

基于**前端 Nuxt 3 + Tailwind CSS**、**后端 Python + Litestar + SQLAlchemy**、**SQLite 本地文件**构建的社区团购订单追溯管理系统。
三条业务线：**团购订单登记**、**过程核验**、**复核归档**。

---

## 目录结构

```
trae-123-5/
├── backend/                          # Python + Litestar 后端
│   ├── app/
│   │   ├── models.py                 # 7 张表：User/GroupOrder/Correction/
│   │   │                             #   ProcessRecord/Attachment/AuditNote/ExceptionReason
│   │   ├── routes/
│   │   │   └── orders.py             # 全部 API（登录/订单CRUD/审核/复核/异常/附件/审计备注）
│   │   ├── services/
│   │   ├── database.py               # SQLAlchemy 引擎 + Session 工厂
│   │   └── auth.py                   # 密码哈希 + Token 生成/解析
│   ├── seed.py                       # 演示数据初始化脚本
│   ├── main.py                       # Litestar 入口（CORS、端口 8005）
│   ├── data/                         # SQLite 数据库文件（seed 后生成）
│   ├── uploads/                      # 附件持久化目录
│   ├── venv/                         # Python 虚拟环境
│   └── requirements.txt
├── frontend/                         # Nuxt 3 前端
│   ├── pages/
│   │   ├── login.vue                 # 登录页（含演示账号快捷登录）
│   │   ├── orders/
│   │   │   ├── index.vue             # 团购订单列表（筛选/角色按钮）
│   │   │   ├── create.vue            # 发起团购订单
│   │   │   ├── [id].vue              # 订单详情（原记录+补录并列/处理记录/附件/审计/异常）
│   │   │   └── [id]/correct.vue      # 补正页面
│   │   ├── verify/index.vue          # 过程核验业务线
│   │   └── archive/index.vue         # 复核归档业务线
│   ├── components/
│   │   ├── SidebarNav.vue            # 侧边栏（角色感知）
│   │   ├── StatusBadge.vue           # 状态徽章
│   │   ├── ExceptionBadge.vue        # 异常徽章
│   │   ├── AuditModal.vue            # 审核弹窗
│   │   ├── ReviewModal.vue           # 复核弹窗
│   │   └── ExceptionModal.vue        # 异常标记弹窗
│   ├── composables/
│   │   ├── useAuth.ts                # 认证状态管理
│   │   └── useApi.ts                 # API 请求封装
│   ├── types/index.ts                # 类型定义 + 枚举字典
│   ├── assets/css/main.css           # 全局样式（CSS 变量）
│   ├── nuxt.config.ts                # Nuxt 配置（端口 3005、API 地址）
│   ├── tailwind.config.js            # Tailwind 自定义配色
│   └── package.json
└── README.md
```

---

## SQLite Seed 与演示账号

### 初始化步骤

```bash
# 1. 进入后端目录
cd backend

# 2. 创建虚拟环境并安装依赖
python3 -m venv venv
source venv/bin/activate   # Windows: venv\Scripts\activate
pip install -r requirements.txt

# 3. 初始化演示数据（重建数据库 + 插入账号 + 4 类订单 + 审计轨迹）
python seed.py
```

### 演示账号

| 用户名 | 密码 | 角色 | 姓名 |
| ------ | ---- | ---- | ---- |
| `registrar` | `registrar123` | 团购登记员 | 张丽 |
| `auditor` | `auditor123` | 团购审核主管 | 王强 |
| `reviewer` | `reviewer123` | 社区团购平台复核负责人 | 李明 |
| `city_manager` | `manager123` | 城市经理 | 赵刚 |

### 四类演示数据

| 订单编号 | 商品 | 状态 | 场景说明 |
| -------- | ---- | ---- | -------- |
| GO20240601001 | 有机蔬菜礼盒 | 已同步 | **正常流程**：登记→审核通过→复核归档，全流程顺利 |
| GO20240602002 | 进口水果拼盘 | 审核通过 | **补正流程**：审核退回→登记员补正（数量30→35）→审核通过，原值与补录值并列展示 |
| GO20240603003 | 冷链海鲜套餐 | 待审核 | **逾期异常**：超过审核时限，标记逾期，待催办 |
| GO20240604004 | 农家土鸡蛋 | 待审核 | **缺证据异常**：缺少团长授权证明，附审计备注 |

### 补正入口

- **列表页**：异常原因为「退回补正」的订单，操作栏显示「补正」按钮
- **详情页**：登记员角色可见「提交补正」操作按钮
- **补正页面**（`/orders/:id/correct`）：勾选需要补正的字段，填写补录值和原因；补正不会覆盖原值，原记录与补录记录在详情页并列展示

---

## 角色与权限（按职责分离）

| 角色 | 可见菜单 | 可执行操作 | 接口权限 |
| ---- | -------- | ---------- | -------- |
| **团购登记员** (registrar) | 订单列表、登记业务线 | 发起订单、提交补正 | `POST /api/orders`、`PUT /api/orders/:id/correct` |
| **团购审核主管** (auditor) | 订单列表、过程核验业务线 | 审核通过/退回补正、标记异常、添加审计备注 | `PUT /api/orders/:id/audit`、`POST /api/orders/:id/exceptions`、`POST /api/orders/:id/audit-notes` |
| **复核负责人** (reviewer) | 订单列表、复核归档业务线 | 复核通过/退回、添加审计备注 | `PUT /api/orders/:id/review`、`POST /api/orders/:id/audit-notes` |
| **城市经理** (city_manager) | 订单列表、复核归档（只读） | 复核前查看团长运营和履约专员记录 | 仅 `GET` 接口 |

> 所有接口通过 Bearer Token 鉴权，并在接口内按角色二次校验，越权操作返回 403。

---

## 状态枚举

| 值 | 显示 | 含义 |
| -- | ---- | ---- |
| `pending` | 待审核 | 登记员已发起，等待审核主管审核 |
| `approved` | 审核通过 | 审核主管已审核通过，等待复核负责人复核 |
| `synced` | 已同步 | 复核负责人复核通过并归档 |

### 异常类型枚举

| 值 | 显示 | 含义 |
| -- | ---- | ---- |
| `missing_evidence` | 缺证据 | 订单缺少必要证明材料 |
| `overdue` | 逾期 | 超过审核时限 |
| `returned_correction` | 退回补正 | 被退回需要补正 |
| `status_conflict` | 状态冲突 | 订单状态与操作不一致 |

---

## 本地启动方式

### 后端服务（端口 8005）

```bash
cd backend
source venv/bin/activate   # Windows: venv\Scripts\activate

# 首次运行：初始化数据
python seed.py

# 启动后端
python main.py
```

- API 地址：http://localhost:8005
- OpenAPI 文档：http://localhost:8005/schema/swagger

### 前端服务（端口 3005）

```bash
cd frontend

# 首次运行：安装依赖
npm install

# 启动前端
npm run dev
```

- 访问地址：http://localhost:3005

### CORS 与请求地址同步

| 项 | 值 |
| -- | -- |
| 前端端口 | `3005` |
| 后端端口 | `8005` |
| 前端 API 基地址 | `nuxt.config.ts` 中 `runtimeConfig.public.apiBase = 'http://localhost:8005'` |
| 后端 CORS | `main.py` 中 `CORSConfig(allow_origins=["http://localhost:3005", "http://127.0.0.1:3005"])` |
| 鉴权方式 | Bearer Token（登录成功后前端保存 token，每次请求注入 `Authorization: Bearer ...`） |

---

## 主要 API 一览

| Method | Path | 说明 | 允许角色 |
| ------ | ---- | ---- | -------- |
| POST | `/api/auth/login` | 登录 | 公开 |
| GET | `/api/users/me` | 当前用户信息 | 所有角色 |
| GET | `/api/orders` | 订单列表（支持状态/关键词筛选） | 所有角色 |
| GET | `/api/orders/:id` | 订单详情（含补录/处理记录/附件/审计/异常） | 所有角色 |
| POST | `/api/orders` | 创建订单 | registrar |
| PUT | `/api/orders/:id/correct` | 补正订单（不覆盖原值） | registrar |
| PUT | `/api/orders/:id/audit` | 审核订单（通过/退回） | auditor |
| PUT | `/api/orders/:id/review` | 复核归档（通过/退回） | reviewer |
| POST | `/api/orders/:id/attachments` | 上传附件 | registrar, auditor |
| GET | `/api/orders/:id/attachments` | 获取附件列表 | 所有角色 |
| POST | `/api/orders/:id/audit-notes` | 添加审计备注 | auditor, reviewer |
| POST | `/api/orders/:id/exceptions` | 标记异常 | auditor |
