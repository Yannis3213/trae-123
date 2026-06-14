# 汽车4S店 - 月底集中处理备件订单系统

基于 TanStack Start + Rust Axum + SQLite 的汽车4S店月底集中处理备件订单系统。

## 端口配置（唯一来源）

> **端口契约彻底收口**：前后端所有端口配置的唯一真实来源是仓库根目录下的 [ports-config.json](file:///Users/kuzhiluoya/Desktop/zqzl/yannis3213/trae-123-10/ports-config.json)。修改端口只需修改这一个文件，全栈自动同步。

### 派生关系

```
ports-config.json
├── 前端 vite.config.ts → server.port, define 注入环境变量
│   ├── config.ts → BACKEND_URL, FRONTEND_URL
│   │   ├── api.ts → API 请求地址
│   │   ├── auth.tsx → 登录/角色切换请求
│   │   └── OrderDetail.tsx → 附件下载链接
│   └── package.json → vite dev 命令（端口从 vite.config.ts 派生）
└── 后端 src/config.rs → 编译时 include_str! 嵌入 JSON
    ├── main.rs → 监听地址 bind_addr(), CORS 白名单 cors_origin
    └── db.rs → 保存配置版本和端口映射审计记录
```

### 当前生效端口（从 ports-config.json 读取）：

| 服务 | 端口 | 说明 |
|------|------|------|
| 前端 | `ports.frontend.port` | `http://localhost:前端端口` |
| 后端 | `ports.backend.port` | `http://localhost:后端端口`（监听 `0.0.0.0:后端端口`） |

### 端口映射规则（当 81010 无法作为真实 TCP 端口时）

**TCP 端口最大值为 65535**。当请求端口超出此范围时，系统遵循以下映射规则：

1. **规则定义**：在 `ports-config.json` 中声明 `originalRequestedPort` 和 `portMappingNote` 字段
2. **映射逻辑**：
   - 若 `originalRequestedPort > 65535`，自动映射到 `port` 字段的值
   - 后端启动时会打印端口映射日志
   - SQLite `port_mapping_audit` 表记录每次启动的端口映射审计
3. **示例**：原请求端口 81010 → 映射为 8101（取后四位有效位）

> **审计可追溯**：每次后端启动，`port_mapping_audit` 表都会插入一条记录，包含 config_version、original_port、mapped_port、mapping_reason 等字段，便于追溯端口变更历史。

## 快速启动

### 1. 启动后端

```bash
cd backend
cargo run
```

后端启动后：
- 监听 `ports.backend_url() → 从配置派生
- 自动创建 `./data/spare_parts.db`（SQLite 数据库）
- 自动建表（首次启动）
- **自动保存配置版本和端口映射审计记录（`system_config` 和 `port_mapping_audit` 表）
- 自动插入演示账号（首次启动）
- 启动日志打印完整端口配置信息

### 2. 启动前端

```bash
cd frontend
npm install
npm run dev
```

前端启动后访问 `ports.frontend_url()` → 从配置派生

## SQLite 初始化

数据库在首次启动后端时自动初始化，包含以下表：

| 表名 | 说明 |
|------|------|
| `users` | 用户表（含演示账号） |
| **system_config** | 系统配置表（保存端口配置版本、前后端端口、CORS 来源等） |
| **port_mapping_audit** | 端口映射审计表（每次启动插入记录） |
| `spare_part_orders` | 备件订单主表 |
| `order_attachments` | 订单附件 |
| `order_processing_records` | 处理记录 |
| `audit_logs` | 审计日志 |
| `exception_reasons` | 异常原因 |

### system_config 表（新增）

保存配置版本和端口相关的键值对：
- `config_version`: 配置文件版本号
- `backend_port`, `frontend_port`: 前后端端口
- `backend_host`, `frontend_host`: 主机地址
- `cors_origin`: CORS 白名单
- `port_mapping_note`: 端口映射说明

### port_mapping_audit 表（新增）

每次后端启动插入一条审计记录：
- `config_version`: 配置版本
- `original_port`: 原请求端口
- `mapped_port`: 映射后端口
- `mapping_reason`: 映射原因
- `frontend_port`, `backend_port`: 当前生效端口
- `cors_origin`: CORS 白名单
- `created_at`: 记录时间

如需重置数据库，删除 `backend/data/spare_parts.db` 后重启后端即可。

## 演示账号

| 用户名 | 密码 | 角色 | 姓名 |
|--------|------|------|------|
| `guwen1` | `123456` | 服务顾问 | 张顾问 |
| `jishi1` | `123456` | 维修技师 | 李技师 |
| `jingli1` | `123456` | 售后经理 | 王经理 |

登录后可通过右上角角色切换器在不同角色间切换（演示功能）。

## 角色与权限

| 角色 | 可执行操作 | 状态标签 |
|------|-----------|---------|
| 服务顾问 | 新建备件订单 | - |
| 维修技师 | 接单派发、提交处理、退回 | 待派发 → 处理中 |
| 售后经理 | 确认关闭、退回 | 处理中 → 已关闭 |

页面标签仅出现三种状态：**待派发**、**处理中**、**已关闭**

## 主流程模块

1. **备件订购** - 服务顾问创建订单后的初始模块
2. **到货验收** - 维修技师接单派发后进入的模块
3. **领料核销** - 维修技师处理完毕、售后经理确认时的模块

## 四类备件订单样例

### 1. 正常流转

- 服务顾问创建订单 → 维修技师接单派发 → 维修技师提交处理 → 售后经理确认关闭
- 状态：待派发 → 处理中 → 已关闭
- 完整流程无异常

### 2. 缺材料

- 服务顾问创建订单 → 维修技师接单派发 → 发现缺少备件 → 退回
- 退回时填写缺料原因，订单类型自动标记为「退回」
- 状态：待派发 → 处理中 → 待派发（退回）
- 异常原因记录：reason_type=退回，含缺料详情

### 3. 超时或逾期

- 服务顾问创建订单时设置截止日期
- 到期预警页面分三组：正常（绿色）、临期（黄色，3天内）、逾期（红色）
- 逾期订单可点击「补正动作」跳转详情进行操作
- 订单类型可标记为「逾期」

### 4. 退回补正 / 状态冲突

- 维修技师或售后经理退回订单，必须填写退回原因
- 退回后订单回到待派发状态，交回服务顾问
- 尝试在错误状态操作会被拦截（如对已关闭订单执行派发）
- 前后端错误信息一致，如：
  - "状态冲突：当前状态为已关闭，无法执行派发操作"
  - "版本冲突：数据已被他人修改"
  - "越权操作"
  - "当前角色无权执行此操作"
  - "退回原因不能为空"

## API 接口

所有接口 Base URL 从 `ports.backend_url()` 派生。

### 认证
- `POST /api/auth/login` - 登录
- `POST /api/auth/switch-role` - 角色切换（传入 `{role:"服务顾问"|"维修技师"|"售后经理"}`，返回新 token 和用户信息）
- `GET /api/auth/me` - 当前用户信息

### 备件订单
- `POST /api/orders` - 创建订单（服务顾问）
- `GET /api/orders` - 列表查询（带筛选、分页、角色权限）
- `GET /api/orders/{id}` - 订单详情（含处理记录/审计日志/附件/异常原因）
- `PUT /api/orders/{id}/dispatch` - 接单派发（待派发→处理中，维修技师）
- `PUT /api/orders/{id}/process` - 提交处理（维修技师）
- `PUT /api/orders/{id}/confirm` - 确认关闭（处理中→已关闭，售后经理）
- `PUT /api/orders/{id}/return` - 退回订单（带异常原因记录）
- `POST /api/orders/batch` - 批量操作（逐条返回成功/失败原因）
- `GET /api/orders/{id}/audit-trail` - 审计轨迹
- `GET /api/orders/export` - CSV 导出（当前筛选结果，标注数据时间）
- `GET /api/orders/overdue-alerts` - 到期预警分组（正常/临期/逾期）

### 附件
- `POST /api/orders/{id}/attachments` - 上传附件
- `GET /api/orders/{id}/attachments` - 附件列表
- `GET /api/attachments/{id}/download` - 下载附件

### 统计
- `GET /api/stats/overview` - 统计概览

## 安全校验

后端对以下情况做严格校验：

| 校验项 | 错误码 | 错误信息 |
|--------|--------|---------|
| 未登录 | UNAUTHORIZED | 未登录或登录已过期 |
| 角色越权 | FORBIDDEN | 当前角色无权执行此操作 / 越权操作：您不是当前处理人 |
| 重复提交 | CONFLICT | 版本冲突：数据已被他人修改 |
| 状态冲突 | CONFLICT | 状态冲突：当前状态为X，无法执行Y操作 |
| 必填证据缺失 | VALIDATION | 到货验收证据不能为空 / 领料核销证据不能为空 / 退回原因不能为空 |
| 逾期批量拦截 | VALIDATION | 逾期拦截：备件订单已超截止日期，请到详情页补正后再处理 |
| 订单不存在 | NOT_FOUND | 备件订单不存在 |

### 状态变更必填证据规则

| 操作 | 必填证据字段 | 说明 |
|------|-------------|------|
| 派发(dispatch) | `arrival_status`, `acceptance_result` | 到货验收证据 |
| 处理(process) | `picking_detail`（到货验收模块）/ `order_remark`（备件订购模块） | 处理证据 |
| 确认关闭(confirm) | `picking_status`, `picking_detail` | 领料核销证据 |
| 退回(return) | `return_reason` | 退回原因 |

## 审计日志

每次状态变更自动记录：

- 操作人 ID 和角色
- 前后状态变化
- 版本号变化
- 失败原因（如有）

## 导出

- 导出按钮输出当前筛选结果的 CSV 文件
- CSV 末尾标注导出时间（数据时间）
- 后端导出接口响应头包含 `X-Data-Timestamp`

## 技术栈

| 层 | 技术 |
|----|------|
| 前端 | TanStack Start + React + TypeScript + TailwindCSS |
| 后端 | Rust + Axum + rusqlite |
| 数据库 | SQLite（本地文件） |
| 认证 | Bearer Token（内存存储） |
| 配置 | 端口唯一来源：[ports-config.json](file:///Users/kuzhiluoya/Desktop/zqzl/yannis3213/trae-123-10/ports-config.json) |
