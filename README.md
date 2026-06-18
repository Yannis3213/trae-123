# 🏨 酒店集团 - 月底集中处理会议订单系统

> 会议订单责任链管理系统：前厅接待（创建/补正）→ 客房主管（办理）→ 值班经理（复核/归档），三段状态「待签收 / 异常回传 / 签收完成」。

前端：**Solid.js + Vite** （端口 `3002`）
后端：**Python Flask + SQLite** （端口 `8002`）

---

## 🚀 本地启动命令

### 后端（Flask, 端口 8002）

```bash
cd backend

# 1. 安装依赖（建议使用虚拟环境）
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt

# 2. 初始化并导入 SQLite Seed 数据
python seed.py

# 3. 启动后端服务
python app.py
# 监听地址：http://localhost:8002
```

### 前端（Solid.js + Vite, 端口 3002）

```bash
cd frontend

# 1. 安装依赖
npm install

# 2. 启动开发服务器
npm run dev
# 访问地址：http://localhost:3002
```

---

## 👤 演示账号（密码统一：`123456`）

| 角色 | 账号 | 姓名 | 部门 | 可执行动作 |
|---|---|---|---|---|
| 前厅接待（会议登记员） | `reception` | 王接待 | 前厅部 | 创建会议订单 / 补正材料 |
| 前厅接待（会议登记员） | `reception2` | 赵前台 | 前厅部 | 创建会议订单 / 补正材料 |
| 客房主管（会议审核主管） | `housemaster` | 李主管 | 客房部 | 签收办理 / 退回补正 / 批量办理 |
| 客房主管（会议审核主管） | `housemaster2` | 刘主管 | 客房部 | 签收办理 / 退回补正 / 批量办理 |
| 值班经理（集团复核负责人） | `dutymanager` | 张经理 | 总经办 | 复核 / 归档 / 退回 / 导出 |

---

## 🧪 四类演示数据（Seed 自带）

| 异常类型 | 订单号 | 标题 | 当前状态 / 环节 | 说明 |
|---|---|---|---|---|
| **缺材料** | `MT20260618002` | 华东区域销售复盘会 | 异常回传 / 前厅接待（待补正） | 客房主管签收时发现：发票缺失、无签到台方案、茶歇标准不明，退回补正 |
| **逾期** | `MT20260615003` | 集团供应商年度大会 | 待签收 / 客房主管（待办理） | 办理截止时间已逾期 6 小时，预警等级「紧急」 |
| **退回** | `MT20260610004` | 新品发布会场地协调会 | 异常回传 / 客房主管（待重办） | 值班经理复核时因「费用偏差、签到表、验收单」退回客房主管 |
| **并发冲突** | `MT20260605005` | 新产品技术评审会 | 签收完成 / 已归档 | 处理日志保留了并发冲突说明，由值班经理锁定并完成归档 |

> **补正入口**：登录 `reception`（前厅接待）→ 会议订单列表 → 勾选「只看我的待办」→ 找到 `MT20260618002` → 点击「办理」→ 点击「进入补正」→ 修改后「补正提交」。

---

## 🔌 接口地址与端口

| 模块 | 地址 | 说明 |
|---|---|---|
| 前端页面 | `http://localhost:3002` | Solid.js + Vite 开发服务器 |
| 后端 API 前缀 | `http://localhost:8002/api` | Flask RESTful 接口 |
| 健康检查 | `GET http://localhost:8002/api/health` | 服务可用性检查 |
| 前端代理（Vite） | `/api` → `http://localhost:8002/api` | 已在 `vite.config.js` 配置代理，前端无需处理跨域 |

### 核心 REST 接口

#### 认证
```
POST /api/auth/login              # 登录：{ username, password }
POST /api/auth/logout             # 登出
GET  /api/auth/me                 # 当前用户信息（含权限）
GET  /api/auth/users              # 全部用户列表
```

#### 会议订单
```
GET    /api/orders                # 列表（支持 keyword / status / exception_type / warning_level / handler_role / only_my / page / per_page）
GET    /api/orders/:id            # 详情（含 logs、_actions 可用动作）
POST   /api/orders                # 前厅接待创建订单
PUT    /api/orders/:id            # 修改（补正/办理环节编辑）
POST   /api/orders/:id/correct            # 前厅接待：补正提交
POST   /api/orders/:id/sign_off           # 客房主管：签收办理
POST   /api/orders/:id/review             # 值班经理：复核
POST   /api/orders/:id/archive            # 值班经理：复核并归档
POST   /api/orders/:id/return_for_correction  # 客房主管/值班经理：退回补正/重办
POST   /api/orders/batch           # 批量操作：{ ids[], action(sign_off|archive|set_deadline), ... }
```

#### 统计 / 月底队列 / 导出
```
GET  /api/stats/dashboard         # 首页概览（按状态/环节/预警/异常统计）
GET  /api/stats/monthly_queue?only_my=true|false   # 月底队列
GET  /api/stats/export?include_completed=true       # CSV 导出
```

> **并发冲突**：所有 `POST/PUT` 修改接口支持 `_version` 参数；若版本与服务器当前值不一致，返回 HTTP 409 `ConcurrencyConflict`，前端提示用户刷新后重试。

---

## 🔐 三段状态与责任链流转

```
┌─────────────────┐     create/correct     ┌─────────────────┐    sign_off    ┌─────────────────┐
│                 │ ─────────────────────▶ │                 │ ─────────────▶ │                 │
│  前厅接待       │                        │  客房主管       │                │  值班经理       │
│  (创建/补正)    │ ◀───────────────────── │  (办理)         │ ◀───────────── │  (复核/归档)    │
│                 │   return(缺材料)       │                 │  return(退回)  │                 │
└─────────────────┘                        └─────────────────┘                └─────────────────┘
       │                                            │                                │
       │   status: exception_return                │   status: pending_sign         │   status → signed_completed
       │   handler_role: meeting_registrar         │   handler_role: meeting_auditor│   handler_role: group_reviewer
       ▼                                            ▼                                ▼
  「异常回传」                                  「待签收」                        「签收完成」
```

| 状态值 | 前端文案 | 说明 |
|---|---|---|
| `pending_sign` | **待签收** | 订单在办理或复核流程中（客房主管办理中 / 值班经理复核中均为此状态） |
| `exception_return` | **异常回传** | 被退回：需前厅接待补正 或 客房主管重办 |
| `signed_completed` | **签收完成** | 值班经理已归档，全链路结束 |

---

## ⚠️ 异常类型（持久化到 SQLite，非前端状态）

| 类型值 | 文案 | 典型场景 |
|---|---|---|
| `missing_material` | 缺材料 | 发票、签到表、验收单等缺失 |
| `overdue` | 逾期 | 超过截止时间未办理 |
| `returned` | 退回 | 复核不通过，要求重办 |
| `concurrency_conflict` | 并发冲突 | 多个用户同时操作同一订单 |

> 异常原因 `exception_reason` 字段持久化写入数据库，不依赖前端缓存。

---

## 🌐 CORS 白名单

已在 `backend/config.py` 配置：

```python
CORS_ORIGINS = [
    'http://localhost:3002',
    'http://127.0.0.1:3002',
]
```

前端 `vite.config.js` 已配置 `/api` 代理至后端 `http://localhost:8002`，开发环境无需额外配置跨域。

---

## 📁 项目结构

```
trae-123-2/
├── backend/                      # Flask 后端
│   ├── app.py                    # 应用入口
│   ├── config.py                 # 配置（端口/CORS/DB）
│   ├── models.py                 # SQLAlchemy 模型（User / MeetingOrder / Log）
│   ├── seed.py                   # SQLite 种子数据
│   ├── requirements.txt          # Python 依赖
│   ├── instance/                 # SQLite 数据库目录（运行时生成）
│   │   └── meeting.db
│   └── routes/
│       ├── __init__.py
│       ├── auth.py               # 登录/登出/当前用户
│       ├── orders.py             # 会议订单 CRUD + 状态流转
│       └── stats.py              # Dashboard / 月底队列 / CSV 导出
│
├── frontend/                     # Solid.js + Vite 前端
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js            # 代理 / 端口 3002
│   └── src/
│       ├── index.jsx             # 入口
│       ├── App.jsx               # 路由与权限
│       ├── styles/global.css     # 全局样式
│       ├── store/auth.jsx        # API 封装 + 认证 Store
│       ├── components/
│       │   ├── AppLayout.jsx     # 侧边栏+顶栏布局
│       │   └── Common.jsx        # 徽章/弹窗/分页公共组件
│       └── pages/
│           ├── Login.jsx         # 登录页
│           ├── Dashboard.jsx     # 首页概览
│           ├── OrderList.jsx     # 会议订单列表（筛选+批量操作）
│           ├── OrderDetail.jsx   # 订单详情（责任链流程+办理动作）
│           └── MonthlyQueue.jsx  # 月底集中处理队列
│
└── README.md
```

---

## 📝 说明

- 主路径：**会议预订 → 场地布置 → 费用确认**，在详情页中以三个分区清晰展示；统计/导出作为辅助功能，不喧宾夺主。
- 列表页：支持多条件筛选，可多选批量推进（批量办理 / 批量归档 / 批量设置截止时间 / 批量退回）。
- 详情页：顶部「责任链流程」三步 Stepper 可视化展示处理顺序；操作日志 Timeline 按时间倒序，含处理人、角色、状态跃迁。
- 月底队列：按 **紧急 → 预警 → 正常** 排序，卡片/列表双视图切换，每卡片突出责任人 + 剩余时间 + 异常原因。
- 本地启动后直接访问 `http://localhost:3002` 即可开始演示。
