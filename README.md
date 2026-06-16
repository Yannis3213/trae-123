# 食品检测机构-月底集中处理设备校准单系统

## 项目简介

食品检测机构月底集中处理设备校准单系统，覆盖收样员补录、检测工程师办理、实验室主任收口三个岗位，支持追责、退回、复核操作。审计备注可追溯「待确认」「异常」「已复查」状态变更。

## 技术栈

- 前端：Preact + Vite + TypeScript + Tailwind CSS
- 后端：Hono + Node.js + TypeScript
- 数据库：SQLite (better-sqlite3)
- 前端端口：3009，后端端口：8009

## 快速启动

### 1. 安装依赖

```bash
npm install
```

### 2. 初始化数据库

```bash
npm run db:init
```

数据库文件生成在 `api/data/calibration.db`。

### 3. 启动开发服务

```bash
# 同时启动前后端
npm run dev

# 或分别启动
npm run dev:backend   # 后端 http://localhost:8009
npm run dev:frontend  # 前端 http://localhost:3009
```

前端开发时通过 Vite proxy 将 `/api` 请求自动转发到后端 8009 端口。

## 演示账号

| 用户名 | 密码 | 角色 | 权限说明 |
|--------|------|------|----------|
| collector1 | 123456 | 收样员 | 补录校准单、上传附件、补齐材料 |
| engineer1 | 123456 | 检测工程师 | 办理校准单、填写使用记录、标记异常 |
| director1 | 123456 | 实验室主任 | 收口审核、确认/退回、审计备注 |

## 状态枚举

| 状态 | 含义 |
|------|------|
| 待确认 | 校准单已提交，等待下一步处理 |
| 异常 | 校准结果异常或材料缺失，需处理 |
| 已复查 | 已完成复核确认，可归档 |

## 预警等级

| 等级 | 含义 |
|------|------|
| 正常 | 校准单在正常流程中 |
| 缺材料 | 缺少必要的校准证书或附件 |
| 逾期 | 已超过截止日期未完成处理 |
| 退回补正 | 被退回需补充修正材料 |
| 状态冲突 | 系统记录与实际状态不一致 |

## 核心流程

```
收样员补录校准单 → 提交至工程师队列 → 检测工程师办理 →
填写使用记录/标记异常 → 提交至主任队列 → 实验室主任收口 →
确认归档 / 退回补正 → 审计备注全程记录
```

## 数据库表结构

| 表名 | 说明 |
|------|------|
| users | 用户表（收样员/工程师/主任） |
| calibration_forms | 设备校准单主表 |
| attachments | 附件表 |
| usage_records | 使用记录表 |
| process_records | 处理记录表 |
| audit_notes | 审计备注表 |
| exception_reasons | 异常原因表 |

## API 接口

### 认证

- `POST /api/auth/login` - 登录
- `GET /api/auth/me` - 获取当前用户

### 校准单

- `GET /api/calibrations` - 校准单列表（支持分页、状态/预警等级筛选）
- `GET /api/calibrations/:id` - 校准单详情（含附件、处理记录、审计备注、异常原因、使用记录）
- `POST /api/calibrations` - 新建校准单
- `PUT /api/calibrations/:id` - 更新校准单
- `PUT /api/calibrations/:id/status` - 变更状态（自动创建审计备注）
- `PUT /api/calibrations/:id/return` - 退回补正
- `POST /api/calibrations/batch-exception` - 批量标记异常（逐条返回成功/失败原因）

### 附件

- `GET /api/calibrations/:id/attachments` - 附件列表
- `POST /api/calibrations/:id/attachments` - 上传附件

### 处理记录

- `GET /api/calibrations/:id/process-records` - 处理记录列表
- `POST /api/calibrations/:id/process-records` - 新增处理记录

### 审计备注

- `GET /api/calibrations/:id/audit-notes` - 审计备注列表
- `POST /api/calibrations/:id/audit-notes` - 新增审计备注

### 异常原因

- `GET /api/calibrations/:id/exceptions` - 异常原因列表
- `POST /api/calibrations/:id/exceptions` - 新增异常原因

### 月底队列

- `GET /api/queue` - 队列列表（含逾期天数、汇总统计）

### 统计导出

- `GET /api/stats/summary` - 统计汇总
- `GET /api/stats/export` - CSV 导出

## 常见异常

### 端口占用

```
Error: listen EADDRINUSE: address already in use :::8009
```

解决：`lsof -ti:8009 | xargs kill -9` 或更换端口。

### 数据库不存在

```
Error: SQLITE_CANTOPEN: unable to open database file
```

解决：先执行 `npm run db:init` 初始化数据库。

### CORS 问题

开发环境已配置 CORS 允许所有来源。生产部署时需在 Hono 中间件中限定允许的域名。

### 状态变更失败

已复查状态的校准单不允许直接退回或标记异常，需先变更回待确认状态。批量标记异常时，已复查的校准单会被跳过并返回失败原因。

### 附件上传失败

检查 `api/data/uploads/` 目录是否存在且有写入权限：

```bash
mkdir -p api/data/uploads
```
