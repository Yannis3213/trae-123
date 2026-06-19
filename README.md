# 维修服务平台 - 批量导入后校验返修工单系统

解决批量导入返修工单后逾期拦截丢失的问题，通过入口→办理→复核完整链路，确保返修工单从申请到责任判定再到二次派工的全流程可控、异常可追溯。

## 技术栈

- 前端：Preact + Vite（端口 3001）
- 后端：Python + Starlette（端口 8001）
- 数据库：SQLite（项目本地文件 `data/repair.db`）

## 快速启动

### 1. 安装后端依赖

```bash
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
```

### 2. 启动后端服务

```bash
cd backend
source venv/bin/activate
python main.py
```

后端启动后监听 `http://localhost:8001`，首次启动自动初始化数据库。

### 3. 安装前端依赖

```bash
cd frontend
npm install
```

### 4. 启动前端开发服务器

```bash
cd frontend
npm run dev
```

前端启动后访问 `http://localhost:3001`。

### 端口配置

| 服务 | 端口 | 说明 |
|------|------|------|
| 前端 Vite | 3001 | 开发服务器，API 请求代理到后端 |
| 后端 Starlette | 8001 | REST API 服务，CORS 允许 3001 端口 |

前端 Vite 配置了 `/api` 代理到 `http://localhost:8001`，CORS 统一在 Starlette 中间件配置。

## 数据库初始化

数据库在首次启动后端时自动初始化，文件位于 `data/repair.db`。包含以下表：

| 表名 | 说明 |
|------|------|
| users | 用户账号（含角色） |
| repair_orders | 返修工单主表 |
| attachments | 附件 |
| process_records | 处理记录 |
| audit_notes | 审计备注 |
| exception_reasons | 异常原因 |

如需重置数据库，删除 `data/repair.db` 后重启后端即可。

## 演示账号

| 角色 | 用户名 | 密码 | 权限说明 |
|------|--------|------|----------|
| 客服专员 | kefu01 | demo123 | 提交返修申请、批量导入工单 |
| 师傅调度 | diaodu01 | demo123 | 指派师傅、责任判定 |
| 服务经理 | jingli01 | demo123 | 复核确认、标记异常、退回补正 |

## 工单状态流转

```
待确认(pending) → 调度中(dispatching) → 待复核(reviewing) → 已复查(confirmed)
                                    ↓                        ↓
                                 异常(exception) ←──────────┘
                                    ↓
                              退回补正(returned) → 待确认(pending)
```

- **待确认**：客服专员提交后初始状态
- **调度中**：师傅调度已受理但未完成责任判定
- **待复核**：调度完成责任判定，等待服务经理复核
- **已复查**：服务经理确认办结
- **异常**：出现材料/权限/时限/状态问题
- **退回补正**：退回后重新进入流程

## 常见异常

| 异常类型 | 标识 | 说明 | 示例场景 |
|----------|------|------|----------|
| 材料问题 | material | 缺少关键配件或材料不合规 | 缺料导致无法完成维修 |
| 权限问题 | permission | 操作者不具备所需权限 | 师傅调度尝试复核工单 |
| 时限问题 | timeout | 工单处理超出规定时限 | 逾期未处理被系统拦截 |
| 状态冲突 | status_conflict | 操作与工单当前状态不兼容 | 对已办结工单执行调度 |

## 批量导入

支持 CSV 格式文件批量导入返修工单，模板字段：

| 字段 | 必填 | 说明 |
|------|------|------|
| order_no | 否 | 工单号，不填自动生成 |
| customer_name | 是 | 客户名称 |
| product_model | 否 | 产品型号 |
| fault_desc | 是 | 故障描述 |
| repair_reason | 否 | 返修原因 |
| deadline | 否 | 截止时间（格式：2025-07-01T09:00:00） |

导入后系统自动校验，返回逐行校验结果（成功/失败原因），部分成功和失败原因均可在审计查询中追溯。

## API 接口

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | /api/login | 登录 |
| GET | /api/me | 获取当前用户信息 |
| GET | /api/orders | 获取工单列表 |
| POST | /api/orders | 创建返修工单 |
| GET | /api/orders/:id | 获取工单详情 |
| PUT | /api/orders/:id/dispatch | 师傅调度指派 |
| PUT | /api/orders/:id/review | 服务经理复核 |
| PUT | /api/orders/:id/return | 退回补正 |
| POST | /api/import | 批量导入 |
| GET | /api/import/:batch_id | 查询导入结果 |
| GET | /api/audit | 审计记录列表 |
| GET | /api/audit/stats | 异常统计 |
| GET | /api/audit/export | 导出审计记录 |
