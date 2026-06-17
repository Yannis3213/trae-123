# 客服呼叫中心-批量导入后校验升级投诉单系统

> Complaint Upgrade Management System for Call Center Batch Import Verification

全流程处理升级投诉单：**客服坐席发起 → 质检主管处理 → 客服经理确认**，支持批量导入、角色切换、线下台账、状态联动。

---

## 一、技术栈

| 层级 | 技术 | 端口 |
|------|------|------|
| 前端 | React 18 + TypeScript + Rsbuild + Ant Design 5 + Zustand | **3006** |
| 后端 | Python 3.10+ + Litestar 2.x + SQLAlchemy 2.x + Pydantic 2 | **8006** |
| 数据库 | SQLite（项目本地文件，无需单独安装） | `backend/data/app.db` |

---

## 二、目录结构

```
trae-123-6/
├── backend/                      # 后端 Python 项目
│   ├── app/
│   │   ├── routers/              # API 路由
│   │   │   ├── auth.py           # 认证（登录/获取用户）
│   │   │   ├── batches.py        # 批次管理 + 批量导入 + 台账
│   │   │   └── complaints.py     # 投诉单 CRUD + 三大流程 + 批量操作
│   │   ├── __init__.py
│   │   ├── config.py             # 配置（端口/CORS/DB URL/密钥）
│   │   ├── database.py           # SQLAlchemy 引擎 + Session
│   │   ├── models.py             # 数据模型（6张表）
│   │   ├── schemas.py            # Pydantic Schema
│   │   ├── seed.py               # 初始化数据库 + 演示数据
│   │   ├── utils.py              # 密码哈希 + JWT
│   │   └── main.py               # Litestar 入口
│   ├── data/                     # SQLite 数据目录（自动生成）
│   │   └── app.db                # 数据库文件（首次启动自动创建）
│   └── requirements.txt
├── frontend/                     # 前端 React 项目
│   ├── src/
│   │   ├── api/                  # Axios 封装 + 各模块接口
│   │   ├── components/           # 公共组件
│   │   ├── layouts/              # 主布局（菜单 + 顶栏 + 角色切换）
│   │   ├── pages/                # 页面（登录/工作台/列表/详情/批次/台账）
│   │   ├── store/                # Zustand 状态（Token/用户/角色）
│   │   ├── types/                # TypeScript 类型定义
│   │   ├── App.tsx               # 路由配置
│   │   └── main.tsx              # 应用入口
│   ├── index.html
│   ├── rsbuild.config.ts         # Rsbuild 配置（端口 3006 + 代理）
│   ├── tsconfig.json
│   └── package.json
└── README.md
```

---

## 三、SQLite 初始化

### 自动初始化（推荐）
首次启动后端服务时，会自动执行：

1. **建表**：6 张表自动 DDL
   - `users` — 用户
   - `import_batches` — 导入批次
   - `upgrade_complaints` — 升级投诉单（核心表）
   - `evidences` — 证据文件
   - `operation_logs` — 操作记录（时间轴）
   - `offline_ledgers` — 线下台账

2. **插演示数据**：
   - 3 个演示用户
   - 2 个导入批次
   - 12 条投诉单（覆盖 7 种状态）
   - 19 条操作记录 Timeline
   - 14 条证据

### 手动重置
删除 SQLite 文件后重启后端即可重新初始化：
```bash
rm -f backend/data/app.db
# 然后重启后端，自动重建
```

---

## 四、演示账号 & 异常入口

| 角色 | 用户名 | 密码 | 姓名 | 职责 / 可见队列 |
|------|--------|------|------|-----------------|
| 🎧 客服坐席 | `agent01` | `agent123` | 张坐席 | 发起投诉升级 / 待提交 / 重新提交 / 已退回 |
| 🔍 质检主管 | `super01` | `super123` | 李主管 | 责任转派 / 异常记录 / 待质检 / 主管退回 |
| ✅ 客服经理 | `mgr01` | `mgr123` | 王经理 | 赔付确认 / 待复核 / 已完成 / 主管审核前可见坐席+主管记录 |

> **登录页顶部会显示全部三个账号提示**，也可直接复制粘贴。

### 异常入口（快速测试用）
- 状态为「**已退回**」的投诉单 → 坐席端可测试 **重新提交**
- 状态为「**主管退回**」的投诉单 → 主管端可测试 **主管重提**
- 「差异 / 重复」字段 → 线下台账 Tab 查看差异对比

---

## 五、本地启动命令

### 5.1 启动后端（端口 8006）
```bash
cd backend
# 1. 安装依赖（首次）
pip install -r requirements.txt

# 2. 启动服务（自动建库+插数据+热重载）
uvicorn app.main:app --host 0.0.0.0 --port 8006 --reload
```

后端地址：
- API 根路径：`http://localhost:8006/api`
- Swagger 文档：`http://localhost:8006/schema`（可在线调试接口，点右上角「Authorize」填 Bearer Token）

---

### 5.2 启动前端（端口 3006）
```bash
cd frontend
# 1. 安装依赖（首次）
npm install
# 或 pnpm install / yarn

# 2. 启动开发服务器
npm run dev
```

前端地址：`http://localhost:3006`

> Rsbuild 已配置 `/api` 自动代理到 `http://localhost:8006`，无需手动处理跨域。

---

## 六、CORS 白名单

后端 `backend/app/config.py` 中配置：
```python
cors_origins = [
    "http://localhost:3006",
    "http://127.0.0.1:3006",
]
```
支持：
- 全部 HTTP 方法（GET/POST/PUT/DELETE/PATCH/OPTIONS）
- 所有 Header
- `credentials: true`（Cookie / Authorization 透传）

如需新增来源，修改 `config.py` 的 `cors_origins` 列表即可。

---

## 七、核心接口地址一览

> 全部以 `/api` 为前缀，返回 JSON。请求需带 `Authorization: Bearer <token>`。

### 7.1 认证
| 方法 | 路径 | 说明 |
|------|------|------|
| `POST` | `/api/auth/login` | 登录，返回 `{ accessToken, tokenType, user }` |
| `GET`  | `/api/auth/me` | 获取当前登录用户信息 |

### 7.2 批次管理 / 批量导入
| 方法 | 路径 | 说明 |
|------|------|------|
| `POST` | `/api/batches/import` | 批量导入（JSON 数组/文件）→ 自动查重+差异检测+写入台账 |
| `GET`  | `/api/batches` | 批次列表 |
| `GET`  | `/api/batches/{id}` | 批次详情（含重复/差异/拦截明细） |

### 7.3 投诉单（核心）
| 方法 | 路径 | 说明 |
|------|------|------|
| `GET`  | `/api/complaints` | 列表 + **按状态 7 分组**返回（待提交/重新提交/待质检/已退回/待复核/主管退回/已完成）|
| `GET`  | `/api/complaints/stats/overview` | 按角色维度统计 + overall 总览 |
| `GET`  | `/api/complaints/{id}` | 详情（含操作记录 + 证据） |
| `PUT`  | `/api/complaints/{id}` | 修改基础信息 |
| `POST` | `/api/complaints/{id}/upgrade` | **① 客服坐席发起升级** → 状态→待质检，可写证据/备注 |
| `POST` | `/api/complaints/{id}/transfer` | **② 质检主管责任转派** → 状态→待复核，可写转派部门/处理人/异常原因/证据/结果 |
| `POST` | `/api/complaints/{id}/confirm` | **③ 客服经理赔付确认** → 状态→已完成/主管退回，可写赔付金额/方式/证据/备注 |
| `POST` | `/api/complaints/{id}/reject` | 退回（主管→坐席退回 / 经理→主管退回） |
| `POST` | `/api/complaints/{id}/resubmit` | 重新提交（坐席/主管） |
| `POST` | `/api/complaints/batch-upgrade` | 批量升级 |
| `POST` | `/api/complaints/batch-transfer` | 批量转派 |
| `POST` | `/api/complaints/batch-confirm` | 批量确认 |
| `POST` | `/api/complaints/batch-reject` | 批量退回 |
| `GET`  | `/api/complaints/{id}/operations` | 操作记录 Timeline |

---

## 八、核心流程说明

```
 客服坐席                          质检主管                          客服经理
    │                                │                                │
    │ ① 发起升级                      │                                │
    ├───────────────────────► 待质检 ─┤                                │
    │ （写证据/备注）                 │ ② 责任转派                      │
    │                                ├───────────────────────► 待复核 ─┤
    │                                │ （转派部门/处理人/异常原因）     │ ③ 赔付确认
    │                                │                                ├─────────────► 已完成
    │                                │ 退回坐席                        │ （金额/方式/证据）
    │ ◄─────────────────────── 已退回 │                                │
    │ 重新提交                         │ 退回主管                        │
    ├───────────────────────► 重新提交 │◄─────────────────────── 主管退回
    │                                │ 重提                            │
    │                                ├───────────────────────► 待复核 ─┤
```

**三大功能模块支持的字段修改：**

| 模块 | 可修改字段 |
|------|-----------|
| 🟢 投诉升级（坐席） | `status=待质检` + `agent_remark` + `agent_evidence[]` + 操作记录 |
| 🟡 责任转派（主管）| `status=待复核` + `assigned_dept` + `assigned_handler` + `exception_reason` + `supervisor_result` + `supervisor_evidence[]` + `supervisor_remark` + 操作记录 |
| 🔴 赔付确认（经理）| `status=已完成/主管退回` + `compensation_amount` + `compensation_method` + `manager_result` + `manager_evidence[]` + `manager_remark` + 操作记录 |

**列表分组规则：**
按「**待提交**」「**已退回**」「**重新提交**」+ 其他 4 种状态分组展示，点击 Tab 快速筛选。

**线下台账能力：**
- ✅ 批次号 / 来源记录
- ✅ 原文保存
- ✅ 关键字段差异检测（姓名/电话/金额/类型）
- ✅ 重复回填拦截（手机号+投诉内容关键字）
- ✅ 拦截原因标记

**数据一致性保障：**
- 每次操作后刷新：列表 → 详情 → 统计 → 操作记录 同步刷新
- 操作日志不可篡改，自动写入时间轴
- 状态流转严格校验（当前状态 → 目标状态）

---

## 九、端口统一

| 服务 | 端口 | 访问地址 |
|------|------|---------|
| 前端 Rsbuild | **3006** | http://localhost:3006 |
| 后端 Litestar | **8006** | http://localhost:8006 |

修改端口位置：
- 前端：`frontend/rsbuild.config.ts` → `server.port`
- 后端：`backend/app/config.py` → `app_port`（同时记得改前端 `rsbuild.config.ts` 的 proxy target 和 `config.py` 的 `cors_origins`）

---

## 十、常见问题

**Q: 启动后提示数据库文件不存在？**
A: 首次启动会自动创建 `backend/data/app.db`，如未创建请检查 `backend/data` 目录是否存在并有写入权限。

**Q: 登录提示 401？**
A: 确认后端已启动（端口 8006）。浏览器打开 http://localhost:8006/schema 验证服务是否正常。

**Q: 角色切换后菜单/列表不变？**
A: 刷新页面或重新进入投诉单列表即可重新拉取对应当前角色的可见数据。

**Q: 如何重新生成演示数据？**
A: 删除 `backend/data/app.db` 后重启后端，会自动建表并插入最新演示数据。
