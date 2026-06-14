# 制造工厂-月底集中处理设备点检单系统

基于 **Lit + Vite + Rust + Poem + SQLite** 构建的全栈设备点检单管理系统，专门针对月底集中处理设备点检单场景设计。

## 系统架构

```
┌─────────────────────────────────────────────────────────┐
│ 前端 (Lit + Vite)                                       │
│ 端口: 3007                                              │
│  - 登录页 / 角色切换                                    │
│  - 设备点检单列表 (筛选/排序/分页)                      │
│  - 详情页 (附件/处理结果/退回原因/审计轨迹)              │
│  - 批量处理 (逐条结果展示)                              │
│  - 到期预警 (正常/临期/逾期)                            │
└──────────────────────────┬──────────────────────────────┘
                           │ HTTP (REST + JSON)
                           ▼
┌─────────────────────────────────────────────────────────┐
│ 后端 (Rust + Poem)                                      │
│ 端口: 8007                                              │
│  - JWT 认证 + 权限校验                                  │
│  - 状态机流转 (待派发→处理中→已关闭)                    │
│  - 乐观锁版本控制                                      │
│  - 批量处理逐条校验                                     │
│  - 异常日志记录                                         │
└──────────────────────────┬──────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────┐
│ 数据库 (SQLite)                                         │
│  - users (用户表)                                       │
│  - inspection_orders (设备点检单表)                     │
│  - attachments (附件表)                                 │
│  - processing_records (处理记录表)                      │
│  - audit_remarks (审计备注表)                           │
│  - abnormal_logs (异常日志表)                           │
└─────────────────────────────────────────────────────────┘
```

## 端口配置

- **前端端口**: 3007
- **后端端口**: 8007
- **CORS 白名单**: http://localhost:3007, http://127.0.0.1:3007

> 所有端口配置统一，前端请求地址、后端监听端口、CORS 白名单均使用这组端口。

## 快速开始

### 前置依赖

- Rust 1.70+ (https://rustup.rs/)
- Node.js 18+ (https://nodejs.org/)
- SQLite 3 (系统自带)

### 1. 后端启动

```bash
cd backend

# 安装依赖并构建
cargo build --release

# 初始化数据库 + 启动服务
cargo run --release
```

启动后:
- API 服务: http://localhost:8007
- Swagger 文档: http://localhost:8007/swagger
- OpenAPI 规范: http://localhost:8007/openapi.json

### 2. 前端启动

```bash
cd frontend

# 安装依赖
npm install

# 启动开发服务器
npm run dev
```

启动后:
- 前端应用: http://localhost:3007

### 3. SQLite 初始化说明

首次启动后端时会自动执行初始化：

1. 自动创建 `equipment_inspection.db` 数据库文件
2. 执行 `backend/sql/init.sql` 脚本创建所有数据表
3. 自动插入演示账号和四类演示单据
4. 插入异常日志示例数据

如需重新初始化：

```bash
cd backend
rm equipment_inspection.db
cargo run --release
```

## 演示账号

所有账号密码均为：**test123**

| 用户名 | 角色 | 姓名 | 权限 |
|--------|------|------|------|
| planner | 生产计划员 | 张三（生产计划员） | 创建、派发、退回 |
| foreman | 车间主任 | 李四（车间主任） | 处理、退回补正 |
| manager | 厂务经理 | 王五（厂务经理） | 复核、关闭 |

## 四类演示单据

系统预置了4条典型设备点检单，覆盖各种业务场景：

| 单号 | 类型 | 状态 | 优先级 | 截止时间 | 说明 |
|------|------|------|--------|----------|------|
| INSP-2026-0601 | 设备点检 | 待派发 | 高 | +3天 | 正常流转测试 |
| INSP-2026-0602 | 故障报修 | 处理中 | 高 | +1天 | 临期、带异常标签、需证据 |
| INSP-2026-0603 | 设备点检 | 已关闭 | 中 | -5天 | 已完成完整流程 |
| INSP-2026-0604 | 维修验收 | 待派发 | 低 | -2天 | 逾期、缺材料、缺证据 |

## 异常入口

### 1. 前端触发

- 登录页直接点击角色按钮快速切换
- 列表页"到期状态"筛选可查看逾期/临期单据
- 详情页异常日志标签页查看所有异常记录
- 批量处理时逾期单据会被自动拦截

### 2. API 直接调用

```bash
# 批量处理请求体契约
POST /api/orders/batch-process
{
  "actions": [
    {
      "order_id": 1,
      "current_version": 1,
      "action": "dispatch",
      "correction_reason": "批量派发补正原因",
      "result": "处理结果",
      "return_reason": "退回原因",
      "audit_remark": "审计备注",
      "has_evidence": true,
      "evidence_note": "异常原因说明"
    }
  ]
}

# 返回格式
{
  "total": 1,
  "success_count": 1,
  "failure_count": 0,
  "results": [
    {
      "order_id": 1,
      "order_no": "INSP-2026-0601",
      "success": true,
      "message": "处理成功",
      "error_code": null
    }
  ]
}

# 越权测试 (用车间主任账号去派发)
curl -X POST http://localhost:8007/api/orders/process \
  -H "Authorization: Bearer <foreman-token>" \
  -H "Content-Type: application/json" \
  -d '{"order_id":1,"current_version":1,"action":"dispatch","correction_reason":"test"}'

# 重复提交测试 (提交相同版本号两次)
curl -X POST http://localhost:8007/api/orders/process \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"order_id":1,"current_version":1,"action":"dispatch","correction_reason":"test"}'

# 状态冲突测试 (已关闭单据尝试处理)
curl -X POST http://localhost:8007/api/orders/process \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"order_id":3,"current_version":4,"action":"process","result":"test"}'

# 旧版本提交测试 (用历史版本号提交)
curl -X POST http://localhost:8007/api/orders/process \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"order_id":2,"current_version":1,"action":"process","result":"test"}'

# 缺证据请求测试 (需证据但未提供)
curl -X POST http://localhost:8007/api/orders/process \
  -H "Authorization: Bearer <foreman-token>" \
  -H "Content-Type: application/json" \
  -d '{"order_id":2,"current_version":2,"action":"process","result":"test","has_evidence":false}'
```

## 穿透测试场景

### 场景 1: 正常流转 (INSP-2026-0601)

1. 登录 `planner` 账号
2. 查看 INSP-2026-0601 详情
3. 点击「派发」，填写补正原因
4. 切换到 `foreman` 账号
5. 查看同一单据，点击「处理完成」，填写处理结果
6. 切换到 `manager` 账号
7. 点击「复核通过」，填写审计备注
8. 验证状态变为「已关闭」

### 场景 2: 缺材料 (INSP-2026-0602)

1. 登录 `foreman` 账号
2. 查看 INSP-2026-0602 详情
3. 点击「退回补正」，填写退回原因
4. 切换到 `planner` 账号
5. 查看退回的单据，点击「派发」填写补正原因
6. 再次切换到 `foreman`，处理时勾选「已提供证据」
7. 验证状态流转和审计轨迹

### 场景 3: 逾期处理 (INSP-2026-0604)

1. 登录 `planner` 账号
2. 列表页勾选 INSP-2026-0604 尝试批量派发
3. 验证批量处理中该单据被拦截，提示"逾期单据不允许批量推进"
4. 进入详情页单独处理，填写补正原因和异常原因
5. 验证异常日志中新增「逾期处理」记录
6. 验证责任人字段显示在节点信息中

### 场景 4: 状态冲突 / 版本冲突

1. 用两个浏览器窗口分别打开详情页
2. 窗口 A 提交处理，版本从 v1 → v2
3. 窗口 B 仍用 v1 版本提交
4. 验证返回「版本冲突」错误
5. 刷新窗口 B，重新获取最新版本后提交
6. 验证「不能退回自己处理的单据」校验

## 后端安全校验

所有处理操作在提交时会依次校验：

1. **角色权限校验** - 检查当前角色是否允许执行该操作
2. **当前处理人校验** - 检查当前用户是否为单据的当前处理人
3. **状态流转校验** - 检查当前状态是否允许执行该操作
4. **版本校验 (乐观锁)** - 检查提交版本是否与当前版本一致
5. **必填字段校验** - 根据操作类型检查必填项
6. **证据校验** - 如需证据则检查 `has_evidence` 字段
7. **上一处理人校验** - 退回操作不能退回自己处理的单据

校验失败返回对应 HTTP 状态码和错误码：

| 错误类型 | HTTP 状态码 | 错误码 |
|----------|-------------|--------|
| 认证失败 | 401 | - |
| 权限不足 | 403 | PERMISSION_DENIED |
| 参数错误 | 400 | VALIDATION_ERROR |
| 缺少证据 | 400 | MISSING_EVIDENCE |
| 资源不存在 | 404 | NOT_FOUND |
| 状态冲突 | 409 | STATUS_CONFLICT |
| 版本冲突 | 409 | VERSION_CONFLICT |
| 业务规则错误 | 400 | BUSINESS_ERROR |

## 业务按钮与身份对应

| 操作 | 生产计划员 | 车间主任 | 厂务经理 |
|------|-----------|----------|----------|
| 创建设备点检单 | ✅ | ❌ | ❌ |
| 派发 | ✅ (待派发/已退回) | ❌ | ❌ |
| 处理完成 | ❌ | ✅ (处理中) | ❌ |
| 退回补正 | ✅ | ✅ | ✅ |
| 复核通过 | ❌ | ❌ | ✅ (处理中) |

## 状态流转图

```
              planner 创建
                     │
                     ▼
          ┌──────────────────┐
          │   待派发         │  planner 可 dispatch / return
          └────────┬─────────┘
                   │  dispatch (planner)
                   ▼
          ┌──────────────────┐
          │   处理中         │  foreman 可 process / return
          └────────┬─────────┘
                   │  process (foreman) → current_handler = manager
                   ▼
          ┌──────────────────┐
          │   处理中(待复核) │  manager 可 review / return
          └────────┬─────────┘
                   │  review (manager)
                   ▼
          ┌──────────────────┐
          │   已关闭         │
          └──────────────────┘

          * 退回操作可将状态从处理中/待派发改为 'returned'
          * 退回后 planner 可再次 dispatch 回到处理中
          * foreman 处理完成后状态仍为 processing，需 manager 复核后才 closed
```

## 核心技术特性

### 前端
- **Lit 3.0** - 轻量级 Web Components 框架
- **Vite 5** - 极速开发构建工具
- **TypeScript** - 类型安全
- **响应式状态管理** - Lit 内置响应式系统
- **组件化设计** - 登录页、列表页、详情页、模态框独立组件

### 后端
- **Poem 3.1** - 高性能 Rust Web 框架
- **poem-openapi 5.1** - 自动生成 OpenAPI 文档
- **SQLx 0.7** - 异步 SQL 工具，编译时校验
- **JWT 认证** - 无状态身份验证
- **自定义 CORS 中间件** - 跨域请求处理
- **乐观锁并发控制** - current_version 版本号机制
- **事务支持** - 所有写操作使用数据库事务，失败自动回滚
- **逐条事务** - 批量处理每条单据独立事务，失败不影响其他

### 数据库
- **SQLite** - 零配置本地数据库
- **表间关系** - 完整的外键约束和级联删除
- **索引优化** - 针对常用查询字段建立索引
- **持久化** - 所有数据刷新后保持一致

## 目录结构

```
.
├── backend/
│   ├── Cargo.toml
│   ├── .env
│   ├── sql/
│   │   └── init.sql          # 数据库初始化脚本
│   └── src/
│       ├── main.rs           # 程序入口
│       ├── config.rs         # 配置管理
│       ├── db.rs             # 数据库初始化
│       ├── models.rs         # 数据模型
│       ├── auth.rs           # JWT 认证
│       ├── errors.rs         # 错误处理
│       ├── services.rs       # 业务逻辑
│       └── handlers.rs       # API 处理器
├── frontend/
│   ├── package.json
│   ├── vite.config.ts        # Vite 配置 (端口 3007)
│   ├── tsconfig.json
│   ├── index.html
│   └── src/
│       ├── main.ts           # 应用入口
│       ├── types.ts          # TypeScript 类型定义
│       ├── api.ts            # API 客户端
│       ├── styles/
│       │   └── global.css    # 全局样式
│       └── components/
│           ├── login-page.ts
│           ├── app-layout.ts
│           ├── order-list.ts
│           ├── order-detail.ts
│           ├── batch-process-modal.ts
│           └── create-order-modal.ts
└── README.md
```

## 常见问题

### Q: 后端启动报错 "DatabaseError"
A: 检查 `backend` 目录下是否有 `sql/init.sql` 文件，确保目录结构正确。

### Q: 前端无法连接后端
A: 确认后端已启动在 8007 端口，检查 Vite 代理配置是否正确。

### Q: 密码验证失败
A: 演示账号密码是 `password123`，数据库中存储的是 bcrypt 哈希值。

### Q: 批量处理时提示"逾期单据不允许批量推进"
A: 这是预期行为，逾期单据需要在详情页单独处理并填写补正原因。

## License

MIT
