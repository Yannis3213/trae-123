# 仓储配送中心 - 批量导入后校验库存调整单系统

## 项目概述

本系统是一个库存调整单审批管理系统，支持库存调整单的创建、核验、复核、归档全流程管理，以及批量导入、批量处理、审计追踪等功能。

## 技术栈

- **前端**：Solid.js + TypeScript + Vite + TailwindCSS
- **后端**：Go + Gin + GORM + SQLite
- **数据库**：SQLite（本地文件）

## 端口配置

- **前端端口**：3006
- **后端端口**：8006
- **CORS 白名单**：http://localhost:3006

## 目录结构

```
trae-123-6/
├── backend/                 # 后端项目
│   ├── main.go              # 主入口
│   ├── go.mod               # Go 模块
│   ├── config/              # 配置
│   ├── models/              # 数据模型
│   ├── database/            # 数据库连接
│   ├── middleware/          # 中间件
│   ├── handlers/            # 接口处理器
│   ├── utils/               # 工具函数
│   ├── seed/                # 演示数据
│   └── data/                # SQLite 数据库文件目录
└── frontend/                # 前端项目
    ├── src/
    │   ├── pages/           # 页面组件
    │   ├── components/      # 公共组件
    │   ├── services/        # API 服务
    │   ├── contexts/        # 状态管理
    │   ├── types/           # 类型定义
    │   └── utils/           # 工具函数
    ├── index.html
    ├── package.json
    └── vite.config.ts
```

## 快速开始

### 一、后端启动

```bash
cd backend

# 安装依赖
go mod tidy

# 运行服务
go run main.go
```

服务启动后监听 `http://localhost:8006`

#### SQLite 初始化

系统启动时会自动：
1. 在 `backend/data/` 目录下创建 `adjustment.db` 数据库文件
2. 自动执行数据库迁移（创建所有数据表）
3. 自动初始化演示数据（用户、库存调整单、附件、处理记录等）

如需重置数据库，删除 `backend/data/adjustment.db` 文件后重启服务即可。

### 二、前端启动

```bash
cd frontend

# 安装依赖
npm install

# 启动开发服务
npm run dev
```

服务启动后访问 `http://localhost:3006`

## 演示账号

| 用户名 | 密码 | 角色 | 说明 |
|--------|------|------|------|
| keeper | 123456 | 库管员 | 发起、编辑、提交、重新提交调整单 |
| supervisor | 123456 | 仓储主管 | 核验、退回调整单 |
| manager | 123456 | 运营经理 | 复核、归档调整单 |

## 业务模块

系统包含三个业务模块：

1. **库存调整单登记** - 库管员创建、编辑、提交调整单
2. **过程核验** - 仓储主管核验调整单，可通过或退回
3. **复核归档** - 运营经理复核调整单，复核通过后归档

## 状态流转

```
待提交(draft) → 已提交(submitted) → 核验中(reviewing) → 复核中(rechecking) → 已归档(archived)
                       ↓                  ↑
                    已退回(returned) → 重新提交(resubmitted)
```

## 角色权限

| 操作 | 库管员 | 仓储主管 | 运营经理 |
|------|--------|----------|----------|
| 创建调整单 | ✅ | ❌ | ❌ |
| 编辑调整单 | ✅ | ❌ | ❌ |
| 提交调整单 | ✅ | ❌ | ❌ |
| 重新提交 | ✅ | ❌ | ❌ |
| 核验通过 | ❌ | ✅ | ❌ |
| 退回调整单 | ❌ | ✅ | ✅ |
| 复核通过 | ❌ | ❌ | ✅ |
| 归档 | ❌ | ❌ | ✅ |
| 查看列表 | ✅ | ✅ | ✅ |
| 查看详情 | ✅ | ✅ | ✅ |
| 上传附件 | ✅ | ✅ | ✅ |
| 批量导入 | ✅ | ❌ | ❌ |
| 批量处理 | ✅ | ✅ | ✅ |

## 异常类型

系统支持四类异常，退回时需指定异常类型：

1. **材料问题** (material) - 缺少必要的证明材料、附件证据
2. **权限问题** (authority) - 越权操作、权限不足
3. **时限问题** (time) - 超期未处理、处理超时
4. **状态问题** (status) - 状态冲突、重复提交

## 四类测试单据

演示数据中包含以下可测试异常的单据：

| 单据编号 | 状态 | 可测试场景 |
|----------|------|------------|
| AO2024011500001 | 复核中 | 正常流转（有附件，可正常复核归档） |
| AO2024011500007 | 已提交 | 缺材料（无附件，主管核验时会拦截） |
| AO2024011500005 | 核验中 | 超时/逾期（超期未处理，复核时会拦截） |
| AO2024011500004 | 已退回 | 退回补正/状态冲突（退回后需库管员重新提交） |

### 测试建议

1. **正常流转测试**：使用运营经理账号打开单据 1，点击"复核通过"，验证正常归档
2. **缺材料测试**：使用仓储主管账号打开单据 7，点击"核验通过"，验证缺少附件时的拦截
3. **超时测试**：使用运营经理账号，测试超期单据的复核拦截
4. **退回补正测试**：
   - 仓储主管账号打开单据 2，点击"退回"并填写原因
   - 切换到库管员账号，打开该单据补充附件后重新提交
   - 再切换到仓储主管账号核验
5. **状态冲突测试**：在两个浏览器窗口同时操作同一张单据，验证版本冲突拦截

## 后端安全校验

后端接口会进行以下校验（不仅信任前端按钮）：

1. **角色权限校验** - 校验当前用户角色是否有权执行该操作
2. **当前处理人校验** - 校验是否为当前单据的处理人
3. **状态校验** - 校验当前状态是否允许执行该操作
4. **版本校验** - 校验前端提交的版本是否与数据库一致，防止并发冲突
5. **必填证据校验** - 核验/复核前检查是否有必要的附件证据
6. **超期校验** - 检查单据是否已超过处理期限

### 拦截场景

- **越权操作** - 角色不匹配的操作直接拦截
- **重复提交** - 状态已变更的操作直接拦截
- **状态冲突** - 不符合状态流转规则的操作拦截
- **旧版本提交** - 版本号不匹配的操作拦截
- **缺证据请求** - 缺少必要附件的操作拦截
- **线上线下冲突** - 重复回填、覆盖请求直接拦截

## 批量处理

### 批量导入

- 支持批量导入库存调整单
- 导入后可追溯离线台账、导入批次号、来源和差异
- 重复回填、线上线下冲突、覆盖请求直接拦截

### 批量结果

- 逐条展示成功/失败原因
- 支持失败重试
- 支持批量审计

## 审计轨迹

- 所有操作都有完整的审计日志
- 记录操作人、操作角色、操作时间、IP 地址、操作详情
- 可在单据详情页查看审计轨迹

## API 接口

### 认证接口

- `POST /api/auth/login` - 登录

### 库存调整单接口

- `GET /api/adjustment-orders` - 列表（支持 status、keyword、role 筛选）
- `GET /api/adjustment-orders/:id` - 详情
- `POST /api/adjustment-orders` - 创建
- `PUT /api/adjustment-orders/:id` - 编辑
- `POST /api/adjustment-orders/:id/submit` - 提交
- `POST /api/adjustment-orders/:id/review` - 核验通过
- `POST /api/adjustment-orders/:id/return` - 退回
- `POST /api/adjustment-orders/:id/resubmit` - 重新提交
- `POST /api/adjustment-orders/:id/recheck` - 复核通过
- `POST /api/adjustment-orders/:id/archive` - 归档
- `GET /api/adjustment-orders/:id/audit-logs` - 审计日志
- `GET /api/adjustment-orders/:id/processing-records` - 处理记录

### 附件接口

- `GET /api/adjustment-orders/:id/attachments` - 附件列表
- `POST /api/adjustment-orders/:id/attachments` - 上传附件

### 批量接口

- `POST /api/batch/import` - 批量导入
- `POST /api/batch/process` - 批量处理
- `GET /api/batch/:batch_no/results` - 批量结果

### 统计接口

- `GET /api/dashboard/stats` - 统计数据

### 响应格式

```json
{
  "code": 0,
  "message": "success",
  "data": {}
}
```

- `code = 0` 表示成功
- 非 0 表示失败，`message` 为错误原因

## 开发说明

### 前端开发

```bash
cd frontend
npm run dev      # 开发模式
npm run build    # 构建生产版本
npm run preview  # 预览生产构建
```

### 后端开发

```bash
cd backend
go run main.go           # 直接运行
go build -o server .     # 编译
./server                 # 运行编译后的程序
```

## 注意事项

1. 首次启动后端会自动创建数据库和演示数据
2. 如需重置数据，删除 `backend/data/adjustment.db` 后重启即可
3. 前端开发环境通过代理访问后端 API，避免跨域问题
4. 生产环境部署时需配置正确的 CORS 域名
