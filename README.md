# 供应链金融平台 - 批量导入后校验风险预警单系统

一套支持**追责、退回、复核**的风险预警单全流程管理系统。从客户运营补录风险预警单开始，贯穿登记、核验、归档全链路，按职责拆分接口与页面，状态、证据和异常原因全程同步。

## 技术栈

- **前端**: React 18 + Vite 5 + React Router 6
- **后端**: Python + Django + Django Ninja
- **数据库**: SQLite（项目内本地文件）
- **端口**: 前端 `3004`，后端 `8004`

## 项目结构

```
trae-123-4/
├── backend/                    # 后端 Django 项目
│   ├── scf_platform/          # Django 项目配置
│   │   ├── settings.py        # 配置（含 CORS 白名单）
│   │   ├── urls.py            # 路由入口
│   │   └── wsgi.py
│   ├── risk_warning/          # 风险预警 App
│   │   ├── models.py          # 数据模型
│   │   ├── schemas.py         # Pydantic Schemas
│   │   ├── admin.py           # Django Admin
│   │   ├── api/               # API 接口（按角色拆分）
│   │   │   ├── __init__.py    # 主 API 入口
│   │   │   ├── common.py      # 公共工具函数
│   │   │   ├── registrar.py   # 登记员接口
│   │   │   ├── auditor.py     # 审核主管接口
│   │   │   └── reviewer.py    # 复核负责人接口
│   │   └── management/
│   │       └── commands/
│   │           └── seed_data.py # 演示数据脚本
│   ├── db.sqlite3             # SQLite 数据库文件
│   ├── manage.py
│   └── requirements.txt
├── frontend/                   # 前端 React 项目
│   ├── src/
│   │   ├── App.jsx            # 主应用（角色切换）
│   │   ├── main.jsx           # 入口
│   │   ├── api/client.js      # API 客户端（基址配置）
│   │   ├── pages/             # 角色页面
│   │   │   ├── RegistrarPage.jsx
│   │   │   ├── AuditorPage.jsx
│   │   │   └── ReviewerPage.jsx
│   │   ├── components/        # 公共组件
│   │   │   ├── WarningDetail.jsx
│   │   │   └── CreateWarningModal.jsx
│   │   └── styles/global.css  # 全局样式
│   ├── vite.config.js         # Vite 配置（含代理）
│   ├── index.html
│   └── package.json
└── README.md
```

## 快速开始

### 1. 启动后端服务

```bash
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
python manage.py migrate
python manage.py seed_data    # 导入演示数据
python manage.py runserver 0.0.0.0:8004
```

后端 API 文档: <http://localhost:8004/api/docs>

### 2. 启动前端服务

```bash
cd frontend
npm install
npm run dev
```

前端访问地址: <http://localhost:3004>

## 端口配置

| 服务 | 端口 | 说明 |
|------|------|------|
| 前端 | 3004 | Vite 开发服务器 |
| 后端 | 8004 | Django 开发服务器 |

### CORS 白名单

后端 `scf_platform/settings.py` 中已配置：

```python
CORS_ALLOWED_ORIGINS = [
    'http://localhost:3004',
    'http://127.0.0.1:3004',
]
```

### API 基址

前端 `src/api/client.js` 中配置：

```javascript
const API_BASE = '/api'   // 通过 Vite 代理转发到 http://localhost:8004/api
```

Vite 代理配置（`vite.config.js`）：

```javascript
server: {
  port: 3004,
  proxy: {
    '/api': {
      target: 'http://localhost:8004',
      changeOrigin: true,
    },
  },
}
```

## 角色与权限

系统按职责拆分为三类角色，接口和页面均按角色分离，**无总开关式权限**。

### 演示账号

| 角色 | 账号名称 | 职责 | 入口路径 |
|------|----------|------|----------|
| 风险预警登记员 | 张明 | 发起预警单、补录信息、补正退回的预警单、重新提交 | `/api/registrar/*` |
| 风险预警审核主管 | 李华 | 派发队列、审核办理、添加异常、退回补正、审计备注 | `/api/auditor/*` |
| 供应链金融平台复核负责人 | 王芳 | 复核归档、退回重审、最终收口 | `/api/reviewer/*` |

> 在前端页面顶部角色选择器中切换角色，即可体验不同职责的工作台。

## 主工作区三块组织

主工作区按业务流程划分为三大块，状态、证据和异常原因在各区域间**同步更新**：

1. **风险预警单登记** — 预警单来源追踪、批次、来源、新建/补录
2. **过程核验** — 队列派发、审核办理、异常处理、退回补正
3. **复核归档** — 最终复核、归档关闭、历史追溯

## 队列拆分

按职责拆分为三条队列，状态流转：

- **客户运营补齐材料** → 登记员负责补齐材料
- **风控审核办理** → 审核主管负责审核办理
- **资金经理收口** → 复核负责人负责最终复核归档

## 状态说明

系统仅保留三种核心状态：

| 状态 | 标识 | 说明 |
|------|------|------|
| 待派发 | `pending_dispatch` | 预警单已创建，等待派发至具体队列 |
| 处理中 | `processing` | 已派发，正在某一队列中处理 |
| 已关闭 | `closed` | 复核通过，已归档 |

附加标记（不影响主状态，用于异常识别）：
- `is_overdue` — 已逾期
- `has_material_missing` — 缺材料
- `has_status_conflict` — 状态冲突
- `is_returned` — 已退回

## 线下台账能力

风险预警单线下台账不止存原文，还包含：

- **批次** (`batch_no`) — 按批次分组管理，支持批量导入记录
- **来源** (`source`) — 批量导入 / 手工补录 / 客户运营补录
- **差异** (`variance_count`) — 批量导入时记录差异条数
- **重复回填拦截** (`duplicate_count`) — 批量导入时自动拦截重复数据

对应模型：`BatchImportRecord`（批量导入记录表）

## 四类演示数据

执行 `python manage.py seed_data` 后会生成 10 条预警单，覆盖以下场景：

### 1. 正常流转（已关闭）
- `RW202606100001` 华盛贸易有限公司 - 应收账款逾期预警
- `RW202605200009` 永安建筑工程有限公司 - 项目进度滞后预警

### 2. 缺材料
- `RW202606180003` 恒信科技发展有限公司 - 客户资质变更预警（待派发、缺材料）
- 缺少工商变更证明文件、最新财务报表

### 3. 超时或逾期
- `RW202606050004` 远洋船舶运输有限公司 - 授信额度使用率超标（处理中、已逾期 5 天）
- `RW202606080010` 鼎盛商贸有限公司 - 关联交易异常（退回补正 + 缺材料 + 已逾期）

### 4. 退回补正
- `RW202606190005` 利丰进出口贸易公司 - 交易对手风险预警（待派发、退回补正）
- 缺少交易对手尽调报告、历史交易流水

### 5. 状态冲突
- `RW202606120006` 金源矿业集团 - 担保物价值波动（处理中、状态冲突）
- 风控系统与资金系统状态不一致

### 补正入口

退回补正的预警单在以下位置可找到补正入口：
- **登记员工作台** → 「退回补正」卡片区 / 列表筛选「退回补正」
- 点击预警单进入详情 → 「基本信息」页签 → 「编辑补正」按钮
- 补正完成后 → 「重新提交」按钮重新进入审核流程

## SQLite 数据模型

数据库文件位置: `backend/db.sqlite3`

### 主要数据表

| 表名 | 模型 | 说明 |
|------|------|------|
| `risk_warning` | RiskWarning | 风险预警单主表 |
| `attachment` | Attachment | 附件表 |
| `processing_record` | ProcessingRecord | 处理记录表（全流程审计） |
| `audit_note` | AuditNote | 审计备注表 |
| `exception_reason` | ExceptionReason | 异常原因表 |
| `batch_import_record` | BatchImportRecord | 批量导入记录表 |

### 数据一致性

页面刷新后列表与详情仍然一致，因为：
- 所有数据持久化存储在 SQLite 中
- 列表和详情都从同一数据库读取
- 详情操作后自动刷新列表数据
- 前端每 30 秒自动轮询同步最新状态

## API 接口速览

### 公共接口
- `GET /api/health` — 健康检查
- `GET /api/roles` — 角色列表
- `GET /api/docs` — Swagger 文档

### 登记员接口 (`/api/registrar/*`)
- `GET /role-info` — 角色信息
- `GET /statistics` — 统计数据
- `GET /risk-warnings` — 预警单列表
- `GET /risk-warnings/{id}` — 预警单详情
- `POST /risk-warnings` — 创建预警单
- `PUT /risk-warnings/{id}` — 编辑补正
- `POST /risk-warnings/{id}/resubmit` — 重新提交
- `POST /risk-warnings/{id}/attachments` — 添加附件
- `POST /risk-warnings/{id}/audit-notes` — 添加审计备注

### 审核主管接口 (`/api/auditor/*`)
- `GET /role-info` — 角色信息
- `GET /statistics` — 统计数据
- `GET /risk-warnings` — 预警单列表
- `GET /risk-warnings/{id}` — 预警单详情
- `POST /risk-warnings/{id}/dispatch` — 派发队列
- `POST /risk-warnings/{id}/process` — 办理操作
- `POST /risk-warnings/{id}/return` — 退回补正
- `POST /risk-warnings/{id}/audit-notes` — 添加审计备注
- `POST /risk-warnings/{id}/exceptions` — 添加异常原因

### 复核负责人接口 (`/api/reviewer/*`)
- `GET /role-info` — 角色信息
- `GET /statistics` — 统计数据
- `GET /risk-warnings` — 预警单列表
- `GET /risk-warnings/{id}` — 预警单详情
- `POST /risk-warnings/{id}/review` — 复核操作（通过/退回）
- `POST /risk-warnings/{id}/return` — 复核退回
- `POST /risk-warnings/{id}/audit-notes` — 添加审计备注

## 常用命令

### 后端
```bash
# 数据库迁移
python manage.py makemigrations
python manage.py migrate

# 重置演示数据
python manage.py seed_data

# 创建管理员（可选）
python manage.py createsuperuser

# 启动服务
python manage.py runserver 0.0.0.0:8004
```

### 前端
```bash
# 安装依赖
npm install

# 开发模式
npm run dev

# 构建生产版本
npm run build

# 预览构建结果
npm run preview
```
