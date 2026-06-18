# 园区招商中心 - 批量导入后校验企业服务单系统

## 系统概述

本系统面向园区招商中心，围绕企业服务单的登记、过程核验、复核归档三条业务线，实现从「待接单」→「已接单」→「验收通过」的全流程管理。按岗位拆分视图（招商专员、招商主管、园区负责人），支持批量导入后逐单校验、异常拦截与审计回溯。

## 技术栈

- 前端：React 18 + Rsbuild + TypeScript（端口 3001）
- 后端：Go Echo 框架（端口 8001）
- 数据库：SQLite（项目内本地文件 `server/data/park.db`）
- 接口代理：前端 Rsbuild dev server 代理 `/api` → `http://localhost:8001`
- CORS：后端允许 `http://localhost:3001` 跨域访问

## 快速启动

### 环境要求

- Go 1.21+（需启用 CGO，用于编译 go-sqlite3）
- Node.js 18+ / npm
- GCC（macOS 自带 Xcode Command Line Tools）

### 后端启动

```bash
cd server
go run main.go
```

后端监听 `http://localhost:8001`，首次启动自动初始化 SQLite 数据库并写入演示账号。

### 前端启动

```bash
cd frontend
npm install
npm run dev
```

前端启动于 `http://localhost:3001`，API 请求自动代理到后端 8001 端口。

## 数据库初始化

数据库在首次启动后端时自动完成：

1. 自动创建 `server/data/park.db` 文件
2. 执行建表迁移（users、enterprise_service_orders、order_audit_trail、batch_imports、batch_import_details、offline_ledger）
3. 写入演示账号数据

如需重置数据库，删除 `server/data/park.db` 文件后重启后端即可。

## 演示账号

| 角色 | 用户名 | 密码 | 姓名 |
|------|--------|------|------|
| 招商专员 (specialist) | specialist1 | 123456 | 张专员 |
| 招商主管 (supervisor) | supervisor1 | 123456 | 李主管 |
| 园区负责人 (director) | director1 | 123456 | 王负责人 |

## 角色权限说明

| 操作 | 招商专员 | 招商主管 | 园区负责人 |
|------|----------|----------|------------|
| 创建企业服务单 | ✅ | - | - |
| 补正企业服务单 | ✅（待接单/已退回） | - | - |
| 办理（接单） | ✅（待接单→已接单） | ✅ | ✅ |
| 验收通过 | ✅（已接单→验收通过） | ✅ | ✅ |
| 退回 | - | ✅ | ✅ |
| 批量导入 | - | ✅ | - |
| 查看全部企业服务单 | 自己创建/被指派的 | 待接单+已接单 | 全部 |

## 企业服务单状态流转

```
待接单 ──办理──→ 已接单 ──复核通过──→ 验收通过
  │                │
  └──退回──→ 已退回 ←──退回──┘
                │
         补正后回到 待接单
```

- 待接单：企业服务单刚创建，等待招商主管或专员接单
- 已接单：已被接单办理，等待验收
- 验收通过：复核完成，归档
- 已退回：被退回，需补正后重新提交

## 常见异常

| 异常场景 | 错误提示 | 处理方式 |
|----------|----------|----------|
| 批量导入时企业名称或服务类型为空 | 缺证据：企业名称和服务类型不能为空 | 补全导入数据后重新导入 |
| 批量导入时发现重复企业服务单 | 重复回填拦截：已存在相同企业名称和服务类型的待处理企业服务单 | 核对已有企业服务单，确认是否为重复 |
| 验收通过时缺少证据材料 | 缺证据：验收通过需要上传证据材料 | 上传证据后再次操作 |
| 退回时未填写原因 | 退回时必须填写原因 | 填写退回原因后提交 |
| 状态已被他人修改时操作 | 状态冲突：该企业服务单已被其他操作修改，请刷新后重试 | 刷新页面获取最新版本后重试 |
| 角色越权操作 | 越权操作：当前角色无此权限 | 使用对应角色的账号操作 |
| 状态流转不合法 | 不允许从「X」变更为「Y」 | 检查当前状态，按合法路径操作 |
| 非专员尝试补正 | 越权操作：仅招商专员可补正企业服务单 | 使用招商专员账号操作 |
| 非主管尝试批量导入 | 越权操作：仅招商主管可执行批量导入 | 使用招商主管账号操作 |

## API 接口一览

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | /api/auth/login | 登录 |
| GET | /api/auth/me | 获取当前用户 |
| GET | /api/orders | 企业服务单列表（支持 status/keyword/page/page_size 筛选） |
| POST | /api/orders | 创建企业服务单 |
| GET | /api/orders/stats | 统计数据 |
| GET | /api/orders/:id | 企业服务单详情 |
| PUT | /api/orders/:id/status | 状态流转 |
| PUT | /api/orders/:id/correct | 补正企业服务单 |
| GET | /api/orders/:id/audit-trail | 审计轨迹 |
| GET | /api/orders/:id/ledger | 线下台账 |
| GET | /api/batches | 批量导入历史 |
| POST | /api/batches | 执行批量导入 |
| GET | /api/batches/:id | 批次详情含明细 |

## 项目结构

```
trae-123-1/
├── server/                   # Go 后端
│   ├── main.go              # 入口，路由注册
│   ├── database/
│   │   └── db.go            # SQLite 初始化、迁移、种子数据
│   ├── handler/
│   │   └── handler.go       # 全部 API 处理函数
│   ├── middleware/
│   │   └── auth.go          # 角色鉴权、CORS、用户信息提取
│   ├── model/
│   │   └── model.go         # 数据模型定义
│   └── data/                # SQLite 数据库文件目录（自动生成）
│       └── park.db
├── frontend/                 # React 前端
│   ├── rsbuild.config.ts    # Rsbuild 配置（端口 3001、API 代理）
│   ├── package.json
│   ├── tsconfig.json
│   └── src/
│       ├── main.tsx         # 入口
│       ├── App.tsx          # 主应用（路由、布局）
│       ├── types/
│       │   └── index.ts     # TypeScript 类型定义
│       ├── services/
│       │   └── api.ts       # API 调用封装
│       ├── hooks/
│       │   └── useAuth.ts   # 认证 Hook
│       ├── components/
│       │   └── UI.tsx       # 通用 UI 组件
│       └── pages/
│           ├── LoginPage.tsx     # 登录页
│           ├── Dashboard.tsx     # 工作台
│           ├── OrderList.tsx     # 企业服务单列表
│           ├── OrderDetail.tsx   # 企业服务单详情
│           ├── BatchImportPage.tsx # 批量导入
│           └── BatchListPage.tsx # 导入历史
└── README.md
```
