# 🦷 口腔连锁门诊 - 批量导入后校验会员服务单系统

面向口腔连锁门诊的会员服务单全流程校验管理系统。解决 **会员储值、消费核销、售后回访数据对不上** 的痛点，围绕 **批量导入后校验会员服务单** 搭建可演示的前后端分离系统。

---

## 🔗 快速导航

- [技术栈](#技术栈)
- [端口说明](#端口说明)
- [SQLite 初始化](#sqlite-初始化)
- [演示账号](#演示账号)
- [异常入口](#异常入口)
- [本地启动命令](#本地启动命令)
- [CORS 白名单](#cors-白名单)
- [接口地址总览](#接口地址总览)
- [功能特性](#功能特性)
- [目录结构](#目录结构)

---

## 技术栈

| 层级 | 技术 | 版本 |
|------|------|------|
| 前端 | **Preact + Vite** | Preact 10 / Vite 5 |
| 后端 | **Go + Gin** | Go 1.21 / Gin 1.10 |
| 数据库 | **SQLite 3** | 本地嵌入式 |
| 鉴权 | Token 会话 + bcrypt | - |
| CORS | gin-contrib/cors v1.7.2 | - |
| ORM | 原生 SQL (database/sql + go-sqlite3) | - |

---

## 端口说明

| 服务 | 端口 | 访问地址 |
|------|------|----------|
| **前端 (Preact/Vite)** | `3010` | http://localhost:3010 |
| **后端 (Go/Gin)** | `8010` | http://localhost:8010 |

> 前端已配置 `/api` 代理到后端 `http://localhost:8010/api`，无需跨域配置前端也能直接访问。

---

## SQLite 初始化

### 数据库位置
后端启动后，会在 **`backend/dental_clinic.db`** 自动创建 SQLite 数据库文件（WAL 模式）。

### 初始化流程
1. 后端服务首次启动时，`backend/initDb.go` 自动创建所有表结构（共 11 张表）
2. 紧接着 `backend/seed.go` 自动插入演示数据（仅首次，通过 `users` 表是否为空判断）
3. 重启服务不会重复插入（数据持久化在 `.db` 文件中）

### 重建数据库（如需重置演示数据）
```bash
cd backend
rm -f dental_clinic.db dental_clinic.db-wal dental_clinic.db-shm server.log
go run .   # 重新启动即可重建
```

### 核心表结构

| 表名 | 用途 |
|------|------|
| `users` | 用户（系统账号）与角色 |
| `members` | 会员档案（含储值余额） |
| `service_orders` | **会员服务单（核心队列）** |
| `process_tracks` | 服务单处理轨迹（审计留痕） |
| `attachments` | 服务单附件（收费凭证/病历等） |
| `import_batches` | 批量导入批次记录 |
| `import_failures` | 批量导入失败明细（逐行错误原因） |
| `stored_value_records` | 会员储值凭证（证据链） |
| `consumption_records` | 会员消费核销（证据链） |
| `followup_records` | 售后回访记录（证据链） |

---

## 演示账号

> 登录页点击账号卡片可快速填入。

| 用户名 | 密码 | 角色 | 所属门店 | 权限说明 |
|--------|------|------|----------|----------|
| **admin** | `admin123` | 系统管理员 | 总部 | 全部权限：冲突判定、强制状态变更、删除、全门店查看 |
| **clinic_mgr** | `mgr123` | 门店经理 | 朝阳门诊 | 审批、分配责任人、批量推进（仅限本门店状态） |
| **finance** | `fin123` | 财务 | 朝阳门诊 | 金额核验、储值/消费对账、审计备注填写 |
| **nurse** | `nurse123` | 导诊护士 | 朝阳门诊 | 会员身份核验、录入服务信息、售后回访录入 |
| **auditor** | `audit123` | 审计员 | 总部 | 全流程审计、状态冲突判定、驳回、备注审计 |
| **clinic_mgr2** | `mgr456` | 门店经理 | 海淀门诊 | 海淀门诊审批与推进 |
| **nurse2** | `nurse456` | 导诊护士 | 海淀门诊 | 海淀门诊核验与回访 |

---

## 异常入口

> 系统内置演示的异常场景数据，直接访问即可体验：

### 🔺 状态冲突/待审计
- **入口1**: 登录后首页「告警区」→ 点击「⚔️ 状态冲突 - X 笔」
- **入口2**: 左侧「服务单队列」→ 筛选条件「冲突/逾期」→「仅状态冲突」
- **入口3**: URL 直接访问：`/#/orders?hasConflict=true`

### ⚠️ 批量导入失败
- **入口1**: 左侧「导入失败查询」→ 全局查看所有批次失败
- **入口2**: 左侧「批量导入中心」→「导入批次」Tab → 点击「失败」链接
- **入口3**: 批次详情页：`/#/import/batches/BATCH2026001` →「失败原因」Tab
- **入口4**: 导入完成结果弹窗 →「查看失败明细」按钮

### ⏰ 逾期订单
- 订单列表中：已逾期行显示为「橙色背景」+「逾期」标签
- 筛选可通过「状态」结合列表判断

### 🔴 队列刷新前核验异常
- 推进状态时，若责任人/截止时间/处理意见为空，会弹出具体缺少字段和**需要谁补正**
- 单条状态推进时：返回 `missing` 字段 + `needBy` 角色
- 批量推进时：失败列表逐行标注缺失字段与补正人

---

## 本地启动命令

### 前置条件
- **Go** ≥ 1.21
- **Node.js** ≥ 18
- **npm** 或 **pnpm** 任意包管理器

### 🐧 方式一：分别启动（推荐开发调试）

#### 1. 启动后端 Go 服务 (端口 8010)
```bash
cd backend

# 首次安装依赖
go mod download
go mod tidy   # （可选）整理依赖

# 启动服务（首次启动会自动建库+插入演示数据）
go run .
```

成功输出应包含：
```
Starting server on port 8010...
CORS allowed origins: http://localhost:3010
Seed data completed successfully!
```

#### 2. 启动前端 Vite 服务 (端口 3010)
```bash
# 新开终端
cd frontend

# 首次安装依赖
npm install   # 或 pnpm install / yarn

# 启动开发服务器
npm run dev
```

成功输出应包含：
```
➜  Local:   http://localhost:3010/
```

#### 3. 访问系统
打开浏览器访问 **http://localhost:3010**

---

### 🚀 方式二：生产构建启动

```bash
# 后端编译
cd backend && go build -o dental-server . && ./dental-server

# 前端构建
cd frontend && npm run build
npm run preview   # 预览生产构建（端口 3010）
```

---

## CORS 白名单

配置位置：`backend/main.go` 中的 `corsConfig`

| 允许来源 | 说明 |
|----------|------|
| `http://localhost:3010` | ✅ 前端默认端口（主要） |
| `http://127.0.0.1:3010` | ✅ IP 形式访问 |
| `http://localhost:3000` | ✅ 兼容 Vite 旧默认端口 |

### 允许的请求方法
```
GET, POST, PUT, PATCH, DELETE, OPTIONS
```

### 允许的请求头
```
Origin, Content-Type, Authorization, Accept, X-Requested-With
```

### 鉴权方式
请求 Header：
```
Authorization: Bearer <登录返回的 token>
```

---

## 接口地址总览

> **基础地址 (Base URL):** `http://localhost:8010/api`
> 前端通过代理直接访问 `/api/xxx`

### 1. 认证接口 `/auth`
| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/auth/login` | 登录（返回 user + token） |
| POST | `/auth/logout` | 退出登录 |
| GET | `/auth/me` | 获取当前登录用户 |
| GET | `/auth/roles` | 获取角色列表 + 权限说明 |
| GET | `/auth/users` | 获取全部用户列表（可按 role/clinic 筛选） |

### 2. 会员服务单队列接口 `/service-orders`
| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/service-orders` | **服务单列表（分页+条件筛选+角色权限过滤）** |
| GET | `/service-orders/:id` | **服务单详情（含证据链+轨迹+失败原因）** |
| POST | `/service-orders` | 手工新建服务单 |
| PUT | `/service-orders/:id` | 修改服务单（核验责任人/截止/意见/备注） |
| PATCH | `/service-orders/:id/status` | **单条推进状态**（冲突检测+保留原值+补正提示） |
| PATCH | `/service-orders/batch-status` | **批量推进状态**（逐条返回成功/失败/原因） |
| DELETE | `/service-orders/:id` | 删除服务单（仅 admin） |
| GET | `/service-orders/:id/check-conflict` | 查询该单的核验规则 + 状态流转 |
| GET | `/service-orders/status-options` | 当前角色可推进到的状态列表 |
| GET | `/service-orders/service-types` | 服务类型字典（含证据类别） |

> **列表筛选参数**：`page`, `pageSize`, `keyword`, `status`, `clinic`, `serviceType`, `source`(batch_import/manual), `responsible`, `memberNo`, `dateFrom`, `dateTo`, `hasConflict`, `sortBy`, `sortOrder`

### 3. 批量导入接口 `/import`
| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/import/preview` | **上传 CSV → 预览校验结果**（multipart/form-data, file 字段） |
| POST | `/import/upload` | **确认导入**（返回部分成功/失败明细） |
| GET | `/import/batches` | 导入批次列表（分页+搜索） |
| GET | `/import/batches/:batchNo` | 批次详情（成功订单列表+统计） |
| GET | `/import/batches/:batchNo/failures` | 批次失败明细（分页） |
| GET | `/import/failures` | **全局失败查询**（所有批次聚合） |
| GET | `/import/template` | **下载 CSV 导入模板**（UTF-8 BOM） |

### 4. 处理轨迹接口 `/tracks`
| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/tracks` | 查询轨迹（按 serviceOrderId 筛选） |
| POST | `/tracks` | 手动追加一条轨迹 |

### 5. 附件接口 `/attachments`
| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/attachments` | 查询附件（按 serviceOrderId 筛选） |
| POST | `/attachments` | 登记上传附件元数据 |

### 6. 证据链接口 `/evidences`
| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/evidences` | 按订单查询三条证据链汇总：储值/消费/回访 |

### 7. 会员接口 `/members`
| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/members` | 会员列表（分页 + 关键词搜索） |
| GET | `/members/:id` | 会员详情 + 消费统计 |
| POST | `/members` | 新增会员 |

### 8. 统计接口 `/statistics`
| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/statistics/dashboard` | **首页 Dashboard 全套统计**（状态分布+对账+告警） |
| GET | `/statistics/clinic` | 门店维度统计（完成率、冲突数） |
| GET | `/statistics/service-type` | 服务类型分析（单数/金额/储值消费比） |
| GET | `/statistics/role-workload` | 角色工作量统计（操作次数/订单数） |

### 9. 健康检查
| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/health` | 无需鉴权，返回 `{status: "ok", port: "8010"}` |

---

## 功能特性

### 1. 首页围绕会员服务单队列
- ✅ 服务单队列首页：列表 + 分页 + 多条件筛选 + 角色权限过滤
- ✅ 顶部告警区：逾期订单、状态冲突、导入失败数量可直接跳转处理
- ✅ 状态概览卡：9 种状态分布点击即筛选
- ✅ 统计与明细一致：Dashboard 统计 = 列表聚合 = 详情累加（同源 SQL）

### 2. 储值/消费/回访 证据摘要 + 详情入口
- ✅ 详情页「证据摘要」6 宫格入口（储值凭证、消费核销、售后回访、附件、轨迹、失败原因）
- ✅ 摘要数字 = Tab 内明细条数 = 数据库 COUNT（三重一致）
- ✅ 每条证据含「凭证是否上传」标记，追溯原始路径

### 3. 队列刷新前核验
- ✅ 推进前强制核验：责任人、截止时间、处理意见
- ✅ 审计备注可选核验（财务/审计角色）
- ✅ 核验失败：返回缺少字段 + **明确「需要谁补正」**（如门店经理分配责任人、处理人填意见等）
- ✅ 核验规则页可查：`check-conflict` 接口返回每个字段的责任角色

### 4. 状态冲突处理
- ✅ 目标状态 = 当前状态时：**保留原值不修改**
- ✅ 返回 `preserved: true` 标记 + `needCorrectBy` 提示
- ✅ 可选「强制变更」，需审计管理员填写冲突说明
- ✅ 冲突状态（conflict）仅审计员/管理员可解除

### 5. 角色切换 & 边界
- ✅ 登录切换账号 = 切换角色（7 个演示账号覆盖全角色）
- ✅ 服务单列表按角色自动过滤可见状态
- ✅ 推进状态仅允许跳转到角色权限内的目标状态
- ✅ 权限不足返回：需哪个角色介入（需审计/需经理/需财务）

### 6. 批量推进 失败明细不止总提示
- ✅ 批量推进返回：`successList` 成功订单 + **`failures` 逐条失败明细**
- ✅ 失败原因分类：状态冲突（保留原值）/ 信息不完整（标注缺什么字段+补正人）
- ✅ 弹窗内表格展示每一条失败的详情，而非仅 Toast 提示

### 7. 批量导入 部分成功/失败
- ✅ 上传 → 预览校验（逐条返回 Errors 数组）
- ✅ 确认导入 → 支持部分成功（成功的入库，失败的登记）
- ✅ 失败记录进入 `import_failures`，批次维度+全局维度双入口查询
- ✅ 批次详情：成功订单 Tab + 失败原因 Tab 分开展示
- ✅ 失败原因含：原始行号、原始数据、具体错误说明（非笼统的「N条失败」）

### 8. 详情证据链 & 处理轨迹
- ✅ 时间轴式处理轨迹：谁、什么角色、什么时间、做了什么、状态怎么变
- ✅ 附件列表：文件类型（收费凭证/病历/影像...）+ 上传人
- ✅ 储值/消费/回访三条证据链，每条独立表格
- ✅ 导入失败关联：若该订单所在批次有失败，详情页「失败原因」Tab 自动关联展示

### 9. 列表统计与明细不打架
- ✅ 所有统计数据 = 同 SQL 条件下的聚合查询（同一张表同条件）
- ✅ Dashboard 状态数量 = 列表顶部状态卡数量 = 实际筛选数量
- ✅ 服务单金额 = 储值金额 + 消费金额；对账卡片显示进度条对比

---

## 目录结构

```
trae-123/
├── README.md                    # 本文件
├── frontend/                    # Preact + Vite 前端
│   ├── package.json             # 依赖与脚本（dev 端口 3010）
│   ├── vite.config.js           # Vite 配置（代理 /api → :8010）
│   ├── index.html
│   └── src/
│       ├── main.jsx             # 入口
│       ├── App.jsx              # 路由 + 鉴权拦截
│       ├── utils/api.js         # API 请求封装（自动带 Token）
│       ├── styles/global.css    # 全局样式 + 组件类
│       ├── components/
│       │   └── Layout.jsx       # 侧边栏 + 顶栏布局
│       └── pages/
│           ├── Login.jsx               # 登录页（演示账号快速填入）
│           ├── Dashboard.jsx           # 首页：数据总览 + 告警
│           ├── OrdersQueue.jsx         # 服务单队列（筛选+批量推进）
│           ├── OrderDetail.jsx         # 服务单详情（证据链+轨迹+核验）
│           ├── ImportCenter.jsx        # 批量导入（上传/预览/确认/批次）
│           ├── ImportBatchDetail.jsx   # 批次详情（成功/失败明细）
│           ├── FailuresList.jsx        # 导入失败全局查询
│           └── Members.jsx             # 会员列表
└── backend/                     # Go + Gin 后端
    ├── go.mod                   # Go 模块依赖
    ├── main.go                  # 入口（CORS 配置 + 路由注册 + 端口 8010）
    ├── initDb.go                # SQLite 初始化 + 11 张表 + 索引
    ├── seed.go                  # 演示数据（用户/会员/服务单/轨迹/附件/批次/失败/证据链）
    ├── auth.go                  # /auth/* 接口 + 鉴权中间件
    ├── service_orders.go        # /service-orders/* 核心接口
    ├── members.go               # /members/* 接口
    ├── import.go                # /import/* 批量导入接口 + 校验逻辑
    ├── tracks.go                # /tracks/* 处理轨迹接口
    ├── attachments.go           # 附件 + 证据链（储值/消费/回访）接口
    └── statistics.go            # /statistics/* 统计聚合接口
```

---

## 常见问题

### Q1: 首次启动后端报错 `gcc` 相关？
`mattn/go-sqlite3` 是 CGO 包。macOS 需安装 Xcode Command Line Tools：
```bash
xcode-select --install
```
Linux 需要 `build-essential`，Windows 需要 TDM-GCC/MinGW。

### Q2: 前端启动后 API 请求 401？
检查浏览器 DevTools 是否发送了 `Authorization: Bearer xxx` 头。正常流程：
1. 登录 → 返回 `user.token`
2. 存入 `localStorage`
3. `utils/api.js` 自动注入请求头

### Q3: 想重置演示数据？
删除 `backend/dental_clinic.db` 后重启后端即可。

### Q4: 如何更换端口？
- 后端：修改 `backend/main.go` 顶部 `BackendPort` 常量
- 前端：修改 `frontend/vite.config.js` 的 `server.port` 和代理目标端口 + `frontend/package.json` 的 dev 端口

---

© 2026 口腔连锁门诊会员服务单校验系统 · 演示版本 v1.0.0
