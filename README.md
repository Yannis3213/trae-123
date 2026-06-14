# 环境检测公司 - 仪器维护单管理系统

批量导入后校验仪器维护单系统，支持三阶段角色接力（采样员 → 检测主管 → 项目负责人）。

## 技术栈

- **前端**: Lit + Vite
- **后端**: Go + Fiber
- **数据库**: SQLite

## 端口配置

- 前端端口: `3006`
- 后端端口: `8006`
- 前端请求地址: `http://localhost:8006`
- CORS 白名单: `http://localhost:3006`

> 所有端口配置统一，请勿修改为其他端口。

## 快速开始

### 1. 启动后端

```bash
cd backend
go mod download
go run cmd/server/main.go
```

后端服务将在 `http://localhost:8006` 启动。

### 2. 启动前端

```bash
cd frontend
npm install
npm run dev
```

前端服务将在 `http://localhost:3006` 启动。

## 系统功能

### 角色接力

| 角色 | 阶段 | 职责 |
|------|------|------|
| 采样员 | 仪器维护 | 入口数据录入，维护记录上传 |
| 检测主管 | 校准确认 | 过程核对，校准证书验证 |
| 项目负责人 | 停用解除 | 最终证据审核，关闭维护单 |

### 状态流转

- **待派发** - 新创建的维护单
- **处理中** - 正在某个阶段处理
- **复核中** - 提交到最终复核
- **已退回** - 退回补正，可重新提交
- **已关闭** - 最终完成

### 核心功能

1. **批量导入** - 支持离线台账批量导入，自动校验重复和冲突
2. **列表筛选** - 按状态、阶段、优先级、来源等多维度筛选
3. **详情办理** - 三阶段递进式办理，每阶段需上传证据附件
4. **批量处理** - 支持批量提交、批量退回、批量派发
5. **审计追踪** - 所有操作记录审计日志，异常操作单独标记
6. **版本控制** - 乐观锁防止并发冲突，旧版本提交被拦截
7. **权限校验** - 越权操作、状态冲突、缺证据都被拦截

## 测试用例

### 正常流转
1. 采样员登录 → 创建/接单 → 上传维护记录 → 提交校准确认
2. 检测主管登录 → 核对数据 → 上传校准证书 → 提交停用解除
3. 项目负责人登录 → 最终审核 → 上传验收证据 → 关闭维护单

### 异常场景
- **缺材料**：未上传附件时提交，系统拦截并记录审计
- **逾期**：超过到期日期的维护单高亮显示
- **退回补正**：检测主管/项目负责人可退回至上一阶段
- **状态冲突**：已关闭的维护单不能修改或提交
- **版本冲突**：使用旧版本号提交会被拦截
- **越权操作**：非当前阶段处理人不能提交

### 批量导入测试
- 第一批：正常导入 3 条数据
- 第二批：包含重复单号、不存在仪器的异常数据
- 验证：批次号、来源、差异统计、重复/冲突标记

## API 接口

### 认证
- `POST /api/auth/login` - 登录
- `GET /api/auth/current-user` - 获取当前用户

### 维护单
- `GET /api/maintenance-orders` - 列表（支持筛选分页）
- `GET /api/maintenance-orders/:id` - 详情
- `POST /api/maintenance-orders` - 创建
- `PUT /api/maintenance-orders/:id` - 更新
- `DELETE /api/maintenance-orders/:id` - 删除
- `POST /api/maintenance-orders/:id/submit` - 提交下一阶段
- `POST /api/maintenance-orders/:id/return` - 退回
- `GET /api/maintenance-orders/:id/audit-logs` - 审计日志
- `GET /api/maintenance-orders/:id/processing-records` - 处理记录

### 批量操作
- `POST /api/maintenance-orders/batch-import` - 批量导入
- `POST /api/maintenance-orders/batch-process` - 批量处理

### 其他
- `GET /api/stats` - 统计数据
- `GET /api/instruments` - 仪器列表
- `GET /api/users` - 用户列表
- `GET /api/batch-imports` - 导入批次列表

## 项目结构

```
.
├── backend/                    # Go 后端
│   ├── cmd/
│   │   └── server/main.go     # 入口文件
│   ├── internal/
│   │   ├── models/            # 数据模型
│   │   ├── handlers/          # API 处理函数
│   │   ├── middleware/        # 中间件
│   │   ├── database/          # 数据库相关
│   │   └── utils/             # 工具函数
│   ├── data/                  # SQLite 数据库文件
│   ├── .env                   # 环境配置
│   └── go.mod
├── frontend/                   # Lit 前端
│   ├── src/
│   │   ├── components/        # Web Components
│   │   ├── utils/             # 工具函数
│   │   ├── styles/            # 全局样式
│   │   └── main.js            # 入口
│   ├── index.html
│   ├── vite.config.js
│   └── package.json
└── README.md
```

## 默认用户

| 用户名 | 姓名 | 角色 |
|--------|------|------|
| admin | 系统管理员 | 系统管理员 |
| sampler1 | 张采样 | 采样员 |
| sampler2 | 李采样 | 采样员 |
| supervisor1 | 王主管 | 检测主管 |
| supervisor2 | 赵主管 | 检测主管 |
| manager1 | 陈经理 | 项目负责人 |
| manager2 | 刘经理 | 项目负责人 |
