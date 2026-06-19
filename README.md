# 维修服务平台 - 批量导入后校验返修工单系统

解决批量导入返修工单后逾期拦截丢失的问题，通过入口→办理→复核完整链路，确保返修工单从申请到责任判定再到二次派工的全流程可控、异常可追溯。

## 技术栈

- 前端：Preact + Vite（端口 3001）
- 后端：Python + Starlette（端口 8001）
- 数据库：SQLite（项目本地文件 `data/repair.db`）
- 表单解析：python-multipart（附件上传和批量导入必需依赖）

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
| import_batches | 导入批次 |
| import_details | 导入明细 |

### 演示数据

首次初始化自动插入以下演示数据，可直接用于功能演示：

| 数据类型 | 数量 | 说明 |
|----------|------|------|
| 用户 | 3 | 客服专员、师傅调度、服务经理各1个 |
| 返修工单 | 6 | 覆盖6种状态：待确认、调度中、待复核、已复查、异常、退回补正 |
| 处理记录 | 15 | 完整的工单处理链路记录 |
| 异常原因 | 2 | 缺料（material）、超时（timeout）各1条 |
| 审计备注 | 3 | 批量导入、异常标记、退回补正各1条 |
| 附件 | 4 | 4个工单的演示附件，含不同上传人 |
| 导入批次 | 2 | 两批历史导入批次，batch_001、batch_002 |
| 导入明细 | 8 | 8条明细记录，含成功/失败两种状态 |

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

### 批量导入校验规则

批量导入时系统自动执行以下校验，校验失败不回滚整批，而是逐行记录并生成异常单：

| 校验项 | 异常类型 | 说明 |
|--------|----------|------|
| 必填字段校验 | status_conflict | 客户名称、故障描述不能为空 |
| 截止时间格式 | status_conflict | deadline 必须符合 ISO 格式 |
| 逾期校验 | timeout | 截止时间早于当前时间 |
| 缺料检测 | material | material_flag 标记为缺料 |
| 重复工单 | status_conflict | 工单号已存在 |
| 表单解析失败 | material | 表单数据格式错误 |

### 附件上传 API

**POST /api/orders/:id/attachment**

上传工单附件，支持任意文件类型。表单字段：

| 字段 | 必填 | 说明 |
|------|------|------|
| file | 是 | 上传的文件 |
| operator_id | 否 | 操作人ID，默认 u1 |

**响应示例（成功）：**
```json
{
  "id": "at_abc123",
  "filename": "故障照片.jpg",
  "uploaded_by": "u1",
  "uploaded_by_name": "客服专员",
  "created_at": "2025-06-20T10:00:00"
}
```

**响应示例（失败）：**
```json
{
  "error": "请上传文件",
  "error_type": "material"
}
```

## 写入契约说明

### 附件写入契约

附件上传采用**三同步写入机制**，在同一数据库事务中完成：

1. **文件落盘**：文件写入 `uploads/` 目录，文件名格式 `{file_id}_{original_name}`
2. **attachments 表**：写入附件元数据（文件名、路径、上传人）
3. **process_records 表**：写入 `upload_attachment` 动作记录，包含上传人姓名和文件名

> 三者必须同时成功，否则事务回滚。

### 批次与导入明细写入契约

批量导入采用**批次 + 明细**两级持久化，事务边界为单行：

1. **import_batches 表**：导入开始前写入批次记录，记录批次ID、文件名、操作人
2. **import_details 表**：每一行导入结果独立写入，包含：
   - 行号、原始字段值
   - 导入状态（success/failed）
   - 失败原因和异常类型
   - 关联工单ID（成功时关联 repair_orders.id，失败时关联异常单ID）
3. **repair_orders 表**：成功行写入正常工单，失败行写入状态为 `exception` 的异常单
4. **exception_reasons 表**：失败行写入异常原因记录
5. **process_records 表**：每行成功/失败都写入处理记录
6. **audit_notes 表**：导入完成后写入批次审计记录

> 单行异常不回滚整批，保证批次数据完整性。

### 异常类型归一化契约

所有错误统一映射为以下4种类型，非标准类型兜底为 `status_conflict`：

| 类型标识 | 中文名称 | 场景 |
|----------|----------|------|
| material | 材料问题 | 缺料、表单解析失败、文件上传问题 |
| permission | 权限问题 | 用户不存在、角色无权限 |
| timeout | 时限问题 | 截止时间逾期、处理超时 |
| status_conflict | 状态冲突 | 状态不兼容、重复工单、格式错误 |

## API 接口

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | /api/login | 登录 |
| GET | /api/me | 获取当前用户信息 |
| GET | /api/orders | 获取工单列表 |
| POST | /api/orders | 创建返修工单 |
| GET | /api/orders/:id | 获取工单详情 |
| PUT | /api/orders/:id/dispatch | 师傅调度指派（支持二次派工） |
| PUT | /api/orders/:id/review | 服务经理复核 |
| PUT | /api/orders/:id/return | 退回补正 |
| POST | /api/orders/:id/attachment | 上传附件 |
| POST | /api/import | 批量导入 |
| GET | /api/import/:batch_id | 查询导入结果 |
| GET | /api/import/batches | 查询导入批次列表 |
| GET | /api/audit | 审计记录列表 |
| GET | /api/audit/stats | 异常统计 |
| GET | /api/audit/export | 导出审计记录 |

### 统一错误响应格式

所有接口错误响应统一格式：
```json
{
  "error": "具体错误描述",
  "error_type": "material"
}
```
`error_type` 字段始终为上述4种归一化类型之一，前端可直接用于异常分类展示。
