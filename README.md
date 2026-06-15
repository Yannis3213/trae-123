# 家政服务平台 - 投诉工单系统

批量导入后校验投诉工单系统，基于 React + Vite + Rust + Actix Web + SQLite 构建。

## 系统架构

- **前端**: React 18 + Vite + Ant Design
- **后端**: Rust + Actix Web
- **数据库**: SQLite (本地持久化)
- **认证**: JWT

## 端口配置

- 前端端口: **3010**
- 后端端口: **8010**
- CORS 白名单: http://localhost:3010, http://127.0.0.1:3010

## 角色配置

| 角色 | 用户名 | 密码 | 职责 |
|------|--------|------|------|
| 投诉登记员 | registrar | 123456 | 发起/补正投诉工单 |
| 派单客服 | dispatch | 123456 | 派发工单给服务督导 |
| 服务督导 | inspector | 123456 | 核查证据、处理问题 |
| 投诉审核主管 | supervisor | 123456 | 审核办理 |
| 城市经理 | citymanager | 123456 | 确认关闭工单 |
| 平台复核负责人 | reviewer | 123456 | 复核归档 |

## 处理流程

```
投诉登记员创建工单 → 派单客服派发 → 服务督导核查处理 → 城市经理确认关闭 → 复核负责人归档
                         ↓                         ↑
                      退回补正 ←───────────────────┘
```

## 快速启动

### 后端启动

```bash
cd backend

# 安装依赖并编译
cargo build

# 创建数据目录
mkdir -p data uploads

# 启动服务 (端口 8010)
cargo run
```

服务启动后会自动：
- 创建 SQLite 数据库文件 (`data/complaint.db`)
- 执行数据库迁移
- 初始化样例数据

### 前端启动

```bash
cd frontend

# 安装依赖
npm install

# 启动开发服务器 (端口 3010)
npm run dev
```

访问 http://localhost:3010

### 一键启动 (两个终端)

终端1 - 后端:
```bash
cd backend && mkdir -p data uploads && cargo run
```

终端2 - 前端:
```bash
cd frontend && npm install && npm run dev
```

## 功能特性

### 第一屏 (投诉工单总览)
- 投诉工单统计卡片（待派发/处理中/退回补正/已关闭）
- 投诉工单队列列表
- 证据摘要面板：投诉受理核查、处理中核查、处理关闭归档
- 逾期工单提醒
- 处理流程说明

### 工单列表
- 多维度筛选（状态、优先级、来源、关键词）
- 角色联动列表权限
- 批量选择操作（派单、关闭、退回）
- 批量导入（CSV）
- 支持「我的工单」和「仅逾期」筛选

### 工单详情
- 工单基本信息
- 处理顺序时间线（派单→督导→城市经理）
- 附件证据分类管理（投诉材料/核查报告/处理凭证/办结证明）
- 审计备注
- 版本号显示
- 状态/角色联动的操作按钮

### 批量管理
- 批量导入（CSV）
- 批量处理（逐条返回成功/失败原因）
- 批次列表和详情
- 可追溯离线台账、导入批次号、来源和差异

### 后端校验
- 当前角色权限校验
- 当前状态校验
- 版本冲突检测（乐观锁）
- 必填证据校验
- 重复提交拦截
- 越权操作拦截
- 状态冲突时保留原值并提示

### 数据持久化
- 投诉工单
- 附件证据
- 处理记录（审计轨迹）
- 审计备注
- 异常原因
- 导入批次
- 导入记录

## API 接口

### 认证
- `POST /api/auth/login` - 登录
- `GET /api/auth/me` - 获取当前用户

### 工单
- `GET /api/tickets` - 工单列表
- `GET /api/tickets/stats` - 统计数据
- `POST /api/tickets` - 创建工单
- `GET /api/tickets/:id` - 工单详情
- `PUT /api/tickets/:id` - 更新工单
- `POST /api/tickets/:id/assign` - 派单
- `POST /api/tickets/:id/process` - 处理工单
- `POST /api/tickets/:id/close` - 关闭工单
- `POST /api/tickets/:id/return` - 退回补正
- `POST /api/tickets/:id/reopen` - 重新打开
- `GET /api/tickets/:id/audit-log` - 处理记录
- `GET /api/tickets/:id/notes` - 备注列表
- `POST /api/tickets/:id/notes` - 添加备注

### 附件
- `GET /api/tickets/:id/attachments` - 附件列表
- `POST /api/tickets/:id/attachments` - 上传附件
- `GET /api/attachments/:id` - 下载附件

### 批量
- `POST /api/batch/import` - 批量导入
- `POST /api/batch/process` - 批量处理
- `GET /api/batches` - 批次列表
- `GET /api/batches/:id` - 批次详情

### 用户
- `GET /api/users` - 用户列表

## 数据说明

系统启动时自动初始化样例数据，包含：
- 6 个不同角色的用户
- 8 条样例工单（覆盖待派发、处理中、已关闭、退回补正、逾期等状态）
- 处理记录时间线
- 示例附件

刷新页面后，列表、详情、统计、操作记录保持一致（SQLite 持久化）。
