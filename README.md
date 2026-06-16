# 职业技能学校-批量导入后校验实习派遣单系统

基于 **Solid.js + Vite (前端)** + **Litestar (Python 后端)** + **SQLite** 的职业技能学校实习派遣单管理系统。

---

## 📋 系统概述

围绕实习派遣单主流程（企业实习 → 岗位匹配 → 回访评价），按三类岗位推进：
- **实习派遣登记员** → **补正**环节 → 招生顾问队列
- **实习派遣审核主管** → **办理**环节 → 教务主管队列
- **职业技能学校复核负责人** → **归档**环节 → 校务负责人队列

状态围绕 **待签收 / 异常回传 / 签收完成** 配置，批量导入支持重复回填拦截、差异记录、失败样例展示。

---

## 🚀 快速启动

### 端口说明
- 前端端口：**3008**
- 后端端口：**8008**
- 数据库：本地 SQLite（`backend/data/dispatch.db`）

### 1. 启动后端

```bash
cd backend

# 安装依赖（首次）
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt

# 启动服务
source venv/bin/activate
uvicorn app.main:app --host 0.0.0.0 --port 8008 --reload
```

**SQLite 自动初始化**：首次启动时自动建表、创建演示账号、插入示例派遣单数据。
数据库文件位置：`backend/data/dispatch.db`

### 2. 启动前端

```bash
cd frontend

# 安装依赖（首次）
npm install --legacy-peer-deps

# 启动开发服务
npm run dev
```

访问：http://localhost:3008

---

## 👤 演示账号

密码均为：**`123456`**

| 账号 | 角色 | 所属队列 | 职责环节 |
|------|------|----------|----------|
| `registrar` | 实习派遣登记员 | 招生顾问队列 | 补正 |
| `audit` | 实习派遣审核主管 | 教务主管队列 | 办理 |
| `school` | 职业技能学校复核负责人 | 校务负责人队列 | 归档 |

**异常入口**：
- 派遣单 `DQ20240003`：缺回访评价证据（异常回传状态，典型异常样例）
- 派遣单 `DQ20240005`：岗位与专业不匹配（异常回传状态）
- 批量导入页预置了包含成功/失败/重复的测试数据

---

## 🔌 接口地址一览

所有接口前缀：`http://localhost:8008/api`

### 认证
| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/auth/login` | 登录获取 Token |
| GET | `/auth/me` | 获取当前用户信息 |

### 实习派遣单
| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/dispatches` | 派遣单列表（支持 status/main_status/current_step/keyword/batch_id 筛选） |
| GET | `/dispatches/{id}` | 派遣单详情 |
| POST | `/dispatches` | 新建派遣单 |
| PUT | `/dispatches/{id}` | 更新派遣单 |
| POST | `/dispatches/{id}/action` | 状态操作（签收/异常回传/签收完成/补正/办理/归档） |
| GET | `/dispatches/{id}/audit-logs` | 派遣单审计轨迹 |
| GET | `/dispatches/{id}/validate` | 校验派遣单（回访评价等） |

### 队列
| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/queues/{queue_type}` | 指定队列列表（admission_consultant/academic_director/school_admin） |
| GET | `/queues/{queue_type}/stats` | 队列统计数据 |
| GET | `/queues/my` | 我的队列（当前用户所属队列） |
| POST | `/queues/{queue_type}/{dispatch_id}/action` | 队列内操作派遣单 |

### 批量导入
| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/batches` | 批次列表 |
| GET | `/batches/{id}` | 批次详情 |
| GET | `/batches/{id}/records` | 批次导入明细 |
| POST | `/batches/import` | JSON 数据批量导入 |
| POST | `/batches/import-file` | 文件批量导入（支持 JSON/CSV/XLSX） |

### 审计轨迹
| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/audit-logs` | 审计日志列表（支持 dispatch_id/user_id 筛选） |

**Token 传递方式**：URL Query 参数 `?token=xxx` 或 `Authorization: Bearer xxx`

---

## 🔒 CORS 白名单

后端已配置 CORS 白名单：
- `http://localhost:3008`
- `http://127.0.0.1:3008`

前端开发模式通过 Vite 代理 `/api` → `http://localhost:8008`。

---

## 📊 核心功能

### 三类岗位 & 三环节推进
| 岗位 | 角色标识 | 队列 | 环节 | 核心动作 |
|------|----------|------|------|----------|
| 实习派遣登记员 | registrar | 招生顾问队列 | 补正 correct | 补正提交、修正异常 |
| 实习派遣审核主管 | audit_supervisor | 教务主管队列 | 办理 process | 办理推进、岗位匹配 |
| 职业技能学校复核负责人 | school_reviewer | 校务负责人队列 | 归档 archive | 复核归档 |

### 状态体系
- **待签收** `pending_sign`：派遣单等待处理人签收
- **异常回传** `abnormal_return`：校验不通过，回传修正
- **签收完成** `sign_completed`：处理完成，归档

### 主流程
**企业实习 → 岗位匹配 → 回访评价 → 已完成**

### 批量导入特性
- ✅ 支持 JSON / CSV / Excel 导入
- ✅ 重复派遣单号自动拦截（重复回填拦截）
- ✅ 差异记录（已存在单号的字段差异对比）
- ✅ 失败样例清晰展示：缺材料 / 逾期 / 退回 / 并发冲突
- ✅ 批次台账：批次号、来源、总数、成功数、失败数、重复数
- ✅ 导入明细逐行可查

### 审计与版本
- 每次操作写入审计日志（操作人、动作、状态变更、版本、备注）
- 派遣单版本号递增，刷新后可继续办理
- 线下台账完整：批次、来源、差异、重复拦截记录

---

## 🗄️ 数据库表结构

| 表名 | 说明 |
|------|------|
| `users` | 用户表（账号、角色、队列） |
| `dispatch_orders` | 实习派遣单主表（状态、版本、证据、异常原因） |
| `batches` | 导入批次表 |
| `batch_import_records` | 批次导入明细（逐行记录、错误信息） |
| `audit_logs` | 审计日志（全量操作轨迹） |

---

## 🏗️ 项目结构

```
trae-123-8/
├── backend/                    # Python Litestar 后端
│   ├── app/
│   │   ├── main.py             # 应用入口
│   │   ├── config.py           # 配置（端口、角色、状态）
│   │   ├── database.py         # SQLite 连接
│   │   ├── models.py           # SQLAlchemy 模型
│   │   ├── schemas.py          # Pydantic 数据结构
│   │   ├── auth.py             # 认证（JWT + 密码哈希）
│   │   ├── seed.py             # 初始化数据
│   │   ├── routers/            # 路由层
│   │   │   ├── auth_router.py
│   │   │   ├── dispatch_router.py
│   │   │   ├── queue_router.py
│   │   │   ├── batch_router.py
│   │   │   └── audit_router.py
│   │   └── services/           # 业务服务层
│   │       ├── dispatch_service.py
│   │       └── batch_service.py
│   ├── data/
│   │   └── dispatch.db         # SQLite 数据库（自动生成）
│   └── requirements.txt
│
└── frontend/                   # Solid.js + Vite 前端
    ├── src/
    │   ├── pages/              # 页面组件
    │   │   ├── login.tsx
    │   │   ├── index.tsx       # 工作台
    │   │   ├── queues.tsx      # 队列管理
    │   │   ├── dispatches.tsx  # 派遣单列表
    │   │   ├── dispatch/[id].tsx  # 派遣单详情
    │   │   ├── batches.tsx     # 批次列表
    │   │   ├── batch/import.tsx   # 批量导入
    │   │   ├── batch/[id].tsx     # 批次详情
    │   │   └── audit.tsx       # 审计轨迹
    │   ├── components/         # 公共组件
    │   │   ├── Layout.tsx
    │   │   ├── StatusBadge.tsx
    │   │   └── DispatchTable.tsx
    │   ├── lib/
    │   │   ├── api.ts          # API 封装
    │   │   └── auth.tsx        # 认证上下文
    │   ├── types.ts            # 类型定义
    │   ├── index.tsx           # 入口文件
    │   └── root.css            # 全局样式
    ├── index.html
    ├── vite.config.ts
    ├── tsconfig.json
    └── package.json
```
