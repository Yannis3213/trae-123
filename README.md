# 企业培训公司 - 月底集中处理培训报名单系统

企业培训公司一线口径的培训报名单集中处理系统，支持三类岗位按身份办理，全流程审计留痕，数据持久化存储于 SQLite。

## 目录

- [系统概述](#系统概述)
- [角色与职责](#角色与职责)
- [状态流转](#状态流转)
- [功能特性](#功能特性)
- [技术栈](#技术栈)
- [快速开始](#快速开始)
- [SQLite Seed 数据说明](#sqlite-seed-数据说明)
- [演示账号](#演示账号)
- [四类演示数据](#四类演示数据)
- [补正入口说明](#补正入口说明)
- [接口地址](#接口地址)
- [项目结构](#项目结构)

## 系统概述

本系统围绕**培训报名单**为核心命名基准，覆盖列表、详情、批量结果和审计轨迹全场景。状态更新、当前处理人、版本控制和审计备注均落地 SQLite，确保数据不丢失。

系统主流程围绕**学员报名 → 签到核销 → 证书发放**展开，状态、证据和异常原因同步更新。

## 角色与职责

| 角色 | 一线岗位 | 对应操作 | 说明 |
|------|---------|---------|------|
| registrar | 课程顾问（培训报名登记员） | 补正、提交审核 | 负责学员报名信息录入和补正 |
| auditor | 讲师运营（培训报名审核主管） | 办理、退回补正 | 负责报名单的审核和办理 |
| manager | 项目经理（企业培训公司复核负责人） | 归档、批量归档 | 负责最终复核和归档 |

## 状态流转

```
草稿(draft) --[提交审核]--> 待复核(pending_review)
   ↑                              |
   |---[退回补正]-----------------|
                                  |
                                  v
                           已归档(archived)
```

- **草稿**：课程顾问可编辑补正
- **待复核**：等待项目经理最终确认归档
- **已归档**：培训完成，证书已发放

## 功能特性

### 列表页
- 临期/逾期/正常分组展示
- 按状态筛选（全部/草稿/待复核/已归档）
- 列表列：单据号、学员姓名、课程名称、培训日期、状态、签到状态、证书状态、当前处理人
- 项目经理可批量勾选归档

### 详情页
- 第一屏解释培训报名单为什么停在详情保留痕（审计轨迹入口说明）
- 基本信息卡片展示
- 学员报名信息
- 签到核销状态
- 证书发放状态
- 异常原因和证据
- 角色对应操作区
- 审计轨迹 Tab（全流程操作留痕）
- 版本历史

### 批量结果页
- 成功/失败/总数统计
- 详细结果列表

## 技术栈

### 前端
- React 19 + TypeScript
- Vite 8
- Ant Design 6
- React Router 7
- Axios
- Day.js
- 端口：**3009**

### 后端
- Go 1.26
- Chi v5（HTTP 路由）
- mattn/go-sqlite3（SQLite 驱动）
- 端口：**8009**
- CORS 白名单：`http://localhost:3009`

### 数据库
- SQLite
- 数据库文件：`backend/data/enrollment.db`

## 快速开始

### 前置要求
- Node.js >= 18
- Go >= 1.20
- SQLite3（Go 驱动内置）

### 启动后端服务

```bash
cd backend

# 安装依赖
go mod download

# 运行服务（自动初始化数据库并 seed 数据）
go run main.go

# 或编译后运行
go build -o training-enrollment-backend .
./training-enrollment-backend
```

后端服务启动在 **http://localhost:8009**

### 启动前端服务

```bash
cd frontend

# 安装依赖
npm install

# 启动开发服务器
npm run dev
```

前端服务启动在 **http://localhost:3009**

### 访问系统

打开浏览器访问 [http://localhost:3009](http://localhost:3009)，使用演示账号登录。

## SQLite Seed 数据说明

系统首次启动时会自动执行数据库初始化并植入 seed 数据。

### 数据库表结构

- **users** - 用户表（账号、角色、姓名）
- **enrollment_forms** - 培训报名单主表（状态、处理人、版本、签到、证书等）
- **audit_logs** - 审计轨迹表（操作人、操作类型、状态变更、备注）
- **form_versions** - 版本快照表（表单数据历史版本）

### Seed 执行时机

- 首次启动检测到 `users` 表为空时自动执行
- 重新 seed 可删除 `backend/data/enrollment.db` 后重启服务

## 演示账号

| 用户名 | 密码 | 角色 | 一线岗位 | 权限 |
|--------|------|------|---------|------|
| registrar | 123456 | 培训报名登记员 | 课程顾问-王顾问 | 补正、提交审核 |
| auditor | 123456 | 培训报名审核主管 | 讲师运营-李运营 | 办理、退回补正、通过 |
| manager | 123456 | 企业培训公司复核负责人 | 项目经理-张经理 | 归档、批量归档 |

## 四类演示数据

系统预置 4 条培训报名单，覆盖不同状态和场景：

### 1. 草稿状态 - 待补正
- **单据号**：BM202401150001
- **学员**：张三
- **课程**：企业管理培训课程
- **状态**：草稿
- **当前处理人**：王顾问
- **说明**：被讲师运营退回补正，缺少身份证明材料
- **异常原因**：缺少身份证明材料，请补充后重新提交
- **签到状态**：进行中

### 2. 待复核状态 - 临期
- **单据号**：BM202401160002
- **学员**：李四
- **课程**：销售技巧提升培训
- **状态**：待复核
- **当前处理人**：张经理
- **说明**：材料齐全，等待经理复核归档，3天后到期
- **签到状态**：未开始
- **临期标识**：是（7天内到期）

### 3. 待复核状态 - 逾期
- **单据号**：BM202401100003
- **学员**：王五
- **课程**：团队建设培训营
- **状态**：待复核
- **当前处理人**：张经理
- **说明**：已逾期未处理，请尽快归档
- **签到状态**：已完成
- **逾期标识**：是（已过期5天）

### 4. 已归档状态 - 已完成
- **单据号**：BM202401050004
- **学员**：赵六
- **课程**：领导力发展课程
- **状态**：已归档
- **当前处理人**：无
- **说明**：培训已完成，证书已发放
- **签到状态**：已完成
- **证书状态**：已发放

## 补正入口说明

补正功能仅对 **课程顾问（registrar）** 角色开放，入口位置：

### 列表页补正
- 点击「查看」进入详情页
- 草稿状态且有异常原因的单据可在详情页操作区找到补正按钮

### 详情页补正
1. 使用 `registrar` 账号登录
2. 进入状态为「草稿」的报名单详情页
3. 在页面下方「操作区」点击「补正」按钮
4. 填写补正说明，提交后状态仍为草稿
5. 补正完成后可「提交审核」进入待复核状态

### 退回补正流程
1. 讲师运营（auditor）在待复核单据中点击「退回补正」
2. 填写退回原因，确认后单据回到草稿状态
3. 当前处理人变更为课程顾问
4. 课程顾问收到提醒，在详情页进行补正操作

## 接口地址

### 基础地址
- 后端 API：`http://localhost:8009/api`
- 前端地址：`http://localhost:3009`

### CORS 配置
- 白名单：`http://localhost:3009`
- 允许方法：GET, POST, PUT, DELETE, OPTIONS

### API 列表

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| POST | `/api/auth/login` | 登录 | 所有 |
| GET | `/api/enrollment-forms` | 获取报名单列表 | 所有 |
| GET | `/api/enrollment-forms/statistics` | 获取统计数据 | 所有 |
| GET | `/api/enrollment-forms/:id` | 获取报名单详情 | 所有 |
| PUT | `/api/enrollment-forms/:id` | 更新/补正报名单 | registrar |
| POST | `/api/enrollment-forms/:id/submit` | 提交审核 | registrar |
| POST | `/api/enrollment-forms/:id/approve` | 审核通过 | auditor |
| POST | `/api/enrollment-forms/:id/reject` | 退回补正 | auditor |
| POST | `/api/enrollment-forms/:id/archive` | 归档 | manager |
| POST | `/api/enrollment-forms/batch-archive` | 批量归档 | manager |
| GET | `/api/enrollment-forms/:id/audit-logs` | 审计轨迹 | 所有 |

## 项目结构

```
trae-123-9/
├── backend/                          # 后端服务
│   ├── main.go                       # 主入口
│   ├── go.mod
│   ├── go.sum
│   ├── data/
│   │   └── enrollment.db             # SQLite 数据库文件
│   ├── internal/
│   │   ├── handler/                  # HTTP 处理器
│   │   │   ├── auth_handler.go
│   │   │   └── enrollment_form_handler.go
│   │   ├── service/                  # 业务逻辑
│   │   │   ├── auth_service.go
│   │   │   └── enrollment_form_service.go
│   │   ├── model/                    # 数据模型
│   │   │   ├── user.go
│   │   │   ├── enrollment_form.go
│   │   │   └── audit.go
│   │   └── database/                 # 数据库
│   │       └── database.go
│   └── seed/                         # 种子数据
│       └── seed.go
├── frontend/                         # 前端应用
│   ├── src/
│   │   ├── pages/                    # 页面
│   │   │   ├── Login.tsx
│   │   │   ├── FormList.tsx
│   │   │   ├── FormDetail.tsx
│   │   │   └── BatchResult.tsx
│   │   ├── components/               # 组件
│   │   │   └── Layout.tsx
│   │   ├── api/                      # API 封装
│   │   │   └── index.ts
│   │   ├── types/                    # 类型定义
│   │   │   └── index.ts
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── package.json
│   ├── vite.config.ts
│   └── tsconfig.json
└── README.md
```
