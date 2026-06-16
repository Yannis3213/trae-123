# 政务服务大厅 - 月底集中处理预约办理单系统

## 项目概述

本系统实现政务服务大厅月底集中处理预约办理单的全流程管理，覆盖预约取号、窗口分派、超时提醒三大核心工作区，支持窗口受理员发起、审批科员处理、大厅负责人确认的完整状态流转链路。

## SQLite 初始化

数据库文件位于 `backend/data/appointment.db`，后端启动时自动完成以下操作：

1. 创建 `data/` 目录（如不存在）
2. 创建/打开 `appointment.db`
3. 自动建表：`appointment_forms`、`audit_trails`、`users`
4. 自动插入演示账号（如不存在）

无需手动初始化，启动后端服务即可。

## 演示账号

| 用户名 | 密码 | 角色 | 说明 |
|--------|------|------|------|
| clerk01 | clerk123 | 窗口受理员 (window_clerk) | 创建预约办理单、重新提交异常回传单 |
| officer01 | officer123 | 审批科员 (approval_officer) | 签收、退回预约办理单 |
| manager01 | manager123 | 大厅负责人 (hall_manager) | 确认签收完成的预约办理单 |

## 异常入口

| 异常类型 | 触发方式 | 页面表现 |
|----------|----------|----------|
| 缺材料 | 审批科员退回时填写退回原因 | 详情页显示退回原因，异常标签标记"缺材料" |
| 逾期 | 预约办理单超过截止时间 | 列表页到期状态显示红色"逾期"，首页超时提醒列表展示 |
| 退回 | 审批科员执行退回操作 | 状态变为"异常回传"，需窗口受理员重新提交 |
| 并发冲突 | 多人同时操作同一单据 | 返回 HTTP 409，提示"数据已被他人修改，请刷新后重试" |
| 缺超时提醒证据 | 创建/重新提交时未提供超时提醒证据 | 必须填写缺超时提醒证据原因说明字段 |

## 本地启动命令

### 前置条件

- Go 1.21+
- Node.js 18+
- npm 9+

### 启动后端

```bash
cd backend
go run main.go
```

后端服务运行在 `http://localhost:8010`

### 启动前端

```bash
cd frontend
npm install
npm run dev
```

前端服务运行在 `http://localhost:3010`

### 一键启动（两个终端）

```bash
# 终端1 - 后端
cd backend && go run main.go

# 终端2 - 前端
cd frontend && npm run dev
```

## CORS 白名单

| 来源 | 允许方法 | 允许头 |
|------|----------|--------|
| http://localhost:3010 | GET, POST, PUT, DELETE, OPTIONS | Content-Type, Authorization |

## 接口地址

后端基础地址：`http://localhost:8010`

### 认证

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | /api/auth/login | 登录，返回 JWT token |
| GET | /api/users/me | 获取当前用户信息 |

### 预约办理单

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | /api/appointment-forms | 创建预约办理单 |
| GET | /api/appointment-forms | 列表查询（支持筛选和分页） |
| GET | /api/appointment-forms/:id | 获取详情（含审计轨迹） |
| PUT | /api/appointment-forms/:id | 更新预约办理单 |
| DELETE | /api/appointment-forms/:id | 删除预约办理单 |
| PUT | /api/appointment-forms/:id/status | 状态流转 |
| POST | /api/appointment-forms/batch | 批量操作（签收/退回/确认） |
| GET | /api/appointment-forms/expiry-warnings | 到期预警列表 |

### 列表查询参数

| 参数 | 类型 | 说明 |
|------|------|------|
| page | int | 页码，默认 1 |
| page_size | int | 每页条数，默认 20 |
| status | string | 状态筛选：pending_sign / exception_return / signed / confirmed |
| priority | string | 优先级：high / medium / low |
| responsible_person | string | 责任人 |
| current_handler | string | 当前处理人 |
| exception_tags | string | 异常标签 |
| keyword | string | 关键词搜索（取号、责任人） |

## 状态流转

```
窗口受理员发起 → [待签收] → 审批科员签收 → [签收完成] → 大厅负责人确认 → [已确认]
                    ↓
              审批科员退回 → [异常回传] → 窗口受理员重新提交 → [待签收]
```

## 端口说明

| 服务 | 端口 |
|------|------|
| 前端 (Next.js) | 3010 |
| 后端 (Go Gin) | 8010 |
