# 城市公交公司-月底集中处理投诉工单系统

基于 Preact + Vite + Python + Starlette + SQLite 的全栈投诉工单管理系统。

## 功能特性

- 三类岗位角色：投诉登记员、投诉审核主管、城市公交公司复核负责人
- 投诉工单全生命周期管理：创建 → 提交 → 审核 → 办理 → 归档
- 信息不齐时工单停在原队列，不进入下一环节
- 月底集中处理视图：责任人、截止时间、预警等级、工单状态联动
- 审计轨迹：所有状态变更同步记录
- 批量操作：批量提交、批量退回
- 列表统计：按"待提交"、"已退回"、"重新提交"等状态分组

## 技术栈

- **前端**：Preact 10 + Vite 5 + preact-router
- **后端**：Python 3 + Starlette + Uvicorn
- **数据库**：SQLite（本地文件存储）

## 快速开始

### 环境要求

- Python 3.8+
- Node.js 16+
- npm 或 yarn

### 数据库初始化

数据库使用本地 SQLite，首次启动后端服务时会自动：
1. 创建 `backend/data/complaint_system.db` 文件
2. 初始化数据库表结构
3. 插入演示数据（用户、投诉工单、审计轨迹）

无需手动执行 SQL。如需重置数据库，删除 `backend/data/` 目录后重启后端服务即可。

### 安装依赖

**后端：**

```bash
cd backend
pip install -r requirements.txt
```

**前端：**

```bash
cd frontend
npm install
```

### 启动服务

**后端服务**（监听 8005 端口）：

```bash
cd backend
uvicorn main:app --host 0.0.0.0 --port 8005 --reload
```

**前端服务**（绑定 3005 端口）：

```bash
cd frontend
npm run dev
```

### 访问地址

- 前端：http://localhost:3005
- 后端 API：http://localhost:8005
- 健康检查：http://localhost:8005/api/health

## 演示账号

| 角色 | 用户名 | 密码 | 说明 |
|------|--------|------|------|
| 投诉登记员 | `registrar` | `123456` | 创建工单、编辑工单、提交审核、重新提交 |
| 投诉审核主管 | `auditor` | `123456` | 审核通过、退回补正、办理工单、提交归档 |
| 城市公交公司复核负责人 | `reviewer` | `123456` | 归档工单 |

## 角色与权限说明

### 投诉登记员

- 可操作状态：待提交 (pending_submit)、已退回 (returned)、重新提交 (resubmitted)
- 可执行动作：
  - 创建新投诉工单
  - 编辑工单基本信息（乘客投诉模块）
  - 提交工单审核
  - 退回后重新提交

### 投诉审核主管

- 可操作状态：待审核 (pending_audit)、重新提交 (resubmitted)、办理中 (processing)
- 可执行动作：
  - 审核通过（需责任认定信息齐全）
  - 退回补正
  - 办理工单（填写责任认定、回复内容）
  - 提交归档（需回复信息齐全）

### 城市公交公司复核负责人

- 可操作状态：待归档 (pending_archive)
- 可执行动作：
  - 归档工单

## 工单状态流转

```
待提交 → 待审核 → 办理中 → 待归档 → 已归档
  ↓        ↓
  重新提交 ← 已退回
```

**关键规则**：
- 责任认定信息不齐时，无法审核通过，工单停在原队列
- 回复归档信息不齐时，无法提交归档，工单停在原队列
- 退回后需重新提交才能再次进入审核

## 业务模块

每个模块都可以回到投诉工单详情页。

### 乘客投诉
- 乘客信息、线路、投诉类型、投诉内容
- 责任人、截止时间、预警等级

### 责任认定
- 责任认定结果
- 具体责任人
- 信息不齐提示

### 回复归档
- 回复内容
- 归档意见
- 回复/归档时间

## API 接口

### 认证
- `POST /api/auth/login` - 登录
- `GET /api/auth/me` - 获取当前用户

### 投诉工单
- `GET /api/tickets` - 工单列表（支持分页、筛选）
- `POST /api/tickets` - 创建工单
- `GET /api/tickets/{id}` - 工单详情
- `PUT /api/tickets/{id}` - 更新工单
- `POST /api/tickets/{id}/submit` - 提交审核
- `POST /api/tickets/{id}/return` - 退回补正
- `POST /api/tickets/{id}/resubmit` - 重新提交
- `POST /api/tickets/{id}/audit-pass` - 审核通过
- `POST /api/tickets/{id}/process` - 更新办理信息
- `POST /api/tickets/{id}/submit-archive` - 提交归档
- `POST /api/tickets/{id}/archive` - 归档
- `GET /api/tickets/{id}/audits` - 审计轨迹

### 批量操作
- `POST /api/tickets/batch/submit` - 批量提交
- `POST /api/tickets/batch/return` - 批量退回

### 统计
- `GET /api/statistics` - 获取统计数据

## 常见异常

### 前端相关

| 现象 | 可能原因 | 解决方法 |
|------|----------|----------|
| 页面白屏 | 依赖未安装 | 执行 `npm install` |
| 端口 3005 被占用 | 其他程序占用端口 | 关闭占用程序或修改 vite.config.js 中的端口 |
| API 请求 404 | 后端未启动 | 先启动后端服务 |
| API 请求 CORS 错误 | 跨域配置问题 | 确认后端 CORS 配置包含前端地址 |

### 后端相关

| 现象 | 可能原因 | 解决方法 |
|------|----------|----------|
| 启动报错 module not found | 依赖未安装 | 执行 `pip install -r requirements.txt` |
| 端口 8005 被占用 | 其他程序占用端口 | 关闭占用程序或修改启动命令中的端口 |
| 数据库文件无法创建 | data 目录无写权限 | 检查 backend/data 目录权限 |
| SQLite 数据库被锁 | 多个连接同时写入 | 等待其他操作完成或重启服务 |

### 业务相关

| 现象 | 可能原因 | 解决方法 |
|------|----------|----------|
| 审核通过失败 | 责任认定信息不齐 | 先补充责任认定和责任人 |
| 提交归档失败 | 回复内容不齐 | 先补充回复内容 |
| 按钮不显示 | 当前身份无权限 | 切换到对应角色账号 |
| 工单状态不更新 | 页面缓存 | 点击刷新按钮或刷新页面 |

## 项目结构

```
.
├── frontend/                    # 前端项目
│   ├── src/
│   │   ├── api/index.js         # API 接口封装
│   │   ├── components/          # 通用组件
│   │   ├── context/             # 状态上下文
│   │   ├── pages/               # 页面组件
│   │   ├── styles/              # 全局样式
│   │   ├── App.jsx              # 应用入口组件
│   │   └── main.jsx             # 应用入口
│   ├── index.html
│   ├── vite.config.js
│   └── package.json
├── backend/                     # 后端项目
│   ├── data/                    # SQLite 数据库文件（自动生成）
│   ├── routes/                  # 路由模块
│   │   ├── auth.py              # 认证接口
│   │   └── tickets.py           # 工单接口
│   ├── database.py              # 数据库操作
│   ├── main.py                  # 应用入口
│   └── requirements.txt
└── README.md
```

## 月底集中处理场景说明

1. **月底队列视图**：按预警等级排序，紧急工单优先展示
2. **责任人、截止时间、预警等级**与投诉工单状态联动显示
3. 刷新页面后，投诉工单列表、详情、统计和操作记录保持一致
4. 所有状态变更都同步到审计轨迹（投诉工单维度）
5. 列表、详情、统计、批量结果都以投诉工单命名基准
