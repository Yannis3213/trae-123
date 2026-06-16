# 职业技能学校-批量导入后校验实习派遣单系统

基于 **SolidStart (前端)** + **Litestar (Python 后端)** + **SQLite** 的职业技能学校实习派遣单管理系统。

---

## 系统概述

围绕实习派遣单主流程（企业实习 → 岗位匹配 → 回访评价），按三类岗位推进：
- **实习派遣登记员** → **补正**环节 → 招生顾问队列
- **实习派遣审核主管** → **办理**环节 → 教务主管队列
- **职业技能学校复核负责人** → **归档**环节 → 校务负责人队列

状态围绕 **待签收 / 异常回传 / 签收完成** 配置，批量导入支持重复回填拦截、差异记录、失败样例展示。

---

## 快速启动

### 端口说明
- 前端端口：**3008**（SolidStart + Vinxi）
- 后端端口：**8008**（Litestar + Uvicorn）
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

前端采用 **SolidStart 文件路由**，路由结构：
```
src/routes/
  index.tsx            → /         (工作台)
  login.tsx            → /login    (登录)
  dispatches.tsx       → /dispatches (列表)
  dispatch/[id].tsx    → /dispatch/:id (详情)
  queues.tsx           → /queues   (队列)
  batches.tsx          → /batches  (批次列表)
  batch/import.tsx     → /batch/import (批量导入)
  batch/[id].tsx       → /batch/:id (批次详情)
  audit.tsx            → /audit    (审计轨迹)
```

---

## 演示账号

密码均为：**`123456`**

| 账号 | 角色 | 所属队列 | 职责环节 |
|------|------|----------|----------|
| `registrar` | 实习派遣登记员 | 招生顾问队列 | 补正 |
| `audit` | 实习派遣审核主管 | 教务主管队列 | 办理 |
| `school` | 职业技能学校复核负责人 | 校务负责人队列 | 归档 |

**异常入口**：
- 派遣单 `DQ20240003`：缺回访评价证据（异常回传状态，典型异常样例）
- 派遣单 `DQ20240005`：岗位与专业不匹配（异常回传状态）
- 派遣单 `DQ20240008`：逾期未提交回访评价材料
- 批次 `BATCH-2024-001`：包含缺材料/逾期/退回/并发冲突四种失败明细

---

## 身份队列权限闭环

### 后端权限校验
- **列表查询**：按登录角色自动过滤 `current_step`（登记员看 correct、审核主管看 process、复核负责人看 archive）
- **详情读取**：跨队列读取返回 403 权限不足
- **状态动作**：角色 + current_step 双重校验，跨队列操作返回 403
- **更新编辑**：同上，`check_step_permission` 强制校验
- **队列访问**：`check_queue_role_permission` 校验队列归属
- **并发冲突**：`expected_version` 乐观锁，版本不匹配返回 409

### 前端权限控制
- **详情页按钮**：按 `current_step` 匹配当前角色，不匹配时不展示操作按钮
- **提交版本号**：操作时自动附带 `expected_version: dispatch.version`
- **并发冲突展示**：冲突时展示黄色提示，提供刷新按钮

---

## 接口地址一览

所有接口前缀：`http://localhost:8008/api`

### 认证
| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/auth/login` | 登录获取 Token |
| GET | `/auth/me` | 获取当前用户信息 |

### 实习派遣单
| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/dispatches` | 派遣单列表（按角色自动过滤环节） |
| GET | `/dispatches/{id}` | 派遣单详情（跨环节返回 403） |
| POST | `/dispatches` | 新建派遣单 |
| PUT | `/dispatches/{id}` | 更新派遣单（跨环节返回 403） |
| POST | `/dispatches/{id}/action` | 状态操作（支持 expected_version 并发检测） |
| GET | `/dispatches/{id}/audit-logs` | 派遣单审计轨迹 |
| GET | `/dispatches/{id}/validate` | 校验派遣单（回访评价等） |

### 队列
| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/queues/{queue_type}` | 指定队列列表（需匹配角色队列） |
| GET | `/queues/{queue_type}/stats` | 队列统计数据 |
| GET | `/queues/my` | 我的队列（当前用户所属队列） |
| POST | `/queues/{queue_type}/{dispatch_id}/action` | 队列内操作派遣单 |

### 批量导入
| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/batches` | 批次列表 |
| GET | `/batches/{id}` | 批次详情 |
| GET | `/batches/{id}/records` | 批次导入明细（含失败分类标签） |
| POST | `/batches/import` | JSON 数据批量导入 |
| POST | `/batches/import-file` | 文件批量导入（支持 JSON/CSV/XLSX） |

### 审计轨迹
| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/audit-logs` | 审计日志列表 |

**Token 传递方式**：URL Query 参数 `?token=xxx` 或 `Authorization: Bearer xxx`

---

## CORS 白名单

后端已配置 CORS 白名单：
- `http://localhost:3008`
- `http://127.0.0.1:3008`

前端开发模式通过 Vinxi 代理 `/api` → `http://localhost:8008`。

---

## 批量导入失败类型

| 失败类型 | 说明 | 示例 |
|----------|------|------|
| 缺材料 | 必填字段为空 | 学生姓名、学号、企业名称、岗位、专业为空 |
| 逾期 | 实习结束时间已过 | `internship_end` 早于当前日期 |
| 退回 | 派遣单处于异常回传状态 | 重复导入已被退回的单号 |
| 并发冲突 | `_expected_version` 与当前版本不匹配 | 多人同时编辑同一派遣单 |

---

## SQLite 关键字段

| 表 | 字段 | 说明 |
|----|------|------|
| dispatch_orders | handler_id | 当前处理人 ID |
| dispatch_orders | version | 版本号（乐观锁） |
| dispatch_orders | abnormal_reason | 异常原因 |
| dispatch_orders | current_step | 当前环节（correct/process/archive） |
| dispatch_orders | diff_note | 重复回填差异记录 |
| batch_import_records | error_message | 失败明细（含分类标签） |
| audit_logs | user_id | 操作人 |
| audit_logs | version | 版本号 |
| audit_logs | action_label | 操作标签 |
| audit_logs | remark | 审计备注 |

---

## 项目结构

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
│   │   ├── seed.py             # 初始化数据（含四种失败样例）
│   │   ├── routers/
│   │   │   ├── auth_router.py
│   │   │   ├── dispatch_router.py  # 含步骤权限校验
│   │   │   ├── queue_router.py     # 含队列角色校验
│   │   │   ├── batch_router.py
│   │   │   └── audit_router.py
│   │   └── services/
│   │       ├── dispatch_service.py  # check_step_permission / check_role_permission
│   │       └── batch_service.py     # 含逾期/退回/并发冲突检测
│   ├── data/
│   │   └── dispatch.db         # SQLite 数据库（自动生成）
│   └── requirements.txt
│
└── frontend/                   # SolidStart 文件路由前端
    ├── src/
    │   ├── routes/             # 文件路由页面
    │   │   ├── index.tsx       # 工作台
    │   │   ├── login.tsx       # 登录
    │   │   ├── dispatches.tsx  # 派遣单列表
    │   │   ├── dispatch/[id].tsx  # 派遣单详情（角色按钮+并发冲突展示）
    │   │   ├── queues.tsx      # 队列管理
    │   │   ├── batches.tsx     # 批次列表
    │   │   ├── batch/import.tsx   # 批量导入（含四种失败样例预填）
    │   │   ├── batch/[id].tsx     # 批次详情（失败分类标签展示）
    │   │   └── audit.tsx       # 审计轨迹
    │   ├── components/
    │   │   ├── Layout.tsx
    │   │   ├── StatusBadge.tsx
    │   │   └── DispatchTable.tsx
    │   ├── lib/
    │   │   ├── api.ts          # API 封装
    │   │   └── auth.tsx        # 认证上下文
    │   ├── types.ts            # 类型定义
    │   ├── app.tsx             # SolidStart 应用入口
    │   ├── entry-client.tsx    # 客户端入口
    │   ├── entry-server.tsx    # 服务端入口
    │   └── root.css            # 全局样式
    ├── app.config.ts           # SolidStart 配置（含 Vite 代理）
    ├── tsconfig.json
    └── package.json
```
