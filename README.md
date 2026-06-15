# 二手车交易平台-批量导入后校验过户申请系统

## 项目简介

本系统是针对二手车交易平台设计的过户申请校验系统，实现批量导入后的过户申请全流程管理。系统包含**过户资料**、**材料补正**、**办结回写**三个业务模块，严格按照岗位角色流转，确保数据完整性和操作合规性。

## 技术栈

| 层级 | 技术栈 | 版本 |
|------|--------|------|
| 前端 | Lit + Vite | Lit 3.1.2, Vite 5.0.0 |
| 后端 | Python + FastAPI | FastAPI 0.109.0, Python 3.9+ |
| 数据库 | SQLite | 本地文件 |
| 认证 | JWT (HS256) | python-jose 3.3.0 |
| ORM | SQLAlchemy | 2.0.25 |

---

## 端口配置（重要！）

**所有配置统一使用以下端口，禁止修改或写死其他端口：**

| 服务 | 端口 | 配置位置 |
|------|------|----------|
| 前端 | **3010** | `frontend/package.json` (dev/preview scripts), `frontend/vite.config.js` (server.port) |
| 后端 | **8010** | `backend/main.py` (BACKEND_PORT, uvicorn run), CORS 白名单 |
| 前端代理 | /api → 8010 | `frontend/vite.config.js` (proxy) |
| CORS 白名单 | http://localhost:3010, http://127.0.0.1:3010 | `backend/main.py` |

---

## 快速启动

### 1. 安装依赖

```bash
# 后端依赖
cd backend
pip install -r requirements.txt

# 前端依赖
cd ../frontend
npm install
```

### 2. SQLite 数据库初始化

```bash
cd backend
python init_db.py
```

**初始化说明：**
- 自动创建 `used_car_transfer.db` 数据库文件
- 创建 7 张数据表：`users`, `transfer_applications`, `attachments`, `processing_records`, `audit_notes`, `exception_records`, `import_batches`
- 插入演示账号和 6 条过户申请样例数据
- 每次运行 `init_db.py` 会先删除旧数据库再重建（仅用于开发环境）

### 3. 启动服务

```bash
# 启动后端服务 (端口 8010)
cd backend
python -m uvicorn main:app --host 0.0.0.0 --port 8010 --reload

# 启动前端服务 (端口 3010)
cd ../frontend
npm run dev
```

### 4. 访问系统

打开浏览器访问：`http://localhost:3010`

---

## 演示账号

系统预置 4 个角色账号，密码均为 `角色名+123`：

| 用户名 | 角色 | 密码 | 权限说明 |
|--------|------|------|----------|
| `admin` | 系统管理员 | `admin123` | 全部权限，可查看所有模块、派发任务、批量处理 |
| `consultant` | 车源顾问 | `consult123` | 仅可操作「过户资料」模块，提交过户资料 |
| `appraiser` | 评估师 | `appraise123` | 仅可操作「材料补正」模块，提交材料补正 |
| `manager` | 门店经理 | `manage123` | 仅可操作「办结回写」模块，办结归档 |

---

## 业务流程

### 状态流转

```
待派发 → 处理中 → 已关闭
   ↓         ↓
可派发    可退回补正
```

### 岗位流转（严格顺序，不可跳过）

| 步骤 | 模块 | 角色 | 操作 | 状态变化 |
|------|------|------|------|----------|
| 1 | 任务派发 | 门店经理/Admin | 指派处理人 | 待派发 → 处理中 |
| 2 | 过户资料 | 车源顾问 | 提交过户资料证据 | 标记 `has_transfer_documents=True` |
| 3 | 材料补正 | 评估师 | 提交材料补正证据 | 标记 `has_material_correction=True` |
| 4 | 办结回写 | 门店经理 | 提交办结回写证据 | 标记 `has_completion_writeback=True`，状态 → 已关闭 |

### 角色边界控制

- ❌ **评估师不能替门店经理归档**：`validate_transfer_flow()` 校验角色与模块匹配
- ❌ **车源顾问不能跳处理环节**：必须按过户资料 → 材料补正 → 办结回写顺序提交
- ❌ **办结回写缺记录不能放行**：`validate_completion_requirements()` 强制校验三模块齐全

---

## 四类异常样例

系统预置 6 条过户申请，覆盖所有测试场景：

### 样例 1：待派发（申请号：TF2025060001）

```
状态：待派发
三模块：全部待提交
测试：派发给 consultant → 过户资料 → 材料补正 → 办结回写 → 已关闭
```

### 样例 2：缺材料异常（申请号：TF2025060002）

```
状态：处理中
处理人：appraiser (评估师)
三模块：✓过户资料已完成，材料补正待提交，办结回写待提交
测试：尝试直接办结回写 → 拦截："办结回写缺记录，不能放行: 缺少 材料补正, 办结回写"
```

### 样例 3：材料补正完成待办结（申请号：TF2025060003）

```
状态：处理中
处理人：appraiser (评估师)
三模块：✓过户资料已完成，✓材料补正已完成，办结回写待提交
测试路径：派发给 manager → 办结回写 → 已关闭
```

### 样例 4：已完成（申请号：TF2025060004）

```
状态：已关闭
处理人：manager (门店经理)
三模块：✓过户资料已完成，✓材料补正已完成，✓办结回写已完成
测试：验证已关闭状态不能再操作
```

### 样例 5：超时/逾期异常（申请号：TF2025060005）

```
状态：处理中
处理人：consultant (车源顾问)
三模块：过户资料待提交，材料补正待提交，办结回写待提交
异常原因：缺少购车发票原件
标记：is_overdue = True（已逾期2天）
测试：列表筛选「逾期」可过滤此记录，异常记录显示材料缺失和超时预警
```

### 样例 6：退回补正/状态冲突（申请号：TF2025060006）

```
状态：处理中
处理人：appraiser (评估师)
三模块：✓过户资料已完成，材料补正待提交
异常原因：车架号拓印模糊需补正
测试场景：
  1. 用 consultant 账号尝试提交材料补正 → 拦截："角色越权，车源顾问 不能在「材料补正」模块操作"
  2. 用 appraiser 账号重复提交 → 拦截："重复提交: 5分钟内已执行过相同操作"
  3. 修改 version 为旧值提交 → 拦截："版本冲突: 当前版本为 v1，提交版本为 v0，请刷新后重试"
```

---

## 后端校验规则

所有提交接口都会经过 `ApplicationValidator` 校验：

| 校验项 | 校验方法 | 错误码 |
|--------|----------|--------|
| 版本冲突 | `validate_version()` | 409 |
| 角色越权 | `validate_role_permission()` | 403 |
| 处理人不匹配 | `validate_handler()` | 403 |
| 状态错误 | `validate_status()` | 409 |
| 缺证据 | `validate_evidence()` | 400 |
| 重复提交 | `validate_duplicate_operation()` | 429 |
| 流程顺序错误 | `validate_transfer_flow()` | 403 |
| 办结前置条件 | `validate_completion_requirements()` | 409 |
| 队列刷新校验 | `validate_queue_refresh()` | 409 |
| 线上线下冲突 | `validate_online_offline_consistency()` | 409 |

---

## 批量处理

### 批量导入（POST `/api/batch/import`）

- 支持 `.xlsx` 和 `.csv` 格式
- 导入后关联 `import_batch_no`、离线台账来源
- 逐条返回成功/失败原因
- 重复回填、线上线下冲突直接拦截

### 批量处理（POST `/api/batch/*`）

- 批量过户资料、批量办结回写
- 按单据给部分成功结果
- 失败可重试（基于 `application_id` 重试）
- 批量审计记录完整（`exception_records` 表）

### 返回格式示例

```json
{
  "total": 3,
  "success_count": 1,
  "fail_count": 2,
  "results": [
    {
      "application_id": 1,
      "application_no": "TF20250001",
      "success": true,
      "message": "过户资料提交成功"
    },
    {
      "application_id": 2,
      "application_no": "TF20250002",
      "success": false,
      "error": "办结回写缺记录，不能放行: 缺少 材料补正, 办结回写"
    },
    {
      "application_id": 3,
      "application_no": "TF20250003",
      "success": false,
      "error": "版本冲突，数据已更新，请刷新后重试"
    }
  ]
}
```

---

## 数据库表结构

| 表名 | 说明 | 关键字段 |
|------|------|----------|
| `users` | 用户表 | id, username, role, hashed_password |
| `transfer_applications` | 过户申请表 | id, application_no, status, version, handler_id, has_transfer_documents, has_material_correction, has_completion_writeback, is_overdue, import_batch_no |
| `attachments` | 附件表 | id, application_id, type, file_path, evidence_no |
| `processing_records` | 处理记录表 | id, application_id, operator_id, action, module, status_before, status_after |
| `audit_notes` | 审计备注表 | id, application_id, operator_id, note_type, content |
| `exception_records` | 异常原因表 | id, application_id, exception_type, reason, resolved, operator_id |
| `import_batches` | 导入批次表 | id, batch_no, source, total_count, success_count, fail_count |

---

## 前端功能

- ✅ 角色切换（登录时选择不同账号）
- ✅ 列表筛选（状态、处理人、逾期、缺材料、搜索）
- ✅ 进入详情办理（Tab 切换三模块、处理记录、审计备注、异常记录）
- ✅ 批量处理（批量派发、批量过户资料、批量办结回写）
- ✅ 批量结果逐条显示成功/失败原因
- ✅ 队列刷新（刷新前列表、详情、统计自动对齐）

---

## API 接口列表

### 认证接口
- `POST /api/auth/login` - 登录获取 Token
- `GET /api/auth/me` - 获取当前用户信息

### 过户申请接口
- `GET /api/applications` - 获取过户申请列表（支持筛选）
- `POST /api/applications` - 创建过户申请
- `GET /api/applications/{id}` - 获取过户申请详情
- `POST /api/applications/{id}/assign` - 派发任务
- `POST /api/applications/{id}/return` - 退回补正

### 业务模块接口
- `POST /api/modules/transfer-documents` - 提交过户资料（车源顾问）
- `POST /api/modules/material-correction` - 提交材料补正（评估师）
- `POST /api/modules/completion-writeback` - 提交办结回写（门店经理）

### 批量接口
- `POST /api/batch/import` - 批量导入过户申请
- `POST /api/batch/transfer-documents` - 批量提交过户资料
- `POST /api/batch/completion-writeback` - 批量提交办结回写

### 队列与统计
- `GET /api/queue/refresh` - 刷新队列（前置校验）
- `GET /api/statistics` - 获取统计数据

### 记录查询
- `GET /api/applications/{id}/processing-records` - 处理记录
- `GET /api/applications/{id}/audit-notes` - 审计备注
- `GET /api/applications/{id}/exception-records` - 异常原因

---

## 注意事项

1. **端口一致性**：前端请求地址、后端监听端口、CORS 白名单、README 启动命令均使用 `3010`（前端）和 `8010`（后端）
2. **乐观锁**：所有更新操作携带 `version` 字段，旧版本提交被拦截
3. **办结前置校验**：`has_transfer_documents`、`has_material_correction`、`has_completion_writeback` 必须全部为 `True` 才能关闭
4. **审计追踪**：所有操作均记录在 `processing_records` 表，异常记录在 `exception_records` 表
5. **防重复提交**：5 分钟内相同申请、相同模块、相同操作不允许重复提交
