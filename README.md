# 养老护理院-历史记录追溯护理计划单系统

## 项目概述

本系统实现养老护理院护理计划单的全流程追溯管理，覆盖入口登记、过程核验、复核归档三个阶段，支持异常申诉流程。

### 角色边界

| 角色 | 对应账号 | 职责 | 页面权限 |
|------|---------|------|---------|
| 护理计划登记员 | `registrar` | 负责初始队列，发起护理计划单，处理补正 | 发起/补正 |
| 护理计划审核主管 | `supervisor` | 负责处理中段，核验护理计划单，批量操作 | 办理 |
| 养老护理院复核负责人 | `reviewer` | 负责最终意见，复核归档 | 复核归档 |
| 系统管理员 | `admin` | 全量视图 | 全部 |

### 状态流转

```
待核验 (pending_verification)
    ↓
  核验中 (verifying)  ←─── 补正 ────┐
    ↓                               │
核验完成 (verification_completed)   │
    ↑                               │
    └───────── 核验失败 (verification_failed)
```

- **护理员**：初始队列（待核验、核验失败状态可补正）
- **护士长**：处理中段（核验通过/不通过，批量操作）
- **院区主任**：最终意见（复核通过归档/不通过退回）

### 三类证据来源

- **入住评估**：负责入口数据
- **护理计划**：负责过程核对
- **家属确认**：负责最终证据

三者与护理计划单列表、筛选、详情、提交/状态切换形成联动。

### 异常申诉流程

```
提交 → 受理 → 驳回补正 → 再次提交 → 处理完成
```

申诉结果联动护理计划单状态。

## 技术栈

- **前端**：Nuxt 3 + Vue 3 + Tailwind CSS
- **后端**：Node.js + Express
- **数据库**：SQLite（项目内本地文件，sql.js 实现）
- **认证**：JWT

## 端口配置

| 服务 | 端口 |
|------|------|
| 前端 | 3001 |
| 后端 | 8001 |

- CORS 白名单：`http://localhost:3001`, `http://127.0.0.1:3001`
- API 基址：`http://localhost:8001/api`

## 快速开始

### 1. 安装依赖

```bash
# 后端
cd backend
npm install

# 前端
cd ../frontend
npm install
```

### 2. 初始化数据库

```bash
cd backend
npm run seed
```

### 3. 启动服务

```bash
# 启动后端（端口 8001）
cd backend
npm start

# 启动前端（端口 3001）
cd ../frontend
npm run dev
```

### 4. 访问系统

打开浏览器访问：http://localhost:3001

## SQLite Seed 数据说明

数据库文件位置：`backend/data/careplan.db`

### 四类演示数据

| 单号 | 老人 | 状态 | 说明 |
|------|------|------|------|
| CP-2024-0001 | 陈桂芳 | 待核验 | 普通病例，三级护理，高血压糖尿病 |
| CP-2024-0002 | 王建国 | 核验失败 | 一级护理，脑梗塞后遗症，缺少康复训练项目 |
| CP-2024-0003 | 刘秀英 | 核验完成 | 二级护理，骨质疏松，已归档 |
| CP-2024-0004 | 赵德胜 | 待核验 | 复杂病例，特护，阿尔茨海默病+高血压+糖尿病 |

### 演示账号

| 用户名 | 密码 | 角色 | 姓名 |
|--------|------|------|------|
| `registrar` | `123456` | 护理计划登记员 | 李护理员 |
| `supervisor` | `123456` | 护理计划审核主管 | 王护士长 |
| `reviewer` | `123456` | 养老护理院复核负责人 | 张主任 |
| `admin` | `123456` | 系统管理员 | 系统管理员 |

### 补正入口

- 登录 `registrar` 账号
- 在列表页找到状态为「核验失败」的记录
- 点击「补正」按钮
- 填写补正说明后提交
- 提交后状态变回「待核验」，等待重新核验

## 功能特性

### 列表页
- 状态统计卡片（待核验、核验中、核验失败、核验完成）
- 多条件筛选（关键词、状态、护理级别）
- 批量操作（审核主管可批量通过/驳回）
- 分页

### 详情页
- 基本信息（老人信息、入住评估、护理级别）
- 失败原因醒目展示
- 护理项目明细（支持逐项核验）
- 附件资料区
- 处理轨迹时间线（审计轨迹）
- 异常申诉记录
- 角色专属操作按钮

### 异常申诉
- 提交申诉
- 受理
- 驳回补正
- 再次提交
- 处理完成（可联动更新护理计划单状态）

### 审计轨迹
- 记录每次状态变更
- 包含操作人、角色、时间、原因、备注
- 详情页完整展示轨迹时间线

## 项目结构

```
.
├── backend/                    # 后端服务
│   ├── src/
│   │   ├── server.js          # 入口文件
│   │   ├── db.js              # 数据库封装
│   │   ├── seed.js            # 种子数据
│   │   ├── middleware/
│   │   │   └── auth.js        # 认证与权限中间件
│   │   └── routes/
│   │       ├── auth.js        # 认证接口
│   │       ├── carePlans.js   # 护理计划单接口
│   │       └── appeals.js     # 异常申诉接口
│   ├── data/
│   │   └── careplan.db        # SQLite 数据库文件
│   └── package.json
│
├── frontend/                   # 前端服务
│   ├── pages/
│   │   ├── login.vue          # 登录页
│   │   ├── index.vue          # 首页跳转
│   │   ├── care-plans/
│   │   │   ├── index.vue      # 护理计划单列表
│   │   │   └── [id].vue       # 护理计划单详情
│   │   └── appeals/
│   │       └── index.vue      # 异常申诉列表
│   ├── layouts/
│   │   └── default.vue        # 主布局
│   ├── composables/
│   │   ├── useAuth.ts         # 认证状态管理
│   │   └── useApi.ts          # API 调用封装
│   ├── assets/css/main.css    # 全局样式
│   ├── nuxt.config.ts         # Nuxt 配置
│   └── package.json
│
└── README.md
```

## API 接口

### 认证
- `POST /api/auth/login` - 登录
- `GET /api/auth/me` - 获取当前用户
- `POST /api/auth/logout` - 退出登录

### 护理计划单
- `GET /api/care-plans` - 列表（支持筛选、分页）
- `GET /api/care-plans/:id` - 详情
- `POST /api/care-plans` - 新增（登记员）
- `POST /api/care-plans/:id/verify` - 核验（审核主管）
- `POST /api/care-plans/:id/review` - 复核（复核负责人）
- `POST /api/care-plans/:id/correct` - 补正（登记员）
- `POST /api/care-plans/batch-verify` - 批量核验（审核主管）

### 异常申诉
- `GET /api/appeals` - 列表
- `POST /api/appeals` - 提交申诉
- `POST /api/appeals/:id/accept` - 受理
- `POST /api/appeals/:id/reject-correction` - 驳回补正
- `POST /api/appeals/:id/resubmit` - 再次提交
- `POST /api/appeals/:id/complete` - 处理完成

## 重置数据

如需重置数据库，重新执行 seed 命令即可：

```bash
cd backend
npm run seed
```
