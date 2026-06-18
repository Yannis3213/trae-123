# 建筑施工项目部-月底集中处理安全整改单系统

围绕安全整改单责任链展开，安全整改登记员、安全整改审核主管、建筑施工项目部复核负责人依次承担补正、办理和归档。

## 技术栈

- **前端**：Qwik City + TypeScript + Tailwind CSS（端口 3002）
- **后端**：Hono + Node.js + TypeScript（端口 8002）
- **数据库**：SQLite（better-sqlite3），本地文件存储

## 快速启动

```bash
# 1. 安装后端依赖
cd backend
npm install

# 2. 安装前端依赖
cd ../frontend
npm install

# 3. 启动后端（端口 8002，自动初始化数据库）
cd ../backend
npm run dev

# 4. 启动前端（端口 3002）
cd ../frontend
npm run dev
```

- 前端访问：http://localhost:3002
- 后端 API：http://localhost:8002/api
- 健康检查：http://localhost:8002/api/health

## 数据库初始化

数据库在首次启动后端时自动初始化，SQLite 文件位于 `backend/data/safety.db`。

如需重置数据库，删除该文件后重启后端即可：

```bash
rm backend/data/safety.db
cd backend && npm run dev
```

### 数据表结构

| 表名 | 用途 |
|------|------|
| `users` | 用户账号（角色：clerk/supervisor/manager） |
| `rectification_orders` | 安全整改单（状态：pending/inspecting/completed/failed/archived） |
| `operation_logs` | 操作记录（补正、办理、复查销项、归档等） |
| `audit_trails` | 审计追踪（状态流转记录） |

## 演示账号

| 角色 | 用户名 | 密码 | 权限 |
|------|--------|------|------|
| 安全整改登记员 | clerk1 | clerk123 | 补正安全整改单（上传证据、填写整改内容） |
| 安全整改审核主管 | supervisor1 | super123 | 办理安全整改单（审核、复查销项） |
| 建筑施工项目部复核负责人 | manager1 | manager123 | 归档安全整改单（复核确认、业主确认） |

## 安全整改单状态流转

```
创建 → 待核验(pending)
待核验 → 登记员补正 → 待核验（可多次补正）
待核验 → 审核主管办理 → 核验中(inspecting)
待核验 → 审核主管驳回 → 核验失败(failed)
核验中 → 复查销项通过 → 核验完成(completed)
核验中 → 复查销项不通过 → 核验失败(failed)
核验完成 → 业主确认/复核归档 → 已归档(archived)
核验完成 → 业主退回 → 核验中
核验失败 → 登记员补正 → 待核验
```

## 到期预警

| 预警级别 | 条件 | 显示颜色 |
|----------|------|----------|
| 正常 | 距到期日 > 3 天 | 绿色 |
| 临期 | 距到期日 ≤ 3 天且 > 0 天 | 橙色 |
| 逾期 | 已超过到期日 | 红色 |

节点超时落到责任人。

## 批量操作

批量动作按单据给结果，每张单据独立返回成功/失败：

- **缺证据**：安全整改单尚未上传证据，无法审核通过
- **越权操作**：当前角色无权执行该操作
- **旧版本冲突**：提交的版本号与当前版本不一致，需刷新后重试
- **状态冲突**：当前状态不允许执行该操作

## 接口概览

| 方法 | 路径 | 用途 |
|------|------|------|
| POST | /api/auth/login | 登录认证 |
| GET | /api/auth/me | 获取当前用户信息 |
| GET | /api/orders | 安全整改单列表（筛选/分页） |
| POST | /api/orders | 创建安全整改单 |
| GET | /api/orders/:id | 安全整改单详情 |
| PUT | /api/orders/:id/correct | 登记员补正 |
| PUT | /api/orders/:id/process | 审核主管办理 |
| PUT | /api/orders/:id/inspect | 复查销项 |
| PUT | /api/orders/:id/review | 复核负责人归档 |
| PUT | /api/orders/:id/confirm | 业主确认 |
| POST | /api/orders/batch | 批量操作 |
| GET | /api/orders/:id/logs | 操作记录 |
| GET | /api/dashboard/stats | 仪表盘统计 |
| GET | /api/dashboard/warnings | 到期预警 |

所有接口返回包含 `currentRole` 字段，标识当前操作角色。

## CORS 配置

后端 8002 端口统一配置 CORS，允许前端 3002 端口跨域访问。开发模式下前端直接请求 `http://localhost:8002/api`。

## 常见异常

| 异常信息 | 原因 | 解决方式 |
|----------|------|----------|
| "未提供认证令牌" | 请求未携带 Authorization 头 | 登录后使用返回的 token |
| "认证令牌无效或已过期" | token 失效 | 重新登录 |
| "权限不足" | 角色不匹配 | 使用对应角色账号登录 |
| "状态冲突：当前状态为【X】" | 操作与当前状态不兼容 | 检查单据当前状态 |
| "缺证据" | 审核通过但未上传证据 | 先补正上传证据 |
| "旧版本冲突" | 并发操作导致版本不一致 | 刷新页面获取最新版本 |
| 数据库初始化失败 | 数据文件损坏 | 删除 `backend/data/safety.db` 重启 |
| 端口被占用 | 3002/8002 端口已被使用 | 关闭占用进程或修改端口配置 |
