# 图书馆-批量导入后校验读者活动单系统

追踪读者活动单办理时限的校验系统，从活动报名进入队列开始，全流程追踪读者活动单的办理状态。

## 技术栈

- **前端**: Astro + React Islands (端口 3009)
- **后端**: Python + FastAPI (端口 8009)
- **数据库**: SQLite (项目内本地文件)
- **认证**: JWT Bearer Token

## 目录结构

```
trae-123-9/
├── backend/                 # 后端服务
│   ├── app/
│   │   ├── database.py      # SQLite 数据库操作
│   │   ├── auth.py          # 认证与角色权限
│   │   ├── schemas.py       # Pydantic 数据模型
│   │   ├── seed.py          # 演示数据初始化
│   │   ├── library.db       # SQLite 数据库文件（运行后生成）
│   │   └── routers/         # API 路由
│   │       ├── auth.py
│   │       ├── events.py
│   │       ├── registrations.py
│   │       ├── checkins.py
│   │       ├── activity_forms.py
│   │       ├── batch.py
│   │       └── audit.py
│   └── requirements.txt
├── frontend/                # 前端应用
│   ├── src/
│   │   ├── pages/           # Astro 页面
│   │   ├── components/      # React Islands 组件
│   │   ├── layouts/         # 布局组件
│   │   ├── types/           # TypeScript 类型
│   │   ├── utils/           # 工具函数
│   │   └── styles/          # 全局样式
│   ├── astro.config.mjs
│   └── package.json
└── README.md
```

## 角色与权限

系统采用分角色权限设计，不是一个总开关，而是按职责分开：

| 角色 | 账号 | 密码 | 职责 |
|------|------|------|------|
| 读者活动登记员 | `registrar` | `registrar123` | 发起登记、补正资料、批量导入 |
| 读者活动审核主管 | `supervisor` | `supervisor123` | 审核办理、退回补正 |
| 图书馆复核负责人 | `reviewer` | `reviewer123` | 复核归档、最终审批 |

- **读者活动单列表**: 不同角色看到不同状态的活动单
- **读者活动单详情**: 不同角色有不同的操作按钮
- **接口权限**: 每个 API 按角色校验访问权限

## 主工作区

主工作区分三块组织，状态、证据和异常原因在这些区域同步更新：

1. **📋 活动报名** - 查看活动列表、新增报名、管理报名队列
2. **✅ 签到核销** - 签到记录管理、手动核销
3. **📝 读者活动单登记** - 核心工作区，包含：
   - 活动单列表（按状态筛选）
   - 活动单详情
   - 批量导入
   - 状态流转操作
   - 审计轨迹

## 读者活动单

「读者活动单」是系统的命名基准，所有列表、详情、批量结果和审计轨迹都以此命名。

### 状态流转

```
草稿 (draft) → 待审核 (pending_review) → 复核中 (reviewing) → 已归档 (archived)
                  ↓                    ↓
              待补正 (correction_needed) ←┘
                  ↓
              重新提交审核
```

### 失败类型说明

批量处理不会一错全吞，成功项继续走流程，失败项按以下类型分别解释：

| 错误类型 | 说明 |
|----------|------|
| `missing_evidence` | 缺少证据 - 读者证号格式不对或缺少必要凭证 |
| `unauthorized` | 越权操作 - 当前角色无权限执行该操作 |
| `old_version` | 版本过旧 - 数据版本与最新版本不一致 |
| `status_conflict` | 状态冲突 - 该读者已有有效活动单 |
| `validation_error` | 校验错误 - 必要字段缺失或格式错误 |
| `duplicate` | 重复数据 - 表单编号已存在 |

### 差异字段展示

当线上记录和导入来源不一致时，读者活动单详情页会展示**差异字段对比表**，而不是只显示附件名：

- 字段名称
- 线上记录值
- 导入数据值
- 差异说明

### 补正入口

在读者活动单详情页的「操作」区域：
- 登记员可以看到「✏️ 编辑/补正」按钮
- 审核主管/复核负责人可以看到「⚠️ 退回补正」按钮
- 待补正状态的活动单在列表中有醒目标识

## 数据库表结构

SQLite 存储以下数据，刷新后列表和详情不会偏：

| 表名 | 说明 |
|------|------|
| `users` | 用户表（三个角色） |
| `events` | 活动表 |
| `registrations` | 活动报名表 |
| `checkins` | 签到核销表 |
| `reader_activity_forms` | 读者活动单主表 |
| `attachments` | 附件/证据表 |
| `processing_records` | 处理记录表 |
| `audit_notes` | 审计备注表 |
| `exception_reasons` | 异常原因表 |
| `import_batches` | 导入批次表 |
| `import_failures` | 导入失败记录表 |

## 本地运行说明

### 端口配置

- **前端**: `3009`
- **后端**: `8009`
- **CORS 白名单**: `http://localhost:3009`
- **接口地址**: `http://localhost:8009/api`

前端接口地址配置在 `frontend/src/utils/api.ts` 的 `API_BASE_URL` 常量中。
后端 CORS 配置在 `backend/app/main.py` 的 `FRONTEND_ORIGIN` 常量中。

### 后端启动

```bash
cd backend

# 创建虚拟环境
python3 -m venv venv
source venv/bin/activate

# 安装依赖
pip install -r requirements.txt

# 初始化数据库并导入演示数据
python -m app.seed

# 启动服务（端口 8009）
uvicorn app.main:app --host 0.0.0.0 --port 8009 --reload
```

### 前端启动

```bash
cd frontend

# 安装依赖
npm install

# 启动开发服务（端口 3009）
npm run dev

# 构建生产版本
npm run build

# 预览生产构建
npm run preview
```

## SQLite Seed 演示数据

运行 `python -m app.seed` 会初始化数据库并插入演示数据。

### 演示账号

| 用户名 | 密码 | 角色 | 姓名 |
|--------|------|------|------|
| `registrar` | `registrar123` | 读者活动登记员 | 张登记 |
| `supervisor` | `supervisor123` | 读者活动审核主管 | 李主管 |
| `reviewer` | `reviewer123` | 图书馆复核负责人 | 王复核 |

### 四类演示数据

1. **草稿状态 - 登记中**
   - 读者：王小朋
   - 活动：少儿绘本阅读工作坊
   - 状态：draft（草稿）
   - 说明：登记员正在编辑中，尚未提交

2. **待审核 - 登记完成待主管审核**
   - 读者：陈小明
   - 活动：2024年春季读书分享会
   - 状态：pending_review（待审核）
   - 说明：登记完成，等待审核主管办理

3. **已归档 - 完整流程走完**
   - 读者：赵大海
   - 活动：数字资源使用培训
   - 状态：archived（已归档）
   - 说明：完整走过登记→审核→复核→归档流程

4. **待补正 - 批量导入有差异**
   - 读者：钱慧敏
   - 活动：2024年春季读书分享会
   - 状态：correction_needed（待补正）
   - 来源：批量导入
   - 说明：导入数据与线上记录存在差异，需补正
   - 差异字段：reader_phone、activity_date
   - 异常原因：缺少读者签到场次证明

### 演示活动

- 2024年春季读书分享会（开放报名）
- 少儿绘本阅读工作坊（开放报名）
- 数字资源使用培训（已结束）

## API 接口

### 认证

- `POST /api/auth/login` - 登录
- `GET /api/auth/me` - 获取当前用户信息

### 活动管理

- `GET /api/events` - 获取活动列表
- `GET /api/events/{id}` - 获取活动详情
- `POST /api/events` - 创建活动（登记员）

### 活动报名

- `GET /api/registrations` - 获取报名列表
- `GET /api/registrations/{id}` - 获取报名详情
- `POST /api/registrations` - 新增报名（登记员）

### 签到核销

- `GET /api/checkins` - 获取签到记录
- `POST /api/checkins` - 手动签到（登记员）

### 读者活动单

- `GET /api/activity-forms` - 获取活动单列表（按角色过滤）
- `GET /api/activity-forms/{id}` - 获取活动单详情
- `POST /api/activity-forms` - 创建活动单（登记员）
- `PUT /api/activity-forms/{id}` - 更新活动单（登记员，草稿/待补正状态）
- `POST /api/activity-forms/{id}/status` - 更新状态（按角色权限）

### 批量处理

- `POST /api/batch/import` - 批量导入活动单（登记员）
- `GET /api/batch/batches` - 获取导入批次列表
- `GET /api/batch/batches/{batch_id}` - 获取批次详情
- `GET /api/batch/failures/{batch_id}` - 获取批次失败记录

### 审计轨迹

- `GET /api/audit/forms/{id}/records` - 获取处理记录
- `GET /api/audit/forms/{id}/notes` - 获取审计备注
- `POST /api/audit/forms/{id}/notes` - 添加审计备注（主管/复核）
- `GET /api/audit/forms/{id}/exceptions` - 获取异常原因
- `POST /api/audit/exceptions/{id}/resolve` - 标记异常已解决
- `GET /api/audit/trail/{id}` - 获取完整审计轨迹

## 审计轨迹

审计轨迹整合了三类记录，按时间线展示：

1. **处理记录** - 状态变更、创建、更新等操作
2. **审计备注** - 审核人员的备注说明
3. **异常原因** - 数据异常、缺失证据等问题

每条记录包含：操作类型、操作人、时间、详情说明。
