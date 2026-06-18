# 工程监理公司-月底集中处理进度报告系统

## 系统概述

本系统是专为工程监理公司设计的月底集中处理进度报告系统，实现进度报告从登记、核验到复核归档的全流程管理，支持多角色权限分离、审计轨迹追溯、补正留痕等功能。

## SQLite Seed 数据说明

### 数据库文件

- 数据库位置：`backend/progress_report.db`
- 数据库类型：SQLite
- 首次运行 seed 脚本后自动生成

### 演示账号

系统提供 4 个角色的演示账号，密码均为 `123456`：

| 用户名 | 角色 | 姓名 | 部门 | 职责说明 |
|--------|------|------|------|----------|
| `registrar` | 进度登记员 | 张登记 | 工程部 | 负责发起和补正进度报告 |
| `supervisor` | 进度审核主管 | 李审核 | 质量部 | 负责办理（过程核验） |
| `chief` | 工程监理公司复核负责人 | 王复核 | 监理部 | 负责复核归档 |
| `representative` | 总监代表 | 赵总监 | 总监理办公室 | 可查看全部业务线，复核前能看到监理员和专业监理工程师的记录 |

### 四类演示数据

系统预置了 4 条不同状态的进度报告，覆盖主要业务场景：

| 报告编号 | 项目名称 | 状态 | 业务线 | 说明 |
|----------|----------|------|--------|------|
| PR-202412-0001 | 城东新区市政道路工程 | 待审核 | 过程核验 | 已提交审核，等待审核主管办理 |
| PR-202412-0002 | 高新区标准厂房建设项目 | 审核通过 | 复核归档 | 审核通过，等待复核负责人归档 |
| PR-202412-0003 | 市民公园景观提升工程 | 已归档 | 复核归档 | 已完成复核归档 |
| PR-202411-0099 | 旧城区管网改造工程 | 需补正 | 进度报告登记 | 逾期单据，存在补正记录，需登记员补正 |

### 补正入口

补正功能有以下入口：

1. **审核退回补正**：审核主管在过程核验中，对有问题的报告点击「退回补正」，填写退回原因后，报告返回登记线待补正
2. **归档退回补正**：复核负责人在复核归档中，对不符合要求的报告点击「退回补正」，填写退回原因后，报告返回登记线待补正
3. **发起补正**：审核主管或复核负责人可在详情页点击「发起补正」，创建补正记录并指定补正原因
4. **完成补正**：进度登记员在详情页的补正记录中，点击「完成补正」，填写补正内容后提交，报告重新返回核验线

所有补正动作和异常原因均会在审计轨迹中留痕，可追溯。

## 三条业务线

系统将进度报告处理分为三条业务线，各角色只能看到对应业务线的数据：

### 1. 进度报告登记（registration）
- 角色：进度登记员
- 功能：新建报告、编辑报告、提交审核、完成补正
- 状态：待审核、需补正

### 2. 过程核验（verification）
- 角色：进度审核主管
- 功能：审核通过、退回补正、发起补正
- 状态：待审核

### 3. 复核归档（archiving）
- 角色：工程监理公司复核负责人
- 功能：复核归档、退回补正、同步、批量归档
- 状态：审核通过、已归档、已同步

> 总监代表（chief_representative）可查看全部三条业务线的数据。

## 状态流转

```
待审核 (pending_review)
    ↓ 提交审核
待审核 (pending_review) [核验线]
    ↓ 审核通过
审核通过 (reviewed) [归档线]
    ↓ 复核归档
已归档 (archived)
    ↓ 同步
已同步 (synced)

* 任何环节可退回 → 需补正 (correction_required) [登记线]
* 补正完成后 → 待审核 (pending_review) [核验线]
```

## 核心功能特性

### 权限控制
- 按角色分配不同业务线权限
- 业务按钮随身份动态变化
- 逾期单据不能整批放行

### 审计轨迹
- 所有状态变更均有审计记录
- 记录操作人、操作时间、操作类型、前后状态、备注
- 可从审计轨迹追溯状态变化全过程

### 补正管理
- 支持发起补正、完成补正
- 补正原因和内容均留痕
- 补正记录与审计轨迹联动

### 异常原因
- 进度报告可记录异常原因
- 逾期单据有明显标识
- 逾期单据不能直接归档

## 本地启动方式

### 环境要求

- Node.js >= 16
- Python >= 3.9
- SQLite 3（Python 内置）

### 后端服务（端口 8005）

1. 进入后端目录
```bash
cd backend
```

2. 创建虚拟环境并安装依赖
```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

3. 初始化数据库（seed 数据）
```bash
python seed.py
```

4. 启动后端服务
```bash
python -m uvicorn app.main:app --host 0.0.0.0 --port 8005 --reload
```

后端服务将在 `http://localhost:8005` 启动。

### 前端服务（端口 3005）

1. 进入前端目录
```bash
cd frontend
```

2. 安装依赖
```bash
npm install
```

3. 启动开发服务器
```bash
npm run dev
```

前端服务将在 `http://localhost:3005` 启动。

### CORS 和请求地址

- 前端通过 Vite 代理将 `/api` 请求转发到后端 `http://localhost:8005`
- 后端已配置 CORS 允许 `http://localhost:3005` 和 `http://127.0.0.1:3005` 的跨域请求
- 前端 API 基础路径：`/api`
- 后端 API 基础路径：`/api`

### 访问系统

1. 确保后端服务运行在 8005 端口
2. 确保前端服务运行在 3005 端口
3. 浏览器打开 `http://localhost:3005`
4. 使用演示账号登录

## 项目结构

```
.
├── backend/                 # 后端（Python + Litestar）
│   ├── app/
│   │   ├── __init__.py
│   │   ├── main.py          # 应用入口
│   │   ├── database.py      # 数据库配置
│   │   ├── models.py        # SQLAlchemy 模型
│   │   ├── schemas.py       # Pydantic 模型
│   │   ├── auth.py          # 认证与权限
│   │   └── routes/          # API 路由
│   │       ├── __init__.py
│   │       ├── auth.py
│   │       ├── reports.py
│   │       ├── audit.py
│   │       └── corrections.py
│   ├── seed.py              # 数据初始化脚本
│   ├── requirements.txt
│   └── progress_report.db   # SQLite 数据库（运行后生成）
├── frontend/                # 前端（Lit + Vite）
│   ├── src/
│   │   ├── main.ts          # 入口
│   │   ├── app-root.ts      # 根组件
│   │   ├── types.ts         # TypeScript 类型
│   │   ├── services/
│   │   │   └── api.ts       # API 服务
│   │   ├── store/
│   │   │   └── auth.ts      # 认证状态管理
│   │   ├── utils/
│   │   │   └── format.ts    # 格式化工具
│   │   ├── styles/
│   │   │   └── global.css.ts
│   │   └── components/      # Lit 组件
│   │       ├── login-page.ts
│   │       ├── app-layout.ts
│   │       ├── report-list.ts
│   │       ├── report-detail.ts
│   │       └── report-form.ts
│   ├── index.html
│   ├── vite.config.ts
│   ├── tsconfig.json
│   └── package.json
└── README.md
```

## API 接口列表

### 认证接口
- `POST /api/auth/login` - 用户登录
- `GET /api/auth/me` - 获取当前用户信息

### 进度报告接口
- `GET /api/reports/` - 获取报告列表（分页）
- `GET /api/reports/{id}` - 获取报告详情
- `POST /api/reports/` - 创建报告
- `PUT /api/reports/{id}` - 更新报告
- `POST /api/reports/{id}/submit` - 提交审核
- `POST /api/reports/{id}/review` - 审核通过
- `POST /api/reports/{id}/reject` - 退回补正
- `POST /api/reports/{id}/archive` - 复核归档
- `POST /api/reports/batch-archive` - 批量归档
- `POST /api/reports/{id}/sync` - 同步

### 审计轨迹接口
- `GET /api/audit/report/{reportId}` - 获取报告审计日志

### 补正记录接口
- `GET /api/corrections/report/{reportId}` - 获取报告补正记录
- `POST /api/corrections/report/{reportId}` - 发起补正
- `POST /api/corrections/{correctionId}/resolve` - 完成补正

## 数据模型

### 核心表
- `users` - 用户表
- `progress_reports` - 进度报告表
- `attachments` - 附件表
- `audit_logs` - 审计日志表
- `corrections` - 补正记录表

### 持久化说明
- 所有数据持久化存储在本地 SQLite 数据库
- 重新打开后列表和详情数据保持一致
- 支持数据库文件直接备份迁移
