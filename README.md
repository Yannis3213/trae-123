# 水产养殖基地-批量导入后校验捕捞任务系统

基于 React + Vite + Python + Django Ninja + SQLite 构建的捕捞任务全流程核验管理系统。

## 系统概述

本系统服务于水产养殖基地的捕捞任务全生命周期管理，支持线上录入和批量导入两种数据来源，按照塘口管理员发起 → 水质工程师处理 → 基地负责人确认的职责队列流转，覆盖"待核验→核验失败→核验完成"三种状态，贯穿"捕捞预约→分拣入库→销售交接"三个连续办理阶段。

## 核心特性

- **按身份办理**：塘口管理员、水质工程师、基地负责人三类角色各司其职，操作按钮严格按角色权限展示
- **连续办理流程**：主页面沿着捕捞预约 → 分拣入库 → 销售交接三个阶段连续推进任务
- **单据粒度**：筛选、详情、批量结果均回到单据（捕捞任务单）粒度
- **异常仅允许补正或退回**：不允许悄悄推进，必须走补正或退回流程
- **退回重新提交校验**：重新提交时强制检查补正原因、退回意见和上一处理人结果
- **差异字段展示**：线上记录与批量导入来源不一致时，详情页对比展示差异字段（非仅显示附件名）
- **SQLite 持久化**：捕捞任务、附件、处理记录、审计备注、异常原因全量持久化，刷新后列表和详情不偏移
- **辅助功能**：通知、统计、导出放在辅助位置（侧边栏 + 抽屉面板）

## 角色与职责

| 角色 | 账号 | 密码 | 职责 |
|------|------|------|------|
| 塘口管理员 | `pond_admin` | `123456` | 创建/导入捕捞任务、推进阶段、补正、重新提交 |
| 水质工程师 | `water_engineer` | `123456` | 核验通过/失败、退回任务 |
| 基地负责人 | `base_manager` | `123456` | 核验、确认销售交接、查看所有任务 |

## 状态与阶段流转

```
状态：待核验(pending_verify) ⇄ 核验失败(verify_failed) → 核验完成(verify_completed)
阶段：捕捞预约(booking) → 分拣入库(sorting) → 销售交接(sales)
```

- 核验失败时仅塘口管理员可 **补正** 或 **重新提交**
- 重新提交必须填写：补正原因、退回意见、上一处理人结果（三项强制校验）
- 阶段只能前进不能倒退，倒退需通过退回 + 补正流程

## 演示数据（四类）

运行 seed 命令后自动生成：

| # | 状态 | 阶段 | 数据 | 说明 |
|---|------|------|------|------|
| 1 | 待核验 | 捕捞预约 | 草鱼 A-01 500kg | 塘口管理员刚提交，等待水质工程师核验 |
| 2 | 核验失败 | 分拣入库 | 鲫鱼 B-03 300kg | 分拣重量偏差超标，可补正/重新提交（含退回意见与异常记录） |
| 3 | 待核验 | 销售交接 | 鲤鱼 C-02 800kg | 水质工程师已核验通过，等待基地负责人确认销售交接证据 |
| 4 | 核验完成 | 销售交接 | 鲢鱼 D-05 650kg | 批量导入来源，计划量存在差异（导入 600kg vs 线上 650kg），含审计备注 |

## 快速开始

### 后端（端口 8003）

```bash
cd backend

# 创建虚拟环境并安装依赖
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt

# 数据库迁移
python manage.py makemigrations tasks
python manage.py migrate

# 加载 SQLite 种子数据（演示账号 + 四类演示数据）
python manage.py seed_data

# 启动服务
python manage.py runserver 0.0.0.0:8003
```

后端 API 文档：http://localhost:8003/api/docs

### 前端（端口 3003）

```bash
cd frontend

# 安装依赖
npm install

# 启动开发服务器
npm run dev
```

访问地址：http://localhost:3003

### CORS 与接口地址

- 后端 CORS 已开启 `CORS_ALLOW_ALL_ORIGINS = True`
- 前端 Vite 已配置代理 `/api` → `http://localhost:8003`
- 前端 axios 基础地址：`http://localhost:8003/api`

## 目录结构

```
.
├── backend/                          # Django Ninja 后端
│   ├── aquaculture/                  # 项目配置
│   │   ├── settings.py               # 端口 8003、CORS、SQLite
│   │   └── urls.py                   # API 路由挂载
│   ├── tasks/                        # 业务应用
│   │   ├── models.py                 # User / FishingTask / Attachment / ProcessingRecord / AuditNote / ExceptionReason / Notification
│   │   ├── schemas.py                # Pydantic Schema
│   │   ├── api.py                    # Ninja API 路由与业务逻辑
│   │   ├── admin.py                  # Django Admin 注册
│   │   └── management/commands/
│   │       └── seed_data.py          # SQLite 种子数据命令
│   ├── db.sqlite3                    # SQLite 数据库（运行后生成）
│   ├── manage.py
│   └── requirements.txt
├── frontend/                         # React + Vite 前端
│   ├── src/
│   │   ├── api/index.js              # axios 封装，Token 拦截
│   │   ├── utils/                    # auth 存储 / constants 常量映射
│   │   ├── layouts/MainLayout.jsx    # 主布局（任务办理/统计/通知/导出）
│   │   ├── pages/
│   │   │   ├── Login.jsx             # 登录
│   │   │   ├── TaskList.jsx          # 任务列表（筛选/批量核验/导入/导出）
│   │   │   └── TaskDetail.jsx        # 任务详情（差异对比/阶段推进/补正/退回）
│   │   ├── components/
│   │   │   ├── TaskFlow.jsx          # 三阶段办理组件
│   │   │   ├── ReturnModal.jsx       # 退回弹窗
│   │   │   ├── CorrectModal.jsx      # 补正弹窗
│   │   │   ├── ResubmitModal.jsx     # 重新提交弹窗（三项强制校验）
│   │   │   ├── StatisticsPanel.jsx   # 统计面板
│   │   │   └── NotificationPanel.jsx # 通知面板
│   │   └── styles/global.css
│   ├── vite.config.js                # 端口 3003 + /api 代理
│   └── package.json
└── README.md
```

## 主要 API

### 接口路径说明

所有动作类接口同时提供三组路径，共用同一套业务逻辑和校验规则：

| 路径前缀 | 说明 | 推荐场景 |
|----------|------|----------|
| `/tasks/actions/*` | **主路径**（推荐） | 新开发、生产环境，避免与 `/tasks/{task_id}` 动态路由冲突 |
| `/tasks/xxx` | 旧路径（兼容） | 历史系统对接，`task_id` 为 int 类型时不会冲突 |
| `/tasks/ops/*` | 别名路径 | 语义化短路径，与主路径等价 |

### 任务与动作接口

| 方法 | 主路径 | 旧路径 | ops 别名 | 说明 | 角色权限 | 状态限制 |
|------|--------|--------|----------|------|----------|----------|
| GET | `/api/tasks` | - | - | 任务列表（支持 status/stage/source/keyword 筛选） | 所有登录用户 | - |
| GET | `/api/tasks/{id}` | - | - | 任务详情（含差异字段、处理记录、审计备注、异常原因） | 所有登录用户 | - |
| POST | `/api/tasks` | - | - | 创建任务 | 塘口管理员 | - |
| POST | `/api/tasks/actions/verify` | `/api/tasks/verify` | `/api/tasks/ops/verify` | 批量核验通过/失败 | 水质工程师 / 基地负责人 | pending_verify |
| POST | `/api/tasks/actions/return` | `/api/tasks/return` | `/api/tasks/ops/return` | 退回（需退回意见+上一处理人结果） | 水质工程师 / 基地负责人 | pending_verify → verify_failed |
| POST | `/api/tasks/actions/correct` | `/api/tasks/correct` | `/api/tasks/ops/correct` | 补正（需补正原因+上一处理人结果+修改字段） | 塘口管理员 | verify_failed |
| POST | `/api/tasks/actions/resubmit` | `/api/tasks/resubmit` | `/api/tasks/ops/resubmit` | 重新提交（强制校验：补正原因+退回意见+上一处理人结果） | 塘口管理员 | verify_failed → pending_verify |
| POST | `/api/tasks/actions/confirm` | `/api/tasks/confirm` | `/api/tasks/ops/confirm` | 基地负责人确认完成（需 sales 阶段+销售交接证据） | 基地负责人 | pending_verify + sales 阶段 |
| POST | `/api/tasks/actions/stage` | `/api/tasks/stage` | `/api/tasks/ops/stage` | 推进阶段（booking → sorting → sales，逐阶段前进） | 塘口管理员 | pending_verify，不可跨阶段 |
| POST | `/api/tasks/actions/batch-import` | `/api/tasks/batch-import` | `/api/tasks/ops/batch-import` | 批量导入 Excel/CSV | 塘口管理员 | - |
| GET | `/api/tasks/actions/export/download` | `/api/tasks/export/download` | `/api/tasks/ops/export/download` | 导出 Excel | 所有登录用户 | - |

### 补正流程入口

核验失败状态（verify_failed）下，塘口管理员有两个操作入口：
- **补正**：修改任务字段后保存，状态仍为 verify_failed
- **重新提交**：提交三项强制校验（补正原因、退回意见、上一处理人结果），状态转回 pending_verify

### 辅助接口

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/auth/login` | 登录 |
| GET | `/api/auth/me` | 当前用户 |
| GET | `/api/statistics` | 统计数据 |
| GET | `/api/notifications` | 通知列表 |
| POST | `/api/notifications/{id}/read` | 标记通知已读 |
| POST | `/api/tasks/{id}/audit-notes` | 添加审计备注 |

### 动作类型枚举（处理记录 action 字段）

| 动作值 | 说明 | 触发角色 |
|--------|------|----------|
| `submit` | 提交（创建任务） | 塘口管理员 |
| `verify_pass` | 核验通过 | 水质工程师 / 基地负责人 |
| `verify_fail` | 核验失败 | 水质工程师 / 基地负责人 |
| `return` | 退回 | 水质工程师 / 基地负责人 |
| `correct` | 补正 | 塘口管理员 |
| `resubmit` | 重新提交 | 塘口管理员 |
| `confirm` | 确认完成 | 基地负责人 |
| `stage_booking_to_sorting` | 阶段推进：捕捞预约 → 分拣入库 | 塘口管理员 |
| `stage_sorting_to_sales` | 阶段推进：分拣入库 → 销售交接 | 塘口管理员 |
| `stage_change` | 阶段推进（通用，兼容旧数据） | - |
