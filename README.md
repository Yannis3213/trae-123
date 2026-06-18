# 食品检测机构 - 批量导入后校验试剂领用单系统

食品检测机构试剂领用单全流程管理系统，支持批量导入校验、按岗位审批工作流、库存扣减、安全复核、审计轨迹追踪。

## 技术栈

| 层 | 技术 |
|---|---|
| 前端 | Astro + React Islands |
| 后端 | Node.js + Hono |
| 数据库 | SQLite（本地存储，better-sqlite3） |

## 启动命令

```bash
# 后端（端口 8001）
cd server
npm install
npm run dev

# 前端（端口 3001）
cd frontend
npm install
npm run dev
```

启动后访问 http://localhost:3001

## 数据库初始化

数据库在首次启动后端时自动初始化，无需手动操作：

- 数据文件：`server/data/requisition.db`
- 上传文件：`server/data/uploads/`
- 如需重置：删除 `server/data/` 目录后重启后端即可

## 演示账号

| 角色 | 用户名 | 密码 | 姓名 |
|------|--------|------|------|
| 收样员 | collector1 | 123456 | 张收样 |
| 检测工程师 | engineer1 | 123456 | 李检测 |
| 实验室主任 | director1 | 123456 | 王主任 |

## 工作流

```
收样员               检测工程师           实验室主任
  │                     │                    │
  ├─ 创建领用单         │                    │
  ├─ 提交 ──────────→ 处理中                │
  │                     ├─ 处理 ──────────→ 待复核
  │                     │                    ├─ 复核通过 → 已完成（扣减库存 + 安全复核）
  │                     │                    ├─ 复核不通过 → 已退回
  │                     ├─ 退回 ──→ 待提交    ├─ 退回 ──→ 处理中
  │                     │                    │
  ├─ 重新提交 ←──────────────────────── 已退回
```

### 关键业务规则

- **库存扣减与安全复核信息不齐时，领用单停在原队列**：复核通过时系统自动检查库存是否充足、安全复核人信息是否完整，任一不满足则拒绝操作，领用单保持待复核状态
- 批量导入时，单条校验失败不影响其他记录，部分成功部分失败均有详细记录
- 所有状态变更同步写入审计轨迹

## API 概览

| 路径 | 说明 |
|------|------|
| `GET /api/requisitions` | 领用单列表（支持 status/priority/keyword 筛选） |
| `GET /api/requisitions/:id` | 领用单详情（含附件、审计轨迹） |
| `POST /api/requisitions` | 创建领用单 |
| `PUT /api/requisitions/:id` | 编辑领用单（待提交/已退回/重新提交状态） |
| `POST /api/requisitions/:id/submit` | 提交（待提交/重新提交 → 处理中） |
| `POST /api/requisitions/:id/process` | 处理（处理中 → 待复核） |
| `POST /api/requisitions/:id/review` | 复核（待复核 → 已完成/已退回） |
| `POST /api/requisitions/:id/return` | 退回 |
| `POST /api/requisitions/:id/resubmit` | 重新提交 |
| `POST /api/requisitions/:id/attach` | 上传附件 |
| `POST /api/batch/import` | 批量导入 |
| `GET /api/batch` | 批量导入列表 |
| `GET /api/batch/:batchId` | 批量导入详情 |
| `GET /api/batch/:batchId/audit` | 批量审计轨迹 |
| `GET /api/audit` | 审计轨迹列表 |
| `GET /api/audit/requisition/:id` | 指定领用单审计轨迹 |
| `GET /api/stats/overview` | 统计概览 |
| `GET /api/stats/by-status` | 按状态统计 |
| `GET /api/stats/by-priority` | 按优先级统计 |
| `GET /api/stats/trend` | 趋势统计 |
| `GET /api/inventory` | 库存列表 |
| `GET /api/users/me` | 当前用户 |
| `GET /api/users` | 用户列表 |

所有接口需在请求头中携带 `X-User-Id`。

## 端口配置

| 服务 | 端口 | 地址 |
|------|------|------|
| 前端 | 3001 | http://localhost:3001 |
| 后端 | 8001 | http://localhost:8001 |

CORS 已配置允许前端 3001 端口跨域访问后端 8001 端口。

## 常见异常

| 异常 | 原因 | 解决方式 |
|------|------|----------|
| 库存不足 | 创建或复核时试剂库存数量不足 | 先补充库存再操作 |
| 试剂不在库存中 | 领用单中的试剂名称/规格不在库存表 | 先在库存中添加对应试剂 |
| 当前状态不允许编辑 | 只有待提交/已退回/重新提交状态可编辑 | 按工作流操作 |
| 请指定处理工程师 | 提交领用单时未指定检测工程师 | 提交时传入 current_handler_id |
| 安全复核人信息不完整 | 复核时操作人信息缺失 | 确保已登录 |
| 复核不通过原因必填 | 驳回时未填写退回原因 | 提供退回原因 |
| 认证失败 | 请求头缺少 X-User-Id | 先选择登录账号 |
| 数据库锁定 | 多个进程同时写入 SQLite | 避免并发写入，或重启后端 |
