# 消防救援站-批量导入后校验单位检查单系统

一个完整的消防单位检查单批量导入校验闭环系统，包含消防文员登记、防火监督员核验、站点负责人复核三个角色的全流程业务处理。

## 技术栈

- **前端**：Next.js 14 (App Router) + TypeScript + Tailwind CSS + Lucide Icons
- **后端**：Rust + Axum + SQLx + SQLite
- **数据库**：本地 SQLite（数据文件位于 `backend/data.db`）
- **通信**：前端 `/api/*` 代理到后端，CORS 白名单已配置

## 端口配置

| 服务 | 端口 | 地址 |
|------|------|------|
| 前端 (Next.js) | 3002 | http://localhost:3002 |
| 后端 (Axum) | 8002 | http://localhost:8002 |

**CORS 白名单**：后端已配置允许 `http://localhost:3002` 跨域访问
**前端 API 代理**：Next.js rewrites 将 `/api/*` 转发至 `http://localhost:8002/api/:path*`

## 演示账号

所有账号密码均为 `123456`：

| 用户名 | 角色 | 角色显示名 | 权限说明 |
|--------|------|------------|----------|
| `clerk` | clerk | 消防文员 | 创建检查单、登记信息、补正后重新提交 |
| `supervisor` | supervisor | 防火监督员 | 核验检查单、标记异常回传 |
| `chief` | station_chief | 站点负责人 | 最终复核、确认签收完成 |

## SQLite Seed 数据说明

首次启动后端时，会自动执行数据库迁移并插入以下演示数据：

### 五类演示数据（Data Category）

系统为单位检查单预置了五类数据，覆盖所有业务场景：

| 类别标识 | 显示名称 | 示例场景 |
|----------|----------|----------|
| `smooth` | 顺利 | 平安大酒店、星光幼儿园（流程正常，已完成签收） |
| `missing_material` | 缺料 | 鑫荣商贸有限公司（缺少灭火器年检报告、消防培训记录缺失） |
| `timeout` | 超时 | 阳光小区物业（距上次检查已超过规定时限30天） |
| `return_correction` | 退回补正 | 华盛电子厂（消防通道宽度不达标，需补正） |
| `status_conflict` | 状态冲突 | 城东加油站（导入显示已合格，线上系统显示待整改，字段存在差异） |

### 三种状态（Status / 页面标签）

系统只展示三个状态标签，对应状态流转的全闭环：

- **待签收** (`pending_sign`)：文员创建后提交，或监督员核验通过、或补正后重新提交
- **异常回传** (`exception_return`)：监督员核验发现问题，打回给文员处理
- **签收完成** (`sign_completed`)：站点负责人最终确认，流程闭环

## 补正入口

当检查单处于「异常回传」状态时，消防文员登录系统后：

1. 在列表页切换到「异常回传」标签
2. 点击对应行的「查看」进入详情页
3. 在「过程核验区」修改证据、异常原因、补正说明
4. 点击「补正后重新提交」按钮，状态流转回「待签收」

## 业务流程

```
消防文员(clerk)                    防火监督员(supervisor)              站点负责人(station_chief)
       │                                    │                                     │
       ├─ 创建检查单 → 待签收               │                                     │
       │                                    │                                     │
       │    ───────────────────────────────→┤ 核验                              │
       │                                    ├─ 核验通过 → 待签收(下一环节)        │
       │                                    ├─ 异常回传 → 异常回传                │
       │                                    │                                     │
       ├─ 补正后重新提交 ←─────────────────┤                                     │
       │   (回到待签收)                      │                                     │
       │                                    │                                     │
       │                                    │     ───────────────────────────────→┤
       │                                    │                                     ├─ 确认签收完成
       │                                    │                                     │   (签收完成，流程结束)
```

## 本地运行说明

### 1. 启动后端

```bash
cd backend

# 安装依赖并编译（首次较慢）
cargo build

# 启动开发服务（端口 8002）
cargo run
```

启动说明：
- 首次启动会自动创建 `backend/data.db` SQLite 数据库文件
- 自动执行表结构迁移（users / unit_inspections / audit_logs）
- 自动插入演示账号与 6 条单位检查单演示数据（五类数据齐全）
- 健康检查：http://localhost:8002/api/health

### 2. 启动前端

```bash
cd frontend

# 安装依赖
npm install

# 启动开发服务（端口 3002）
npm run dev
```

启动说明：
- 前端开发服务器运行在 http://localhost:3002
- 通过 Next.js rewrites 代理 `/api/*` 到后端 8002 端口

### 3. 登录体验

访问 http://localhost:3002，使用任一演示账号登录（密码均为 123456）：

- `clerk`：体验消防文员创建、补正操作
- `supervisor`：体验防火监督员核验、异常回传
- `chief`：体验站点负责人签收完成

## 核心功能模块

### 单位检查单登记
- 批次号、单位基础信息录入
- 批量导入来源记录
- 五类数据分类标记
- 导入记录与线上记录 JSON 存储

### 过程核验
- 状态实时更新（三个标签页：待签收 / 异常回传 / 签收完成）
- 证据链记录（可编辑）
- 异常原因填写
- 退回补正说明

### 复核归档
- 三角色处理人及时间戳完整记录
- 审计轨迹时间线：创建、更新、状态变更均有日志
- 操作人、角色、状态变化、备注完整可追溯

### 差异字段对比
- 当「导入记录」与「线上记录」字段不一致时
- 详情页自动展示差异字段表格
- 包含字段名称、导入值、线上值，高亮差异

### 页面刷新状态对齐
- 列表页当前 Tab、搜索条件通过 URL query 参数保存
- 详情页所有数据均实时从后端获取
- 统计数据、列表、详情、操作记录围绕同一单位检查单 ID 组织

## API 接口列表

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/auth/login` | 登录 |
| GET | `/api/auth/me` | 获取当前用户 |
| GET | `/api/inspections` | 获取检查单列表（支持 status/page/page_size/search 参数） |
| POST | `/api/inspections` | 创建检查单（仅文员） |
| GET | `/api/inspections/:id` | 获取检查单详情（含差异字段） |
| PUT | `/api/inspections/:id` | 更新检查单 |
| POST | `/api/inspections/:id/transition` | 状态流转 |
| GET | `/api/inspections/:id/audit-logs` | 获取审计轨迹 |
| GET | `/api/statistics` | 获取统计数据 |
| GET | `/api/health` | 健康检查 |

## 项目结构

```
.
├── backend/                      # Rust + Axum 后端
│   ├── src/
│   │   ├── main.rs              # 服务入口，迁移+seed
│   │   ├── lib.rs               # 模块声明
│   │   ├── db.rs                # 数据库连接、迁移、seed、差异计算
│   │   ├── models.rs            # 数据模型、枚举、请求响应 DTO
│   │   ├── auth.rs              # JWT 鉴权、密码哈希、AuthUser 提取器
│   │   ├── handlers.rs          # HTTP 请求处理器
│   │   └── routes.rs            # 路由注册
│   ├── data.db                  # SQLite 数据库（运行后自动生成）
│   ├── Cargo.toml
│   └── .env
├── frontend/                     # Next.js 14 App Router 前端
│   ├── app/
│   │   ├── layout.tsx           # 根布局
│   │   ├── page.tsx             # 首页（自动跳转）
│   │   ├── globals.css          # 全局样式（Tailwind）
│   │   ├── login/page.tsx       # 登录页
│   │   ├── dashboard/page.tsx   # 仪表盘 + 检查单列表
│   │   └── inspections/[id]/page.tsx  # 检查单详情页
│   ├── components/
│   │   ├── Layout.tsx           # 全局布局（导航栏）
│   │   ├── StatusBadge.tsx      # 状态徽章
│   │   └── CategoryBadge.tsx    # 数据类别徽章
│   ├── lib/
│   │   ├── api.ts               # API 封装
│   │   └── auth.ts              # 本地存储、鉴权工具
│   ├── types/index.ts           # TypeScript 类型定义
│   ├── middleware.ts
│   ├── next.config.js
│   ├── tailwind.config.js
│   ├── tsconfig.json
│   └── package.json
└── README.md
```
