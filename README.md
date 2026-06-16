# 中央厨房-月底集中处理批次加工单系统

月底集中处理批次加工单不散落在通知和导出里，围绕原料批次先运转。页面按岗位拆开：排产文员补齐材料、品控主管办理、生产经理收口，状态围绕「草稿→待复核→已归档」推进。核心工作台围绕原料批次、加工记录、留样归档，通知/统计/导出仅做辅助入口。

## 技术栈

| 层 | 技术 |
|---|---|
| 前端 | React + Vite（端口 3008） |
| 后端 | Go + Chi 框架（端口 8008） |
| 数据库 | SQLite 本地运行 |
| 跨域 | CORS 白名单 `http://localhost:3008` |

## 本地运行

### 前置条件

- Go 1.21+
- Node.js 18+
- npm

### 1. 启动后端

```bash
cd backend
go mod tidy
go run ./cmd/
```

后端监听 `http://localhost:8008`，首次启动自动在 `backend/data/batch_orders.db` 创建 SQLite 数据库并写入演示数据。

### 2. 启动前端

```bash
cd frontend
npm install
npx vite --port 3008
```

前端监听 `http://localhost:3008`，`/api` 请求代理到 `http://localhost:8008`。

### 3. 打开浏览器

访问 `http://localhost:3008`，使用下方演示账号登录。

## SQLite 初始化

首次启动后端时，程序自动执行以下操作：

1. 在 `backend/data/` 下创建 `batch_orders.db`
2. 建表：`users`、`batch_orders`、`processing_records`、`sample_archives`、`audit_trail`、`notifications`
3. 写入演示账号和 8 条示例加工单

如需重置数据库，删除 `backend/data/batch_orders.db` 后重启后端即可。

### 表结构

| 表名 | 用途 |
|---|---|
| `users` | 用户账号，含角色（production_planner / qc_supervisor / production_manager） |
| `batch_orders` | 批次加工单，状态流转 draft → pending_review → archived |
| `processing_records` | 加工记录，绑定加工单 |
| `sample_archives` | 留样归档，绑定加工单 |
| `audit_trail` | 审计轨迹，记录每次补正/办理/复核/异常说明，含 from_status / to_status |
| `notifications` | 通知，辅助功能 |

## 演示账号

| 角色 | 用户名 | 密码 | 登录后跳转 |
|---|---|---|---|
| 排产文员 | `planner` | `planner123` | `/planner` |
| 品控主管 | `qc` | `qc123` | `/qc` |
| 生产经理 | `manager` | `manager123` | `/manager` |

## 岗位工作台

### 排产文员（/planner）

- 新建加工单
- 补齐材料（草稿状态）
- 提交审核（草稿 → 待复核）

### 品控主管（/qc）

- 办理加工单（待复核状态，填写加工意见和审核备注）
- 补正（必须填写异常原因，留痕到审计轨迹）

### 生产经理（/manager）

- 归档加工单（待复核 → 已归档）
- 批量处理（校验责任人、截止时间、加工意见、审核备注四项必填；逾期单据不能整批放行）

## 状态流转

```
草稿(draft) ──提交审核──▶ 待复核(pending_review) ──归档──▶ 已归档(archived)
   │                         │
   └── 补齐材料(排产文员)     └── 办理(品控主管)
                              └── 补正(任何角色，必须填异常原因)
```

每次状态变化自动写入 `audit_trail`，包含 from_status、to_status、操作人、操作人角色、操作详情、异常原因。

## 接口校验规则

批量处理执行前校验：

| 校验项 | 说明 |
|---|---|
| 责任人 | `responsible_person` 不能为空 |
| 截止时间 | `deadline` 不能为空 |
| 处理意见 | `processing_opinion` 不能为空 |
| 审核备注 | `audit_remark` 不能为空 |
| 逾期拦截 | 任何选中单据 `is_overdue=1` 时拒绝整批操作 |

补正操作校验：

| 校验项 | 说明 |
|---|---|
| 异常原因 | `exception_reason` 不能为空 |
| 合法字段 | 补正字段必须在白名单内 |

## 异常样例

### 样例 1：逾期单据批量放行被拦截

```json
// POST /api/batch-orders/batch-action
{
  "order_ids": [4, 8],
  "action": "approve",
  "responsible_person": "张三",
  "deadline": "2026-07-15",
  "processing_opinion": "同意放行",
  "audit_remark": "月底集中处理"
}
```

响应：

```json
{
  "error": "逾期订单不能批量处理"
}
```

原因：订单 4（BO-2026-004 土豆泥）和订单 8（BO-2026-008 鱼柳）的 `is_overdue=1`，逾期单据不能整批放行。

### 样例 2：补正必须提供异常原因

```json
// POST /api/batch-orders/3/correct
{
  "correct_field": "quantity",
  "correct_value": "120",
  "exception_reason": ""
}
```

响应：

```json
{
  "error": "补正操作必须提供异常原因"
}
```

### 样例 3：审计轨迹查询

```bash
curl -H "Authorization: Bearer <token>" http://localhost:8008/api/audit-trail?order_id=3
```

返回该加工单所有操作记录，包括补正、办理、归档等，每条记录含 `from_status`、`to_status`、`operator_name`、`operator_role`、`detail`、`exception_reason`、`created_at`。

### 样例 4：批量处理缺少必填项

```json
// POST /api/batch-orders/batch-action
{
  "order_ids": [1],
  "action": "approve",
  "responsible_person": "",
  "deadline": "2026-07-15",
  "processing_opinion": "",
  "audit_remark": ""
}
```

响应：

```json
{
  "error": "负责人、截止日期、加工意见和审核备注不能为空"
}
```

## CORS 白名单与接口地址

| 配置项 | 值 |
|---|---|
| CORS AllowedOrigins | `http://localhost:3008` |
| 前端 API 基地址 | `/api`（Vite 代理到 `http://localhost:8008`） |
| 后端监听地址 | `:8008` |
| 前端开发服务器 | `http://localhost:3008` |

## API 接口一览

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| POST | /api/auth/login | 公开 | 登录 |
| GET | /api/auth/me | 已登录 | 当前用户 |
| GET | /api/batch-orders | 已登录 | 加工单列表 |
| POST | /api/batch-orders | 排产文员 | 新建加工单 |
| GET | /api/batch-orders/{id} | 已登录 | 加工单详情 |
| PUT | /api/batch-orders/{id} | 已登录 | 编辑草稿 |
| POST | /api/batch-orders/{id}/supplement | 排产文员 | 补齐材料 |
| POST | /api/batch-orders/{id}/submit | 已登录 | 提交审核 |
| POST | /api/batch-orders/{id}/review | 品控主管 | 办理 |
| POST | /api/batch-orders/{id}/archive | 生产经理 | 归档 |
| POST | /api/batch-orders/{id}/correct | 已登录 | 补正 |
| POST | /api/batch-orders/batch-action | 已登录 | 批量操作 |
| GET | /api/processing-records | 已登录 | 加工记录 |
| POST | /api/processing-records | 已登录 | 新增加工记录 |
| GET | /api/sample-archives | 已登录 | 留样档案 |
| POST | /api/sample-archives | 已登录 | 新增留样 |
| GET | /api/audit-trail | 已登录 | 审计轨迹 |
| GET | /api/notifications | 已登录 | 通知列表 |
| PUT | /api/notifications/{id}/read | 已登录 | 标记已读 |
| GET | /api/statistics/overview | 已登录 | 统计概览 |
| GET | /api/statistics/by-status | 已登录 | 按状态统计 |
| GET | /api/statistics/by-month | 已登录 | 按月统计 |
| GET | /api/export/csv | 已登录 | 导出 CSV |
