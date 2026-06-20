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
│   │   │   ├── CreateWarningModal.jsx
│   │   │   ├── BatchLedgerPage.jsx       # 批次台账管理
│   │   │   └── DuplicateInterceptionPage.jsx  # 重复回填拦截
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

## 批量导入后校验台账 - 完整业务链路

### 四层可追溯数据结构

```
批量导入记录 (BatchImportRecord)
        ↓
  批次明细 (BatchDetail) — 按行存储原始数据
        ↓
┌───────┴───────┐
↓               ↓
差异记录      重复拦截记录
(VarianceRecord)  (DuplicateRecord)
    └─ 多对多关联: 附件、处理记录、审计备注
    └─ 关联风险预警单 (RiskWarning)
```

### 核心能力

| 模块 | 说明 |
|------|------|
| **批次台账** | 按批次分组管理，展示导入统计（成功/失败/差异/重复），支持批次详情穿透查询 |
| **批次明细** | 每行导入数据的完整记录，包含原始行数据、处理状态、关联预警单 |
| **差异项记录** | 记录字段值差异、证据差异、缺失字段差异，支持原值/新值对比 |
| **重复回填拦截** | 按客户名称、客户+类型、统一社会信用代码三种规则拦截，支持四种处置方式 |
| **处置规则** | 保留现有、覆盖现有、新建预警单、合并记录 |
| **台账联动** | 预警单详情中自动展示关联的批次明细、差异记录、重复拦截记录 |

### 新增数据模型

| 表名 | 模型 | 说明 |
|------|------|------|
| `batch_detail` | `BatchDetail` | 批次明细表 - 每行导入数据 |
| `variance_record` | `VarianceRecord` | 差异记录表 - 字段值/证据/缺失字段差异 |
| `duplicate_record` | `DuplicateRecord` | 重复拦截记录表 - 重复回填拦截处置 |

### 差异类型

- `field_value` — 字段值差异（如预警类型、客户名称）
- `evidence` — 证据内容差异
- `missing_field` — 缺失字段差异
- `structure` — 数据结构差异

### 重复规则

- `customer_name` — 按客户名称匹配
- `customer_name_and_type` — 按客户名称 + 预警类型匹配
- `customer_credit_code` — 按统一社会信用代码匹配

### 处置方式

- `keep_existing` — 保留现有（忽略导入）
- `overwrite` — 覆盖现有（更新字段值或追加证据）
- `create_new` — 新建预警单
- `merge` — 合并记录（同一主体更名等场景）

## 四类演示数据（含台账联动）

执行 `python manage.py seed_data` 后会生成完整演示数据：

### 一、风险预警单演示数据（10条）

#### 1. 正常流转（已关闭）
- `RW202606100001` 华盛贸易有限公司 - 应收账款逾期预警
- `RW202605200009` 永安建筑工程有限公司 - 项目进度滞后预警

#### 2. 缺材料
- `RW202606180003` 恒信科技发展有限公司 - 客户资质变更预警（待派发、缺材料）
- 缺少工商变更证明文件、最新财务报表

#### 3. 超时或逾期
- `RW202606050004` 远洋船舶运输有限公司 - 授信额度使用率超标（处理中、已逾期 5 天）
- `RW202606080010` 鼎盛商贸有限公司 - 关联交易异常（退回补正 + 缺材料 + 已逾期）

#### 4. 退回补正
- `RW202606190005` 利丰进出口贸易公司 - 交易对手风险预警（待派发、退回补正）
- 缺少交易对手尽调报告、历史交易流水

#### 5. 状态冲突
- `RW202606120006` 金源矿业集团 - 担保物价值波动（处理中、状态冲突）
- 风控系统与资金系统状态不一致

### 二、台账演示数据（3个批次 + 13条明细）

#### 批次 1：`BATCH20260610001`（已完成，含差异和重复）
- 5 条明细：3 成功、1 差异、1 重复
- **差异记录**：`RW202606100001` 华盛贸易 - 缺失字段差异（风险等级自动提升）
- **重复拦截**：`RW202606100001` 华盛贸易 - 按客户名称重复，处置：保留现有

#### 批次 2：`BATCH20260612002`（已完成，含差异）
- 4 条明细：3 成功、1 差异
- **差异记录**：`RW202606120006` 金源矿业 - 预警类型差异（"担保物减值预警" → "担保物价值波动"），处置：覆盖现有

#### 批次 3：`BATCH20260618003`（处理中，含差异和重复）
- 4 条明细：2 成功、1 差异、1 重复、1 待处理
- **差异记录**：`RW202606180008` 明辉电子 - 客户名称差异，处置：合并记录
- **重复拦截 1**：`RW202606180007` 绿叶农产品 - 按信用代码重复，处置：新建预警单
- **重复拦截 2**：`RW202606180003` 恒信科技 - 按客户+类型重复，待处置

### 三、台账与详情联动展示（四类联动数据）

在预警单详情页 → **「台账关联」** 标签页中，自动展示以下联动数据：

1. **导入批次明细** — 展示该预警单关联的所有导入批次明细
2. **差异记录** — 展示该预警单关联的所有差异记录（原值/新值对比、处置方式）
3. **重复拦截记录** — 展示该预警单涉及的所有重复拦截记录（作为现有预警单或新建预警单）
4. **关联附件/处理记录/审计备注** — 每条台账记录独立关联的证据链

> **联动入口**：点击预警单进入详情 → 切换到「台账关联」标签页，即可查看该预警单的完整台账追溯链路。

### 补正入口

退回补正的预警单在以下位置可找到补正入口：
- **登记员工作台** → 「退回补正」卡片区 / 列表筛选「退回补正」
- 点击预警单进入详情 → 「基本信息」页签 → 「编辑补正」按钮
- 补正完成后 → 「重新提交」按钮重新进入审核流程

## 前端页面说明

### 角色工作台模块切换

每个角色工作台顶部均有模块切换标签，支持在三个模块间切换：

1. **预警单管理** — 预警单列表、详情、创建/编辑/审核操作
2. **批次台账** — 批次导入记录列表、批次详情（三标签页：导入明细/差异记录/重复拦截）
3. **重复回填拦截** — 重复拦截和差异处置的专门工作台（左右布局：左侧列表、右侧详情）

### 页面组件

| 组件 | 说明 |
|------|------|
| `WarningDetail.jsx` | 预警单详情，新增「台账关联」标签页展示联动数据 |
| `BatchLedgerPage.jsx` | 批次台账管理：统计卡片 + 批次列表 + 批次详情抽屉 |
| `DuplicateInterceptionPage.jsx` | 重复回填拦截：统计卡片 + 双标签页（重复拦截/差异处置） |
| `RegistrarPage.jsx` | 登记员工作台（含三个模块切换） |
| `AuditorPage.jsx` | 审核主管工作台（含三个模块切换） |
| `ReviewerPage.jsx` | 复核负责人工作台（含三个模块切换，只读） |

### 台账与详情联动

**预警单详情 → 台账关联标签页**：
- 自动加载并展示该预警单关联的三类台账数据
- 导入批次明细列表
- 差异记录列表（原值/新值对比、处置方式）
- 重复拦截记录列表（作为现有预警单或新建预警单）
- 未读数量红点提示

**台账 → 预警单详情**：
- 批次明细中点击「关联预警单号」可跳转到对应预警单详情
- 差异记录和重复拦截记录中点击「预警单号」可跳转到对应预警单详情

## SQLite 数据模型

数据库文件位置: `backend/db.sqlite3`

### 主要数据表

| 表名 | 模型 | 说明 |
|------|------|------|
| `risk_warning` | `RiskWarning` | 风险预警单主表 |
| `attachment` | `Attachment` | 附件表 |
| `processing_record` | `ProcessingRecord` | 处理记录表（全流程审计） |
| `audit_note` | `AuditNote` | 审计备注表 |
| `exception_reason` | `ExceptionReason` | 异常原因表 |
| `batch_import_record` | `BatchImportRecord` | 批量导入记录表 |
| `batch_detail` | `BatchDetail` | 批次明细表（每行导入数据） |
| `variance_record` | `VarianceRecord` | 差异记录表（字段值/证据/缺失字段） |
| `duplicate_record` | `DuplicateRecord` | 重复拦截记录表 |

### 数据关联关系

```
RiskWarning (预警单)
    ├─ 1:N ── ProcessingRecord (处理记录)
    ├─ 1:N ── Attachment (附件)
    ├─ 1:N ── AuditNote (审计备注)
    ├─ 1:N ── ExceptionReason (异常原因)
    ├─ 1:N ── BatchDetail (批次明细)
    ├─ 1:N ── VarianceRecord (作为关联预警单的差异)
    ├─ 1:N ── DuplicateRecord (作为现有预警单的重复)
    └─ 1:N ── DuplicateRecord (作为新建预警单的重复)

BatchImportRecord (批次导入)
    ├─ 1:N ── BatchDetail (批次明细)
    ├─ 1:N ── VarianceRecord (差异记录)
    └─ 1:N ── DuplicateRecord (重复拦截)

VarianceRecord / DuplicateRecord
    ├─ N:M ── Attachment (附件)
    ├─ N:M ── ProcessingRecord (处理记录)
    └─ N:M ── AuditNote (审计备注)
```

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

#### 预警单管理
- `GET /role-info` — 角色信息
- `GET /statistics` — 统计数据
- `GET /risk-warnings` — 预警单列表
- `GET /risk-warnings/{id}` — 预警单详情
- `POST /risk-warnings` — 创建预警单
- `PUT /risk-warnings/{id}` — 编辑补正
- `POST /risk-warnings/{id}/resubmit` — 重新提交
- `POST /risk-warnings/{id}/attachments` — 添加附件
- `POST /risk-warnings/{id}/audit-notes` — 添加审计备注

#### 批次台账管理
- `GET /batch-ledger/stats` — 批次台账统计
- `GET /batch-ledger/imports` — 批次导入记录列表
- `GET /batch-ledger/imports/{id}` — 批次导入记录详情（含明细/差异/重复）
- `GET /batch-ledger/details` — 批次明细列表
- `GET /batch-ledger/details/{id}` — 批次明细详情
- `GET /batch-ledger/variances` — 差异记录列表
- `GET /batch-ledger/variances/{id}` — 差异记录详情
- `POST /batch-ledger/variances/{id}/dispose` — 差异处置
- `GET /batch-ledger/duplicates` — 重复拦截记录列表
- `GET /batch-ledger/duplicates/{id}` — 重复拦截详情
- `POST /batch-ledger/duplicates/{id}/dispose` — 重复拦截处置

### 审核主管接口 (`/api/auditor/*`)

#### 预警单管理
- `GET /role-info` — 角色信息
- `GET /statistics` — 统计数据
- `GET /risk-warnings` — 预警单列表
- `GET /risk-warnings/{id}` — 预警单详情
- `POST /risk-warnings/{id}/dispatch` — 派发队列
- `POST /risk-warnings/{id}/process` — 办理操作
- `POST /risk-warnings/{id}/return` — 退回补正
- `POST /risk-warnings/{id}/audit-notes` — 添加审计备注
- `POST /risk-warnings/{id}/exceptions` — 添加异常原因

#### 批次台账管理（含业务逻辑增强）
- `GET /batch-ledger/stats` — 批次台账统计
- `GET /batch-ledger/imports` — 批次导入记录列表（支持更多过滤参数）
- `GET /batch-ledger/imports/{id}` — 批次导入记录详情
- `GET /batch-ledger/details` — 批次明细列表
- `GET /batch-ledger/details/{id}` — 批次明细详情
- `GET /batch-ledger/variances` — 差异记录列表
- `GET /batch-ledger/variances/{id}` — 差异记录详情
- `POST /batch-ledger/variances/{id}/dispose` — 差异处置（"覆盖现有"自动更新预警单字段）
- `GET /batch-ledger/duplicates` — 重复拦截记录列表
- `GET /batch-ledger/duplicates/{id}` — 重复拦截详情
- `POST /batch-ledger/duplicates/{id}/dispose` — 重复拦截处置（"覆盖现有"自动追加证据）

### 复核负责人接口 (`/api/reviewer/*`)

#### 预警单管理
- `GET /role-info` — 角色信息
- `GET /statistics` — 统计数据
- `GET /risk-warnings` — 预警单列表
- `GET /risk-warnings/{id}` — 预警单详情
- `POST /risk-warnings/{id}/review` — 复核操作（通过/退回）
- `POST /risk-warnings/{id}/return` — 复核退回
- `POST /risk-warnings/{id}/audit-notes` — 添加审计备注

#### 批次台账管理（只读）
- `GET /batch-ledger/statistics` — 批次台账统计
- `GET /batch-ledger/batches` — 批次导入记录列表
- `GET /batch-ledger/batches/{id}` — 批次导入记录详情
- `GET /batch-ledger/details` — 批次明细列表
- `GET /batch-ledger/details/{id}` — 批次明细详情
- `GET /batch-ledger/variances` — 差异记录列表
- `GET /batch-ledger/variances/{id}` — 差异记录详情
- `GET /batch-ledger/duplicates` — 重复拦截记录列表
- `GET /batch-ledger/duplicates/{id}` — 重复拦截详情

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
