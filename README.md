# 水产养殖基地 - 批量导入后校验苗种记录系统

## 项目简介

本系统实现了水产养殖基地苗种记录的全流程管理，包括苗种登记、审核、复核、归档等环节，支持批量导入和批量处理，确保数据完整性和流程合规性。

## 技术栈

| 层级 | 技术 | 版本 |
|------|------|------|
| 前端 | TanStack Start (React Router + Vite) | 1.82.0 |
| 前端 | TypeScript | 5.6.2 |
| 前端 | Tailwind CSS | 3.4.13 |
| 前端 | TanStack Query | 5.59.0 |
| 前端 | Zustand (状态管理) | 4.5.5 |
| 后端 | Rust Rocket (async) | 0.5.1 |
| 后端 | SQLite (rusqlite) | 0.31.0 |
| 认证 | JWT + bcrypt | jsonwebtoken 9.0, bcrypt 0.15 |

## 端口配置

> **重要**：所有配置必须使用以下端口，请勿修改

| 服务 | 端口 | 说明 |
|------|------|------|
| 前端 | 3006 | http://localhost:3006 |
| 后端 | 8006 | http://localhost:8006 |
| API代理 | /api → 8006 | 前端通过代理访问后端 |
| CORS白名单 | http://localhost:3006 | 仅允许前端域名访问 |

## 目录结构

```
├── backend/                 # Rust 后端服务
│   ├── src/
│   │   ├── main.rs         # 应用入口，端口8006
│   │   ├── schema.rs       # 数据库Schema
│   │   ├── db.rs           # 数据库连接管理
│   │   ├── auth.rs         # JWT认证
│   │   ├── error.rs        # 错误处理
│   │   ├── models.rs       # 数据模型
│   │   ├── init_demo_data.rs  # 演示数据初始化
│   │   └── routes/         # API路由
│   │       ├── auth.rs
│   │       ├── seed_records.rs
│   │       ├── attachments.rs
│   │       ├── audit.rs
│   │       └── stats.rs
│   ├── Cargo.toml
│   ├── .env
│   └── seed_records.db     # SQLite数据库文件（初始化后生成）
└── frontend/               # TanStack Start 前端
    ├── src/
    │   ├── routes/         # 文件系统路由
    │   ├── api/            # API客户端和类型
    │   ├── store/          # Zustand状态管理
    │   ├── components/     # 公共组件
    │   ├── client.tsx      # 应用入口
    │   └── routeTree.gen.ts # 路由树
    ├── app.config.ts
    ├── vite.config.ts      # 代理 /api → :8006
    └── package.json
```

## 快速开始

### 1. 环境要求

- Rust >= 1.75
- Node.js >= 18
- npm >= 9

### 2. SQLite 数据库初始化

SQLite 数据库使用项目内本地文件，无需额外安装数据库服务。

#### 初始化方式一：运行初始化脚本（推荐）

```bash
cd backend
cargo run --bin init-demo-data
```

该脚本会：
- ✅ 删除旧的 `seed_records.db` 数据库文件
- ✅ 重新创建所有数据表（带约束）
- ✅ 创建6个演示用户账号
- ✅ 插入7条不同状态的苗种记录（覆盖所有测试场景）
- ✅ 创建1个批量导入批次（含成功和失败记录）
- ✅ 生成模拟附件文件
- ✅ 创建处理记录和审计日志

#### 初始化方式二：启动后端服务自动初始化

后端服务启动时会自动调用 `db::init_db()` 创建数据表结构，但不会插入演示数据。

```bash
cd backend
cargo run --bin seed-record-backend
```

### 3. 启动后端服务

```bash
cd backend
cargo run --bin seed-record-backend
```

服务将在 **http://localhost:8006** 启动

### 4. 启动前端服务

```bash
cd frontend
npm install
npm run dev
```

前端将在 **http://localhost:3006** 启动

### 5. 一键启动（推荐）

打开两个终端，分别执行：

**终端1 - 后端：**
```bash
cd backend && cargo run --bin seed-record-backend
```

**终端2 - 前端：**
```bash
cd frontend && npm install && npm run dev
```

## 演示账号

所有账号密码均为：**`123456`**

| 用户名 | 姓名 | 角色 | 角色标识 | 权限说明 |
|--------|------|------|----------|----------|
| `register1` | 苗种登记员-张三 | 苗种登记员 | REGISTER | 发起/补正苗种记录、上传证据、提交审核、批量导入 |
| `register2` | 苗种登记员-李四 | 苗种登记员 | REGISTER | 同上 |
| `audit1` | 苗种审核主管-王主管 | 苗种审核主管 | AUDIT | 审核苗种记录、通过/退回、查看审计日志 |
| `review1` | 水产养殖基地复核负责人-刘主任 | 基地复核负责人 | REVIEW | 复核归档、查看审计日志、查看塘口管理员和水质工程师记录 |
| `pondadmin1` | 塘口管理员-陈叔 | 塘口管理员 | POND_ADMIN | 上传苗种入塘证据 |
| `watereng1` | 水质工程师-赵工 | 水质工程师 | WATER_ENGINEER | 上传成活观察证据、水质检测 |

## 四类演示数据说明

系统预置7条苗种记录，覆盖四类测试场景：

### 📋 场景一：正常流转（记录5）

- **记录编号**：MZ202406150005
- **状态**：已归档 (ARCHIVED)
- **内容**：鲫鱼苗 7500尾 C01塘
- **证据**：三类证据齐全 ✓
- **流程**：草稿 → 提交审核 → 审核通过 → 待复核 → 复核通过 → 已归档
- **用途**：验证完整的正常业务流程

### ⚠️ 场景二：缺材料（记录6）

- **记录编号**：MZ202406150006
- **状态**：异常 (EXCEPTION)
- **内容**：青鱼苗 3000尾 C02塘
- **证据**：缺成活观察证据 ✗
- **异常原因**：
  1. 缺少成活观察证据 - 需苗种登记员补充
  2. 水质工程师尚未处理 - 需水质工程师先处理
- **用途**：验证缺证据拦截、异常状态处理

### ⏳ 场景三：超时待办（记录4、记录7）

- **记录4**：MZ202406150004，鲤鱼苗 10000尾 B02塘
  - 状态：待复核 (PENDING_REVIEW)
  - 问题：缺批次归档证据
- **记录7**：MZ202406150007，罗非鱼苗 12000尾 D01塘
  - 状态：待复核 (PENDING_REVIEW)
  - 水质工程师已处理
- **用途**：验证基地复核负责人的待办列表、超时提醒

### ❌ 场景四：退回补正 / 状态冲突（记录3）

- **记录编号**：MZ202406150003
- **状态**：审核退回 (REJECTED_AUDIT)
- **内容**：鳙鱼苗 6000尾 B01塘
- **退回原因**：数量与实际不符，请核对后重新提交
- **需补正人**：苗种登记员
- **用途**：验证退回流程、状态冲突检测、版本号校验

### 其他演示数据

- **记录1**：MZ202406150001，草鱼苗 5000尾 A01塘，草稿状态（无证据）
- **记录2**：MZ202406150002，鲢鱼苗 8000尾 A02塘，待审核状态
- **批量导入批次**：IMP202406150001，Excel离线台账导入，4条记录（2成功2失败）

## 角色权限矩阵

| 功能 | 苗种登记员 | 审核主管 | 基地负责人 | 塘口管理员 | 水质工程师 |
|------|-----------|----------|------------|------------|------------|
| 创建苗种记录 | ✅ | ❌ | ❌ | ❌ | ❌ |
| 编辑草稿 | ✅（仅自己） | ❌ | ❌ | ❌ | ❌ |
| 提交审核 | ✅ | ❌ | ❌ | ❌ | ❌ |
| 上传证据 | ✅ | ❌ | ❌ | ✅（入塘） | ✅（成活） |
| 审核通过/退回 | ❌ | ✅ | ❌ | ❌ | ❌ |
| 复核归档 | ❌ | ❌ | ✅ | ❌ | ❌ |
| 查看所有记录 | ✅（仅自己） | ✅ | ✅（全部） | ❌ | ❌ |
| 查看塘口/水质记录 | ❌ | ❌ | ✅ | ✅ | ✅ |
| 批量导入 | ✅ | ❌ | ❌ | ❌ | ❌ |
| 批量处理 | ❌ | ✅ | ✅ | ❌ | ❌ |
| 查看审计日志 | ❌ | ✅ | ✅ | ❌ | ❌ |

## 核心功能

### 1. 列表页
- 按"草稿"、"待审核"、"待复核"、"已归档"、"异常"分组显示
- 支持按状态、塘口号、品种筛选
- 支持批量选择和批量处理
- 显示证据摘要进度条

### 2. 详情页
- 显示记录基本信息
- 三类证据清单（苗种入塘、成活观察、批次归档）
- 处理记录时间线
- 流程校验提示（缺证据、需谁补正）
- 根据当前角色显示对应操作按钮

### 3. 批量导入
- 离线台账管理，显示导入批次号、来源
- 导入明细展示，逐条显示成功/失败原因
- 重复回填、线上线下冲突、覆盖请求自动拦截
- 失败记录支持重试

### 4. 批量处理
- 支持批量审核、批量复核、批量归档
- 部分成功机制，逐条返回处理结果
- 失败原因清晰说明，支持重试
- 完整审计留痕

### 5. 后端防护
- **角色权限校验**：每个接口验证当前用户角色
- **处理人校验**：验证当前用户是否为合法处理人
- **状态校验**：验证操作是否符合状态流转规则
- **版本号校验**：乐观锁防止并发修改冲突
- **证据校验**：提交前验证必填证据是否齐全
- **重复提交拦截**：防止同一记录重复提交
- **状态冲突检测**：状态冲突时保留原值并提示

## 数据库设计

### 核心表结构

| 表名 | 说明 | 关键字段 |
|------|------|----------|
| `users` | 用户表 | id, username, password_hash, name, role |
| `seed_records` | 苗种记录表 | id, record_no, pond_no, species, quantity, status, version |
| `attachments` | 附件表 | id, seed_record_id, evidence_type, file_name, uploaded_by |
| `processing_records` | 处理记录表 | id, seed_record_id, action, from_status, to_status, operator_id |
| `audit_logs` | 审计日志表 | id, user_id, action, resource_type, resource_id, old_value, new_value |
| `exception_reasons` | 异常原因表 | id, seed_record_id, reason_type, description, responsible_role |
| `import_batches` | 导入批次表 | id, batch_no, source, imported_by |
| `import_records` | 导入记录表 | id, batch_id, record_no, status, error_message, conflict_type |

### 状态流转

```
草稿(DRAFT) → 提交审核 → 待审核(PENDING_AUDIT)
                         ↓
              ┌──────────┴──────────┐
              ↓                     ↓
          审核通过              审核退回
              ↓                     ↓
        待复核(PENDING_REVIEW)  审核退回(REJECTED_AUDIT)
              ↓                     ↑
       ┌──────┴──────┐              │
       ↓             ↓              │
    复核通过      复核退回           │
       ↓             ↓              │
  已归档(ARCHIVED)  复核退回(REJECTED_REVIEW)
```

## 测试闭环验证

### ✅ 正常流转测试

1. 登录 `register1` 创建苗种记录
2. 上传三类证据
3. 提交审核 → 状态变为 PENDING_AUDIT
4. 登录 `audit1` 审核通过 → 状态变为 PENDING_REVIEW
5. 登录 `review1` 复核通过 → 状态变为 ARCHIVED

### ❌ 缺材料拦截测试

1. 登录 `register1` 创建记录但不上传证据
2. 点击提交审核 → 系统提示"缺少苗种入塘证据"
3. 上传部分证据后再次提交 → 系统提示具体缺少哪类证据

### ⏳ 超时/逾期测试

1. 查看首页"待办提醒"面板
2. 按角色登录查看分配给自己的待办
3. 逾期记录高亮显示

### 🔄 退回补正测试

1. 登录 `audit1` 审核一条记录，选择退回并填写原因
2. 登录 `register1` 查看退回原因
3. 修改后重新提交

### ⚠️ 状态冲突测试

1. 两个人同时打开同一条记录
2. 第一个人提交成功
3. 第二个人提交时系统提示"版本冲突，请刷新后重试"

### 🛡️ 绕开页面直调接口测试

使用 curl 直接调用接口，验证后端防护：

```bash
# 测试无token访问 - 应返回401
curl http://localhost:8006/api/seed-records

# 测试越权操作 - 用register账号调用审核接口 - 应返回403
curl -X POST http://localhost:8006/api/seed-records/1/approve \
  -H "Authorization: Bearer <register_token>" \
  -H "Content-Type: application/json" \
  -d '{"version":1}'

# 测试状态冲突 - 对DRAFT状态记录直接调用归档接口 - 应返回状态冲突
```

## API 接口列表

### 认证接口
| 方法 | 路径 | 说明 |
|------|------|------|
| POST | /api/auth/login | 登录获取token |
| GET | /api/auth/me | 获取当前用户信息 |

### 苗种记录接口
| 方法 | 路径 | 说明 |
|------|------|------|
| GET | /api/seed-records | 获取记录列表 |
| GET | /api/seed-records/:id | 获取记录详情 |
| POST | /api/seed-records | 创建记录 |
| PUT | /api/seed-records/:id | 更新记录 |
| POST | /api/seed-records/:id/submit | 提交审核 |
| POST | /api/seed-records/:id/approve | 审核通过 |
| POST | /api/seed-records/:id/reject | 审核/复核退回 |
| POST | /api/seed-records/:id/review | 复核通过 |
| POST | /api/seed-records/:id/archive | 归档 |
| POST | /api/seed-records/batch-import | 批量导入 |
| POST | /api/seed-records/batch-process | 批量处理 |
| POST | /api/seed-records/batch-retry | 批量重试 |
| GET | /api/seed-records/import-batches | 获取导入批次列表 |

### 附件接口
| 方法 | 路径 | 说明 |
|------|------|------|
| POST | /api/attachments | 上传附件 |
| GET | /api/attachments/:id | 获取附件信息 |
| GET | /api/attachments?seed_record_id=:id | 获取记录的附件列表 |

### 审计接口
| 方法 | 路径 | 说明 |
|------|------|------|
| GET | /api/audit/logs | 获取审计日志 |

### 统计接口
| 方法 | 路径 | 说明 |
|------|------|------|
| GET | /api/stats/summary | 获取统计汇总 |

## 常见问题

### Q: 前端启动后无法访问后端 API？
A: 检查后端服务是否在8006端口启动，检查 vite.config.ts 中的代理配置。

### Q: 数据库文件在哪里？
A: `backend/seed_records.db`，删除后重新运行初始化脚本即可重置。

### Q: 如何重置所有数据？
A: 执行 `cd backend && cargo run --bin init-demo-data`，该命令会删除旧数据库并重新创建。

### Q: 上传的附件存在哪里？
A: `backend/uploads/` 目录下。

## License

MIT
