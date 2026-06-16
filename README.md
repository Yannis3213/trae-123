# 产业园物业-月底集中处理访客申请系统

## 系统概述

本系统面向产业园物业场景，围绕访客预约申请的异常台账，实现月底集中处理访客申请的全流程管理。支持访客预约、门岗核验、离园归档三大模块，按"待分派""已转办""已回访"三状态推进，覆盖缺材料、超时/逾期、退回补正、状态冲突等异常场景。

## 技术栈

| 层 | 技术 | 端口 |
|---|---|---|
| 前端 | Preact + Vite | 3010 |
| 后端 | NestJS + better-sqlite3 | 8010 |
| 数据库 | SQLite（本地文件） | - |

## 本地启动

### 1. 安装依赖

```bash
# 后端
cd backend
npm install

# 前端
cd ../frontend
npm install
```

### 2. 启动后端服务

```bash
cd backend
npm run dev
```

后端将在 `http://localhost:8010` 启动，数据库文件自动创建在 `backend/data/visitor.db`。

### 3. 启动前端服务

```bash
cd frontend
npm run dev
```

前端将在 `http://localhost:3010` 启动，API 请求通过 Vite 代理转发至后端 8010 端口。

## 数据库初始化

系统首次启动时自动完成以下操作：

1. 在 `backend/data/` 目录下创建 `visitor.db` 文件
2. 自动建表：`users`、`visitor_applications`、`audit_logs`
3. 自动灌入演示数据（10 条访客申请 + 3 个演示账号 + 审计日志）

如需重置数据库，删除 `backend/data/visitor.db` 后重启后端即可。

## 演示账号

| 用户名 | 角色 | 密码 | 职责 |
|--------|------|------|------|
| kefu01 | 企业客服 | 123456 | 补齐材料、转办申请 |
| gongcheng01 | 工程主管 | 123456 | 办理核验、转办申请 |
| jingli01 | 园区经理 | 123456 | 回访确认、收口审批 |

前端页面右上角的角色选择器可切换当前角色，角色决定可执行的操作。

## 状态流转规则

状态集合固定为三个：**待分派 → 已转办 → 已回访**

| 当前状态 | 目标状态 | 允许角色 | 说明 |
|---------|---------|---------|------|
| 待分派 | 已转办 | 企业客服、工程主管 | 正常转办 |
| 已转办 | 已回访 | 园区经理 | 回访确认收口 |
| 待分派 | 待分派 | 所有角色 | 补正操作，必须填写异常原因 |
| 待分派/已转办 | 待分派 | 所有角色 | 退回补正，必须填写异常原因 |

**关键约束：**
- 逾期单据（is_overdue=1）**不能**批量审批为"已回访"，必须单独处理
- 退回补正会自动递增 correction_count，材料状态 incomplete→supplementing
- 每次状态变更自动递增 version，并写入审计日志

## 种子数据场景

| 编号 | 场景 | 状态 | 关键特征 |
|------|------|------|---------|
| FK202606010001 | 初始待分派 | 待分派 | 正常新建 |
| FK202606050002 | 已转办中 | 已转办 | 正常流转中 |
| FK202606100003 | 完整正常流程 | 已回访 | 待分派→已转办→已回访 |
| FK202606120004 | 材料不完整 | 待分派 | materials_status=incomplete |
| FK202606150005 | 超时未处理 | 已转办 | is_overdue=1, overdue_days=3 |
| FK202606180006 | 退回补正 | 待分派 | correction_count=2, supplementing |
| FK202606200007 | 状态冲突 | 待分派 | exception_reason 标注冲突 |
| FK202606220008 | 已完成归档 | 已回访 | GMP审计检查完成 |
| FK202606250009 | 已转办待处理 | 已转办 | 工程主管处理中 |
| FK202606280010 | 新建待分派 | 待分派 | 最新一条申请 |

## 常见异常

### 1. 缺材料
访客申请材料状态为 incomplete 时，需由企业客服补充完整后方可转办。系统在列表中标记异常，详情页展示缺失材料说明。

### 2. 超时/逾期
转办后超过预期未处理的申请自动标记逾期（is_overdue=1），逾期天数实时计算。逾期单据不可批量放行至已回访，须单独核实处理。

### 3. 退回补正
任何待分派或已转办的申请均可退回补正，退回时必须填写异常原因。补正次数自动累计，材料状态变更为 supplementing。

### 4. 状态冲突
当系统检测到同一申请被不同角色同时操作时，标记为状态冲突。需人工介入确认后通过补正操作解除冲突。

## API 接口

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | /api/health | 健康检查 |
| GET | /api/visitor-applications | 列表查询（支持状态/模块/逾期/关键字/日期筛选） |
| GET | /api/visitor-applications/statistics | 统计数据 |
| GET | /api/visitor-applications/export | 导出 CSV（仅导出当前筛选范围） |
| GET | /api/visitor-applications/:id | 申请详情（含审计日志） |
| POST | /api/visitor-applications | 创建访客申请 |
| POST | /api/visitor-applications/:id/transition | 状态流转 |
| POST | /api/visitor-applications/batch-transition | 批量状态流转 |
| POST | /api/visitor-applications/:id/return-for-correction | 退回补正 |
| GET | /api/audit-logs | 审计日志列表 |
| GET | /api/audit-logs/application/:id | 按申请查审计日志 |
| GET | /api/audit-logs/application/:id/timeline | 申请审计时间线 |

## CORS 配置

- 后端允许来源：`http://localhost:3010`
- 前端代理：`/api` → `http://localhost:8010`
- 角色通过 `X-User-Role` 请求头传递（encodeURIComponent 编码）
