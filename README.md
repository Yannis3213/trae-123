# 公关传播团队-月底集中处理舆情处置单系统

一个面向公关传播团队的舆情处置流程管理系统，支持舆情线索登记、风险研判分级、处置单全流程办理、月底集中处理队列、审计轨迹追踪等功能。

## 技术栈

- **前端**: Astro 4 + React 18 (Islands 架构)，端口 **3009**
- **后端**: Go 1.21 + Gin + SQLite (modernc.org/sqlite，纯Go实现，无需CGO)，端口 **8009**
- **数据库**: SQLite 本地数据库，路径: `backend/data/pr_team.db`

## 目录结构

```
.
├── backend/                          # Go + Gin 后端
│   ├── cmd/server/main.go            # 服务入口
│   ├── internal/
│   │   ├── database/database.go      # SQLite 初始化 & 建表 & 种子数据
│   │   ├── middleware/auth.go        # JWT 认证 + 角色权限中间件
│   │   ├── models/models.go          # 所有数据模型
│   │   └── handlers/                 # API 处理器
│   │       ├── auth.go               # 登录 / 当前用户
│   │       ├── clues.go              # 舆情线索 (线索业务线)
│   │       ├── judgments.go          # 研判分级 (研判业务线)
│   │       └── forms.go              # 舆情处置单登记 (处置单业务线)
│   ├── data/pr_team.db               # SQLite 数据库文件 (首次启动自动创建)
│   └── go.mod
├── frontend/                         # Astro + React 前端
│   ├── src/
│   │   ├── layouts/BaseLayout.astro  # 基础布局
│   │   ├── pages/index.astro         # 首页
│   │   ├── islands/                  # React Islands
│   │   │   ├── RootApp.tsx           # 应用根组件 (登录态切换)
│   │   │   ├── LoginForm.tsx         # 登录页
│   │   │   └── App.tsx               # 主应用 (6 大页面)
│   │   ├── utils/api.js              # 统一 API 封装
│   │   └── styles/global.css         # 全局样式
│   ├── astro.config.mjs              # Astro 配置 (端口 3009 + /api 代理)
│   └── package.json
└── README.md
```

## 权限角色（非总开关，按职责分开）

| 角色 | 用户名 | 密码 | 职责 |
|------|--------|------|------|
| **舆情处置登记员** | `registrar01` | `demo123` | 发起舆情线索、创建和补正处置单、提交处置单 |
| **舆情处置审核主管** | `auditor01` | `demo123` | 研判分级、办理已提交处置单、要求补正、标记异常、完成办理 |
| **公关传播团队复核负责人** | `reviewer01` | `demo123` | 复核已完成处置单、归档、批量归档、查看月底队列 |

## SQLite 数据库表结构

首次启动后端时自动创建并初始化以下 9 张表（都写入同一 SQLite 文件）：

1. **users** 用户表
2. **sentiment_clues** 舆情线索表（线索业务线）
3. **risk_judgments** 研判分级表（研判业务线）
4. **disposal_forms** 舆情处置单主表（处置单业务线）
5. **attachments** 附件表
6. **processing_records** 处理记录表
7. **audit_trails** 审计轨迹表（记录每次状态变更）
8. **abnormal_reasons** 异常原因表
9. **audit_remarks** 审计备注表

**数据读取口径一致**：处置单的列表、详情、统计、批量结果、月底队列均从 `disposal_forms` 同一张主表 + 关联表读取，状态字段统一使用 `disposal_status`（值：draft/submitted/processing/supplementing/completed/archived/abnormal），状态回写保持同口径。

## 三条业务线

| 业务线 | 数据来源 | 状态推进 |
|--------|---------|---------|
| 🔍 **舆情线索** | `sentiment_clues` | pending → assessing → transferred → closed |
| ⚠️ **研判分级** | `risk_judgments` | pending → confirmed / rejected / escalated |
| 📋 **舆情处置单登记** | `disposal_forms` | draft → submitted → processing → (supplementing → submitted) → completed → archived / abnormal |

## 月底集中处理队列

- 字段：`is_month_end_queue`（处置单主表标记）
- 串联维度：**责任人 + 截止时间 + 预警等级 + 处置单状态**
- 视图分组：已超期 / 今日明日截止 / 7天内到期 / 7天后到期
- 每个处置单详情页可看到上一环节（研判分级、线索）的全部材料

## 异常入口

在处置单「办理中」状态，由**审核主管**可发起：
- 「退回补正」：要求登记员补充材料（附补正说明）
- 「标记异常」：选择异常类型 + 填写异常详情

异常原因自动写入 `abnormal_reasons` 表并在详情页的「异常原因记录」区展示。

## CORS 白名单

后端已配置以下来源允许跨域（见 `main.go`）：
- `http://localhost:3009`
- `http://127.0.0.1:3009`

## 接口地址

Base URL: `http://localhost:8009/api`

| 方法 | 路径 | 角色 | 说明 |
|------|------|------|------|
| POST | `/auth/login` | 所有 | 登录，获取 JWT Token |
| GET | `/auth/me` | 已登录 | 获取当前用户 |
| **--- 舆情线索 ---** | | | |
| GET | `/clues` | 所有已登录 | 线索列表 |
| GET | `/clues/:id` | 所有已登录 | 线索详情（含关联研判、处置单） |
| POST | `/clues` | 登记员 | 创建线索 |
| PUT | `/clues/:id/status` | 登记员/审核主管 | 更新线索状态 |
| **--- 研判分级 ---** | | | |
| GET | `/judgments` | 所有已登录 | 研判列表 |
| GET | `/judgments/:id` | 所有已登录 | 研判详情 |
| POST | `/judgments` | 审核主管 | 创建研判 |
| **--- 舆情处置单 ---** | | | |
| GET | `/forms` | 所有已登录 | 处置单列表（支持 status/risk_level/month_end 参数） |
| GET | `/forms/stats` | 所有已登录 | 统计看板数据 |
| GET | `/forms/month-end-queue` | 所有已登录 | 月底集中队列 |
| GET | `/forms/audit-trails` | 所有已登录 | 审计轨迹列表 |
| GET | `/forms/:id` | 所有已登录 | 处置单详情（含线索、研判、处理记录、审计、异常、附件） |
| POST | `/forms` | 登记员 | 创建处置单（草稿） |
| POST | `/forms/process` | 按职责分离 | 办理动作：submit/supplement/process/request_supplement/abnormal/complete/review |
| POST | `/forms/batch` | 按职责分离 | 批量操作：batch_submit/batch_process/batch_archive/mark_month_end |
| POST | `/forms/attachments` | 所有已登录 | 添加附件 |

请求头：`Authorization: Bearer <token>`

## 本地启动命令

### 0. 端口约定（全局统一引用）
- 前端端口 = **3009**
- 后端端口 = **8009**

### 1. 启动后端（Go + Gin + SQLite）

```bash
cd backend

# 首次拉取依赖
go mod tidy

# 方式 A：直接运行（推荐）
go run ./cmd/server

# 方式 B：编译后运行
go build -o bin/server ./cmd/server && ./bin/server

# 指定端口（可选，默认 8009）
PORT=8009 go run ./cmd/server
```

启动成功后控制台会输出：
```
SQLite 数据库初始化成功
公关传播团队-月底集中处理舆情处置单系统 API 启动成功: http://localhost:8009
CORS 白名单: http://localhost:3009, http://127.0.0.1:3009
```

> 首次启动自动在 `backend/data/pr_team.db` 创建 SQLite 数据库文件并写入演示账号和示例数据。

### 2. 启动前端（Astro + React）

```bash
cd frontend

# 首次拉取依赖（二选一）
npm install
# 或
pnpm install / yarn

# 开发模式（端口 3009）
npm run dev
# 或编译发布
npm run build && npm run preview
```

启动后访问：**http://localhost:3009**

## 快速体验流程

1. 启动后端（端口 8009），确认 SQLite 初始化成功
2. 启动前端（端口 3009），访问 http://localhost:3009
3. 选择演示账号登录（或手动输入用户名密码）：
   - **登记员视角**：registrar01 / demo123 → 新建线索 → 创建处置单 → 提交
   - **审核主管视角**：auditor01 / demo123 → 新建研判分级 → 开始办理 → 标记异常/完成办理
   - **复核负责人视角**：reviewer01 / demo123 → 查看月底队列 → 复核归档 → 查看审计轨迹

## 审计与可追溯

每个状态变更操作都会：
1. 写入 `audit_trails` 审计轨迹表（记录操作人、角色、状态从哪到哪、备注）
2. 写入 `processing_records` 处理记录表（对应处置单状态流转）
3. 处置单详情页可切换查看：上一环节材料（线索+研判）、处理记录、异常原因、审计备注、审计轨迹、附件

## Reset 数据库

```bash
rm -rf backend/data/pr_team.db*
# 重新启动后端即可重新初始化（含演示账号）
```
