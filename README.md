# 畜牧养殖场 - 批量导入后校验出栏申请单系统

> 责任链模式：**饲养员 建单 → 兽医主管 推进 → 场长 复核**
>
> 主路径：**出栏申请 → 检疫确认 → 销售交接**
>
> 统计分组：**待补正 / 复核中 / 办结**，办理动作优先于统计和导出

---

## 📦 技术栈

| 层级 | 框架 | 数据库 | 端口 |
|------|------|--------|------|
| 前端 | Nuxt 3 + Vue 3 + TypeScript + Element Plus + Pinia | - | **3002** |
| 后端 | NestJS 10 + TypeScript + TypeORM + Swagger + JWT | SQLite (better-sqlite3) | **8002** |

---

## 🚀 快速开始（本地运行）

### 0. 环境前置

- Node.js >= 18
- npm / pnpm / yarn

---

### 1. 安装依赖

```bash
# 后端
cd backend
npm install

# 前端（新开终端）
cd frontend
npm install
```

---

### 2. 初始化 SQLite 数据库 + 演示数据

```bash
cd backend
npm run db:init
```

执行后会在 `backend/data/livestock.db` 生成 SQLite 数据库文件，并初始化：
- 3 个演示账号
- 11 条演示出栏申请单（覆盖所有状态：待补正、已导入、复核中、检疫通过、退回、逾期、办结…）
- 21 条附件记录
- 7 条操作日志（完整链路样例）
- 1 个演示导入批次（12 行，10 成功 / 2 失败）
- 3 条审计日志

---

### 3. 启动后端服务（端口 8002）

```bash
cd backend
npm run start:dev
```

启动成功后：
- **后端服务**：http://localhost:8002
- **接口前缀**：http://localhost:8002/api
- **Swagger 文档**：http://localhost:8002/api/docs（可直接调试接口）

---

### 4. 启动前端服务（端口 3002）

```bash
cd frontend
npm run dev
```

启动成功后：
- **前端系统**：http://localhost:3002

---

## 🔑 演示账号

| 账号 | 密码 | 角色 | 权限说明 |
|------|------|------|----------|
| `feeder` | `feeder123` | **饲养员** (FEEDER) | 仅查看自己创建的申请单；补正材料、提交、在退回后重新提交 |
| `vet` | `vet123` | **兽医主管** (VET_SUPERVISOR) | 领取队列 → 核验材料 → 上传检疫报告/现场照片 → 检疫通过或退回 |
| `manager` | `manager123` | **场长** (FARM_MANAGER) | 领取队列 → 销售合同确认 → 出库交接 → 最终办结或退回；查看审计日志 |

> 💡 **登录页**提供三个角色的**快捷登录按钮**，点击即可自动填充账号密码。

---

## 🌐 CORS 白名单

```
http://localhost:3002
http://127.0.0.1:3002
http://localhost:8002
http://127.0.0.1:8002
```

配置位置：
- 后端：[backend/src/main.ts](backend/src/main.ts) （`CORS_WHITELIST` 常量）
- 前端：[frontend/nuxt.config.ts](frontend/nuxt.config.ts)（nitro devProxy + vite server.cors）

前端所有请求通过 `/api/*` → 自动代理到 `http://localhost:8002/api/*`。

---

## 📡 接口地址一览（后端：http://localhost:8002/api）

### 🔐 认证模块

| 方法 | 路径 | 说明 | 鉴权 |
|------|------|------|------|
| POST | `/auth/login` | 用户登录（body: `{username, password}`） | 公开 |
| GET | `/auth/profile` | 获取当前用户信息 | JWT |

---

### 📋 出栏申请单模块（责任链核心）

| 方法 | 路径 | 说明 | 角色 |
|------|------|------|------|
| GET | `/applications` | 列表查询（支持 group/keyword/类型/场名/状态 分页） | 登录 |
| GET | `/applications/stats` | 按「待补正/复核中/办结」分组统计 | 登录 |
| GET | `/applications/:id` | 详情（含附件 + 日志） | 登录 |
| GET | `/applications/:id/logs` | 操作日志列表 | 登录 |
| POST | `/applications/:id/feeder-submit` | 饲养员补正并提交 | **饲养员** |
| POST | `/applications/:id/vet-pickup` | 兽医领取任务 | **兽医主管** |
| POST | `/applications/:id/vet-quarantine-pass` | 兽医检疫通过（校验附件） | **兽医主管** |
| POST | `/applications/:id/vet-return` | 兽医退回（必填 reason） | **兽医主管** |
| POST | `/applications/:id/manager-pickup` | 场长领取任务 | **场长** |
| POST | `/applications/:id/manager-sales-confirm` | 销售合同确认（校验附件） | **场长** |
| POST | `/applications/:id/manager-complete` | 办结出库（校验附件） | **场长** |
| POST | `/applications/:id/manager-return` | 场长退回（必填 reason） | **场长** |
| POST | `/applications/:id/attachments` | 上传附件（form-data: file + attachmentType） | 登录 |
| POST | `/applications/batch-advance` | 批量推进（返回成功/失败明细） | 登录 |

---

### 📥 批量导入与审计模块

| 方法 | 路径 | 说明 | 角色 |
|------|------|------|------|
| POST | `/imports/upload` | 上传 Excel 批量导入出栏申请单（multipart/form-data, field: `file`） | 登录 |
| GET | `/imports/batches` | 导入批次列表（关键词/状态/分页） | 登录 |
| GET | `/imports/batches/:batchId` | 批次详情（成功/失败分组统计） | 登录 |
| GET | `/imports/batches/:batchId/records` | 批次行记录分页（支持 isSuccess 过滤） | 登录 |
| GET | `/imports/audits` | 批量审计日志查询（类型/操作人/时间） | 兽医/场长 |

---

## 🔗 前端入口页面一览

| 路由 | 页面 | 说明 |
|------|------|------|
| `/login` | 登录页 | 快捷登录按钮 + 账号密码表单 |
| `/` | **出栏申请单列表**（首页） | 4 统计卡 + 筛选 + 3 分组 Tabs（待补正/复核中/办结） + 列表 + 分页 + 快捷办理 |
| `/detail-demo` | **异常样例演示入口** | 6 张样例卡片：缺材料 / 兽医退回 / 逾期 / 场长退回 / 并发冲突 / 完整办结 → 快速进入对应详情 |
| `/detail/:id` | **详情办理页** | 责任链进度条 + 6 类必填附件分组上传 + 各角色办理动作 + 操作日志 Tab + 异常追踪 Tab |
| `/import` | **批量导入页** | 下载 Excel 模板 + 拖拽上传 + 导入结果概览 + 失败样例预览 |
| `/batches` | 导入结果查询页 | 批次列表 + 抽屉详情（成功/失败双 Tab 记录） |
| `/batch-advance` | **批量推进页** | 按角色可推进状态筛选 + 多选 + 批量动作执行 + 成功/失败明细 |
| `/audits` | **批量审计查询页** | 类型/操作人/时间筛选 + 4 统计卡 + 变更数据 JSON 预览 |

---

## ⚠️ 异常入口与样例说明

> **核心原则**：每一步办理都会校验「**当前角色 + 当前状态 + 必填附件**」，三项任一异常即**中断原队列**，原因同时写入：
> - 数据库字段：`slaughter_applications.exceptionReason` / `rejectReason` / `hasException`
> - 数据库日志：`application_logs.exceptionDetail`
> - 接口响应：`message` 字段
> - 页面提示：顶部 Alert 红条 + 操作失败消息

### 🧪 内置的异常样例

在「办理详情演示」页面（`/detail-demo`）可以一键进入：

| 样例 | 申请单号 | 触发方式 | 现象 |
|------|----------|----------|------|
| 📝 **缺材料待补正** | `CL20240002` | 饲养员直接提交（不上传健康证明） | 校验失败 → 停在原状态 + 提示缺少必填材料 |
| 🧑‍⚕️ **兽医退回** | `CL20240006` | 兽医主管退回操作 | 进入 `VET_RETURNED` + rejectReason 入库 + 饲养员列表可见 |
| ⏰ **逾期未处理** | `CL20240007` | 超过 deadline 字段设定的 48 小时（后端每小时扫描一次） | 自动标记 OVERDUE + hasException + 顶部逾期提示 |
| 👨‍💼 **场长退回** | `CL20240011` | 场长缺少销售合同附件退回 | 进入 `MANAGER_RETURNED` + rejectReason 入库 |
| 🔄 **并发冲突** | `CL20240004` | 两个浏览器标签同时操作同一申请单 | 基于 version 乐观锁 → 后提交者触发 `ConflictException` → 停原队列 + 写 CONFLICT_DETECTED 日志 |
| ✅ **完整办结参考** | `CL20240010` | 查看已办结的完整链路 | 6 类附件齐全 + 5 步状态流转 + 7 条操作日志可追溯 |

---

## 🔁 责任链状态流转图

```
                    [批量导入]
                         │
                         ▼
            ┌─────── IMPORTED ───────┐
            │      (已导入)          │
            ▼                        ▼
    PENDING_CORRECTION        FEEDER_SUBMITTED ◄──────────┐
    (待补正 / 异常)        (饲养员已提交)                  │
            │                        │                    │
            │ 饲养员补正+提交        ▼ 兽医领取            │
            └────────────►  VET_REVIEWING                │
                            (兽医复核中)                  │
                             │          │                  │
                兽医通过►    │          │   ◄兽医退回     │
                             ▼          ▼                  │
                  VET_QUARANTINE_PASS   VET_RETURNED ─────┘
                   (检疫通过)           (兽医退回)
                             │
                             ▼ 场长领取
                   MANAGER_REVIEWING
                    (场长复核中)
                      │           │
          销售确认►   │           │  ◄场长退回
                      ▼           ▼
          MANAGER_SALES_CONFIRMED   MANAGER_RETURNED
              (销售确认)             (场长退回)
                      │
                      ▼ 办结+出库
                 COMPLETED
                   (办结)
```

---

## 💡 必填附件清单（按状态）

| 状态 | 养殖记录 | 健康证明 | 检疫报告 | 现场照片 | 销售合同 | 出库单 |
|------|:---:|:---:|:---:|:---:|:---:|:---:|
| 已导入/待补正 | - | - | - | - | - | - |
| 饲养员已提交 | ✅ | ✅ | - | - | - | - |
| 兽医复核中 | ✅ | ✅ | - | - | - | - |
| 检疫通过 | ✅ | ✅ | ✅ | ✅ | - | - |
| 场长复核中 | ✅ | ✅ | ✅ | ✅ | - | - |
| 销售确认 | ✅ | ✅ | ✅ | ✅ | ✅ | - |
| **办结** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |

---

## 📁 项目目录结构

```
├── backend/                          # NestJS 后端 (端口 8002)
│   ├── src/
│   │   ├── common/                   # 公共模块
│   │   │   ├── decorators/           # @Roles / @Public 装饰器
│   │   │   ├── enums/                # 角色/状态/动作/附件 枚举
│   │   │   └── guards/               # JWT 守卫 + 角色守卫
│   │   ├── database/
│   │   │   ├── database.config.ts    # SQLite 配置 (better-sqlite3)
│   │   │   └── init.ts               # ✅ 数据库初始化脚本 (npm run db:init)
│   │   ├── modules/
│   │   │   ├── auth/                 # JWT 认证 + 登录接口
│   │   │   ├── user/                 # 用户实体
│   │   │   ├── application/          # 出栏申请单核心（责任链）
│   │   │   │   ├── application.entity.ts     # 申请单 (VersionColumn 乐观锁)
│   │   │   │   ├── attachment.entity.ts      # 附件
│   │   │   │   ├── log.entity.ts             # 操作日志（含异常详情）
│   │   │   │   ├── application.service.ts    # 责任链校验 + 状态流转
│   │   │   │   └── application.controller.ts # 14 个接口
│   │   │   └── import/               # 批量导入 + 审计
│   │   │       ├── import.entity.ts  # ImportBatch/ImportRecord/AuditLog
│   │   │       ├── import.service.ts # Excel 解析 + 每行校验 + 事务创建
│   │   │       └── import.controller.ts
│   │   ├── app.module.ts
│   │   └── main.ts                   # ✅ CORS + Swagger + 逾期定时扫描
│   ├── package.json
│   ├── tsconfig.json
│   ├── nest-cli.json
│   └── data/                         # SQLite 数据文件目录 (自动生成)
│       └── livestock.db
│
└── frontend/                         # Nuxt 3 前端 (端口 3002)
    ├── pages/
    │   ├── login.vue                 # 登录页
    │   ├── index.vue                 # 首页：3分组列表 + 筛选
    │   ├── detail-demo.vue           # 6大异常样例入口
    │   ├── detail/[id].vue           # 详情办理页（责任链进度+附件+日志）
    │   ├── import.vue                # 批量导入（模板下载 + 上传）
    │   ├── batches.vue               # 导入结果查询（批次 + 明细）
    │   ├── batch-advance.vue         # 批量推进（角色动作 + 冲突样例）
    │   └── audits.vue                # 批量审计查询
    ├── layouts/default.vue           # 左侧菜单 + 顶栏面包屑
    ├── composables/useApi.ts         # API 封装（JWT 自动携带 + 401 跳转）
    ├── stores/auth.ts                # Pinia 认证 store
    ├── plugins/element-plus.client.ts # Element Plus 全局注册（中文）
    ├── middleware/auth.global.ts     # 路由登录守卫
    ├── types/index.ts                # 完整 TS 类型 + 枚举显示 Map
    ├── nuxt.config.ts                # ✅ 端口 3002 + /api 代理到 8002
    └── package.json
```

---

## 🛠️ 常用命令速查

```bash
# ========== 后端 ==========
cd backend

npm install                    # 安装依赖
npm run db:init                # ✨ 创建 SQLite 数据库 + 演示数据
npm run start:dev              # 开发模式启动 (watch) (端口 8002)
npm run build                  # 生产构建
npm run start:prod             # 生产运行

# ========== 前端 ==========
cd frontend

npm install                    # 安装依赖（首次安装会自动 nuxt prepare）
npm run dev                    # 开发模式启动 (端口 3002)
npm run build                  # 生产构建
npm run preview                # 预览构建产物
```

---

## ✅ 启动验证清单

1. ✅ `cd backend && npm install`
2. ✅ `cd backend && npm run db:init`（出现三个演示账号的打印才算成功）
3. ✅ `cd backend && npm run start:dev` → 访问 http://localhost:8002/api/docs 能看到 Swagger
4. ✅ `cd frontend && npm install`
5. ✅ `cd frontend && npm run dev` → 访问 http://localhost:3002 进入登录页
6. ✅ 点「饲养员快捷登录」→ 进入首页 → 能看到 11 条演示申请单 → 点击「办理详情演示」进入样例卡片开始体验
