# 餐饮连锁总部 - 月底集中处理巡检整改单系统

## 项目概述

本系统围绕餐饮连锁总部的月底集中处理巡检整改单业务，将**巡检整改单登记、过程核验、复核归档**三段证据落地为完整的工作流系统。主工作区按三个阶段组织，状态、证据和异常原因在各区域同步更新。

### 核心流程

| 阶段 | 说明 | 负责角色 |
|------|------|----------|
| 巡检整改单登记 | 门店店长录入巡检问题、整改措施、上传证据 | 门店店长 |
| 过程核验 | 品控专员核对整改过程和证据的真实性、完整性 | 品控专员 |
| 复核归档 | 营运经理确认最终结果，归档销项 | 营运经理 |

### 状态流转

```
待提交(draft) → 已提交(submitted) → 已核验(verified) → 已归档(archived)
     ↑                                            ↓
     └──────── 已退回(rejected) ←────────────────┘
                    ↓
              重新提交(resubmitted) → 已提交(submitted) → ...
```

## 技术栈

- **前端**: Solid.js + Vite（端口 3010）
- **后端**: Rust + Rocket + SQLite（端口 8010）
- **数据库**: SQLite（项目内本地文件 `backend/data/requisitions.db`）
- **CORS**: 后端白名单 `http://localhost:3010`

## 快速启动

### 1. 启动后端

```bash
cd backend
cargo run
```

后端将在 `http://localhost:8010` 启动，首次运行自动初始化 SQLite 数据库和种子数据。

### 2. 启动前端

```bash
cd frontend
npm install
npm run dev
```

前端将在 `http://localhost:3010` 启动，API 请求通过 Vite 代理转发到后端。

## SQLite 种子数据

系统首次启动时自动执行种子数据初始化，包含：

### 演示账号

| 用户名 | 密码 | 角色 | 姓名 | 门店 |
|--------|------|------|------|------|
| `store_manager` | `123456` | 门店店长 | 张店长 | 朝阳旗舰店 |
| `store_manager2` | `123456` | 门店店长 | 李店长 | 海淀万达店 |
| `qc_specialist` | `123456` | 品控专员 | 王品控 | - |
| `ops_manager` | `123456` | 营运经理 | 赵营运经理 | - |

### 四类演示数据

| 编号 | 标题 | 门店 | 优先级 | 状态 | 阶段 | 到期状态 |
|------|------|------|--------|------|------|----------|
| r001 | 后厨卫生巡检整改 | 朝阳旗舰店 | 高 | 待提交 | 登记 | 正常 |
| r002 | 食品安全存储巡检整改 | 朝阳旗舰店 | 高 | 已提交 | 核验 | 临期 |
| r003 | 前厅服务标准巡检整改 | 海淀万达店 | 中 | 已退回 | 登记 | 逾期 |
| r004 | 消防安全设备巡检整改 | 海淀万达店 | 紧急 | 已核验 | 归档 | 正常 |

### 补正入口

- **API 补正**: `POST http://localhost:8010/api/seed/reset` — 重置种子数据到初始状态
- **前端补正**: 点击列表页「重置演示数据」按钮
- **手动补正**: 删除 `backend/data/requisitions.db` 文件后重启后端

## API 说明

### 统一返回格式

所有接口统一返回以下 JSON 格式：

```json
{
  "ok": "成功时返回业务数据",
  "err": "失败时返回错误信息",
  "err_code": "错误码（可选）"
}
```

- 成功响应：`ok` 字段存在，`err` 和 `err_code` 为 `null`
- 失败响应：`err` 和 `err_code` 字段存在，`ok` 为 `null`
- 前端通过检查 `result.err` 是否存在来判断请求是否成功

### 错误码表

| 错误码 | 说明 | 场景 |
|--------|------|------|
| `MISSING_EVIDENCE` | 缺证据 | 提交时整改证据为空 |
| `UNAUTHORIZED` | 越权 | 当前角色无权执行此操作 |
| `VERSION_CONFLICT` | 旧版本冲突 | 提交的 version 与数据库中不一致 |
| `STATUS_CONFLICT` | 状态冲突 | 当前单据状态不允许此操作 |
| `NOT_FOUND` | 资源不存在 | 整改单 ID 不存在 |
| `INVALID_INPUT` | 参数错误 | 请求参数校验失败 |

### 接口列表

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/auth/login` | 登录 |
| GET | `/api/users` | 获取用户列表 |
| GET | `/api/requisitions` | 整改单列表（支持筛选） |
| GET | `/api/requisitions/:id` | 整改单详情 |
| POST | `/api/requisitions` | 创建整改单 |
| PUT | `/api/requisitions/:id` | 更新整改单（需带 version） |
| POST | `/api/requisitions/:id/action` | 状态变更（需带 version） |
| POST | `/api/requisitions/batch` | 批量操作（逐单携带 id+version，逐单返回结果） |
| GET | `/api/requisitions/:id/logs` | 操作记录（含 version 和 err_code） |
| GET | `/api/requisitions/stats` | 统计数据 |
| POST | `/api/seed/reset` | 重置种子数据 |

### 乐观锁机制（version 字段）

所有编辑和状态流转接口使用 `version` 字段实现乐观锁，防止并发修改冲突：

1. 前端获取详情时记录当前 `version` 值
2. 提交更新或状态变更时携带 `version` 字段
3. 后端检查提交的 `version` 是否与数据库中一致
4. 不一致则返回 `VERSION_CONFLICT` 错误，提示用户刷新后重试

### 筛选参数

`GET /api/requisitions` 支持以下查询参数：

- `status` — 状态筛选（draft / submitted / verified / archived / rejected / pending_submit / resubmit）
- `stage` — 阶段筛选（registration / verification / archive）
- `responsible_person` — 责任人
- `priority` — 优先级（critical / high / medium / low）
- `deadline_from` / `deadline_to` — 截止时间范围
- `store_name` — 门店名称
- `keyword` — 关键词搜索（标题/类别）

### 批量操作入参格式

`POST /api/requisitions/batch` 请求体格式：

```json
{
  "items": [
    { "id": "r001", "version": 1 },
    { "id": "r002", "version": 2 }
  ],
  "action": "submit",
  "operator_id": "u001",
  "operator_name": "张店长",
  "operator_role": "store_manager"
}
```

- `items`：逐单携带 `id` + `version`，用于乐观锁冲突检测
- 后端逐单处理，先检查 `VERSION_CONFLICT`，再检查缺证据、越权、状态冲突
- 每张单据的成功/失败结果独立返回，失败时附带 `reason` 和 `err_code`

### 本地持久化契约

- SQLite 数据库文件：`backend/data/requisitions.db`
- 服务启动时使用 `CREATE TABLE IF NOT EXISTS` 确保表结构存在，**不删除已有数据**
- 种子数据仅在空库（users 表为空）时自动填充，已有数据的库不会覆盖
- 补正入口 `POST /api/seed/reset` 先清空全部数据再重新填充种子数据
- 手动重置：删除 `backend/data/requisitions.db` 文件后重启后端

### 操作记录结构

每条操作记录包含完整的审计信息：

| 字段 | 类型 | 说明 |
|------|------|------|
| `id` | string | 日志 ID |
| `requisition_id` | string | 整改单 ID |
| `action` | string | 操作类型（create/submit/verify/review/reject） |
| `operator` | string | 操作人姓名 |
| `operator_role` | string | 操作人角色 |
| `detail` | string | 操作详情 |
| `version` | number | 操作时的单据版本 |
| `err_code` | string | 错误码（失败时记录） |
| `created_at` | string | 操作时间 |

## 业务规则

### 角色权限

| 操作 | 门店店长 | 品控专员 | 营运经理 |
|------|----------|----------|----------|
| 创建整改单 | ✅ | - | - |
| 编辑/提交 | ✅ | - | - |
| 核验通过 | - | ✅ | - |
| 退回（核验阶段） | - | ✅ | - |
| 复核归档 | - | - | ✅ |
| 退回（复核阶段） | - | - | ✅ |

### 批量操作失败原因

批量操作逐单处理，失败原因包含：

- **缺证据**: 整改单未上传整改证据
- **越权**: 当前角色无权执行此操作
- **状态冲突**: 当前单据状态不允许此操作
- **旧版本**: 单据版本号已被其他操作更新

### 到期预警

| 状态 | 条件 | 标签颜色 |
|------|------|----------|
| 正常 | 截止时间 > 3天 | 绿色 |
| 临期 | 截止时间 ≤ 3天 | 黄色 |
| 逾期 | 截止时间已过 | 红色 |

逾期和临期节点超时责任落实到整改单责任人。

## 端口与 CORS 配置

| 服务 | 端口 | 说明 |
|------|------|------|
| 前端 | 3010 | Vite dev server |
| 后端 | 8010 | Rocket server |

- 后端 CORS 允许来源: `http://localhost:3010`
- 前端 Vite 代理: `/api` → `http://localhost:8010`
