# 物业服务中心 · 批量导入后校验巡检整改单系统

以项目经理复核视角反推的页面结构，流程按岗位流转：**客服管家建单 → 维修主管推进 → 项目经理复核**。
所有状态统一口径：**待签收 / 异常回传 / 签收完成**，不混用其他名词。

---

## 技术栈

| 层 | 选型 | 端口 |
|---|---|---|
| 前端 | Preact 10 + Vite 5 + preact-router | **3008** |
| 后端 | Node.js + Hono 4 | **8008** |
| 数据库 | SQLite (better-sqlite3)，本地文件 `backend/data/inspection.db` | — |
| 跨域 | 前端 Vite 代理 `/api` → 后端 8008；后端 CORS 只允许 `http://localhost:3008` | 同口径 |

---

## 目录结构

```
.
├── backend/                # Hono + SQLite 后端
│   ├── package.json
│   └── src/
│       ├── index.js        # 入口，监听 8008
│       ├── db.js           # SQLite 连接
│       ├── init-db.js      # 数据库初始化脚本（建表 + 演示账号）
│       └── routes/
│           ├── auth.js     # 登录 / 用户
│           ├── orders.js   # 巡检整改单 CRUD + 状态流转
│           ├── batch.js    # 批量导入校验 + 批次查询
│           └── audit.js    # 审计轨迹（巡检整改单 + 批量）
├── frontend/               # Preact + Vite 前端
│   ├── package.json
│   ├── vite.config.js      # 绑定 3008，代理 /api 到 8008
│   ├── index.html
│   └── src/
│       ├── App.jsx         # 登录 + 路由 + 侧边栏
│       ├── api.js          # 请求封装
│       ├── styles.css
│       └── pages/
│           ├── Home.jsx            # 首页 · 巡检整改单队列
│           ├── OrderList.jsx       # 巡检整改单列表
│           ├── OrderDetail.jsx     # 巡检整改单详情 + 审计轨迹
│           ├── BatchImport.jsx     # 批量导入校验
│           ├── BatchList.jsx       # 批量结果查询
│           ├── BatchDetail.jsx     # 批次详情 + 失败原因 + 批量审计
│           └── AuditLog.jsx        # 审计轨迹总览
└── README.md
```

---

## 快速启动

### 1. 安装依赖

```bash
# 后端
cd backend && npm install

# 前端（新开一个终端）
cd frontend && npm install
```

### 2. 初始化数据库（建表 + 演示账号 + 数据文件）

```bash
cd backend
npm run init-db
```

首次执行会在 `backend/data/inspection.db` 创建 SQLite 数据库文件。

### 3. 启动后端服务（监听 8008）

```bash
cd backend
npm start
# 或开发模式：npm run dev
```

验证：`curl http://localhost:8008/health` 返回 `{"status":"ok"}`

### 4. 启动前端（绑定 3008）

```bash
cd frontend
npm run dev
```

浏览器打开：**http://localhost:3008**

---

## 演示账号

| 岗位 | 用户名 | 密码 | 权限 |
|---|---|---|---|
| **客服管家** | `kefu01` | `123456` | 建单、批量导入、编辑待签收、异常回传 |
| **维修主管** | `weixiu01` | `123456` | 批量导入、推进待签收→异常回传/签收完成 |
| **项目经理** | `xiangmu01` | `123456` | 复核、签收完成↔异常回传、审计查看 |

### 岗位流转矩阵

| 角色 | 从状态 | 可变更为 |
|---|---|---|
| 客服管家 | 待签收 | 待签收 / 异常回传 |
| 维修主管 | 待签收 | 异常回传 / 签收完成 |
| 维修主管 | 异常回传 | 异常回传 / 签收完成 |
| 项目经理 | 异常回传 | 异常回传 / 签收完成 |
| 项目经理 | 签收完成 | 签收完成 / 异常回传 |

---

## 数据库说明（SQLite 本地表）

### `inspection_orders` 巡检整改单主表

| 字段 | 说明 |
|---|---|
| `order_no` | 唯一单号，格式 `XJZGYYYYMMDD####` |
| `status` | 状态，CHECK 约束只允许：`待签收 / 异常回传 / 签收完成` |
| `category` | 类别：`公共巡检 / 隐患整改 / 复查关闭` |
| `current_handler` | 当前处理人 |
| `version` | 乐观锁版本号，从 1 递增 |
| `evidence_summary` | 公共巡检 → 证据摘要 |
| `hidden_danger_summary` | 隐患整改 → 隐患摘要 |
| `recheck_summary` | 复查关闭 → 复查摘要 |
| `audit_remark` | 审计备注（最近一次流转写入） |

### `batch_imports` / `batch_import_items` 批量导入
- 批次级记录总成功/失败数
- 每条明细落地：行号、单号、成功标记、**可读失败原因**、关联订单ID

### `audit_trails` 巡检整改单审计
每条流转/编辑/批量导入全记录：动作、状态前后、版本前后、操作人+岗位、审计备注

### `batch_audits` 批量审计
批次级审计：开始 / 完成 / 异常回滚

---

## 页面导航（只出现三个状态标签）

```
┌─────────────────────────────────────────────────┐
│ 物业服务中心                              [退出] │
│ 批量导入后校验巡检整改单                        │
├────┬────────────────────────────────────────────┤
│ 🏠 │ 首页队列                                    │
│    │   └ 三栏看板：待签收 | 异常回传 | 签收完成    │
│    │   └ 三类证据摘要入口：公共巡检/隐患整改/复查关闭 │
│ 📋 │ 巡检整改单列表                               │
│    │   └ 搜索：状态(3种) + 类别 + 关键字 + 分页     │
│    │   └ 详情入口 → 审计轨迹时间线                 │
│ 📥 │ 批量导入校验                                 │
│    │   └ JSON 输入 + 预置失败用例                 │
│    │   └ 结果：部分成功/失败原因/成功率/跳转详情    │
│ 📊 │ 批量结果查询                                 │
│    │   └ 批次列表 → 批次详情（成功/失败/审计）      │
│ 📜 │ 审计轨迹                                     │
│    │   └ Tab：巡检整改单审计 / 批量审计             │
└────┴────────────────────────────────────────────┘
```

---

## 常见异常与可读失败原因

| 异常类型 | 触发场景 | 前端/后端提示 |
|---|---|---|
| **缺证据** | 类别=公共巡检但 evidence_summary 为空；类别=隐患整改缺 hidden_danger_summary；类别=复查关闭缺 recheck_summary；状态=签收完成缺证据和复查 | `第X行：类别为 [公共巡检] 时，证据摘要（evidence_summary）不可缺证据` |
| **旧版本** | 导入的 order_no 已存在于 inspection_orders 表；或编辑提交的 version 与数据库不一致 | `旧版本冲突：当前版本 v3，提交版本 v1，请刷新后重试` |
| **状态冲突** | 同一批次内重复 order_no；或状态不在三值范围内；或流转时角色无权跨状态 | `第X行：批次内重复单号 [...]（状态冲突）` |
| **越权** | 角色不在流转矩阵里；非客服管家创建；非客服/维修批量导入 | `越权操作：项目经理 无权将状态从 [待签收] 变更为 [签收完成]` |
| **数据库文件不存在** | 未执行 init-db 直接启动后端 | `启动失败，ENOENT ... data/inspection.db 请先执行 npm run init-db` |
| **CORS 被拦截** | 非 3008 端口访问后端 8008 | 浏览器控制台：`No 'Access-Control-Allow-Origin' header` |
| **500 条上限** | 单次批量导入超过 500 条 | `单次批量导入不能超过500条` |
| **必填缺失** | 创建/导入时 title 为空 | `整改单标题不能为空` |
| **JSON 格式错** | 批量导入 JSON 解析失败 | `JSON 格式错误：Unexpected token ...` |

---

## 接口列表（前缀 `/api`）

### 认证
| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/auth/login` | 登录，返回用户信息 |
| GET | `/auth/users` | 用户列表 |

### 巡检整改单
| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/orders?status&category&keyword&page&size` | 列表（分页） |
| GET | `/orders/queue/stats` | 首页队列统计 |
| GET | `/orders/:id` | 详情 |
| POST | `/orders` | 创建（客服管家），需 Header `X-Username` `X-Role` |
| PUT | `/orders/:id` | 编辑（带 version 乐观锁） |
| PUT | `/orders/:id/status` | 状态流转（按岗位矩阵校验） |

### 批量
| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/batch/import` | 批量导入校验，允许部分成功，返回每行失败原因 |
| GET | `/batch?keyword&page&size` | 批次列表 |
| GET | `/batch/:id` | 批次详情（含明细+关联订单状态） |
| GET | `/batch/:id/failures` | 只看失败明细 |

### 审计
| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/audit/order/:orderId` | 单订单审计时间线 |
| GET | `/audit/batch/:batchId` | 单批次审计 |
| GET | `/audit/all?type=order\|batch&page&size` | 审计总览 |

---

## 启动命令速查

```bash
# 1. 初始化（首次）
cd backend && npm install && npm run init-db

# 2. 后端（终端1，8008）
cd backend && npm start

# 3. 前端（终端2，3008）
cd frontend && npm install && npm run dev

# 浏览器访问 http://localhost:3008
```

---

## 名词统一约定（严格遵守，不混用）

| 规范名 | 禁止使用的其他说法 |
|---|---|
| **巡检整改单** | 工单 / 整改令 / 问题单 / 任务单 / 派单 |
| **待签收** | 待处理 / 待派单 / 新建 / 未开始 |
| **异常回传** | 退回 / 驳回 / 异常 / 返工 |
| **签收完成** | 已完成 / 已关闭 / 已归档 / 完结 |
| **当前处理人** | 执行人 / 负责人 / 受理人 / 指派给 |
| **版本** | 修订号 / 迭代号 / revision |
| **审计轨迹** | 操作日志 / 变更记录 / 历史 |
| **批量结果** | 导入日志 / 上传记录 / 批次报告 |
| **证据摘要** | 现场记录 / 照片说明 / 凭证 |
| **项目经理复核** | 审核 / 审批 / 终审 |

---

## 本地 SQLite 文件路径

- **macOS / Linux**：`backend/data/inspection.db`
- 清空数据：删除 `backend/data/` 整个目录后重新执行 `npm run init-db`
