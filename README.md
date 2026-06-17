# SaaS客户成功团队 - 批量导入后校验服务工单系统

基于 **Lit + Vite** 前端 + **Rust Rocket** 后端 + **SQLite** 本地数据库构建的服务工单批量导入校验管理系统。

---

## 系统架构

```
┌───────────────────────────────────────────────────────────┐
│  前端 (Lit + Vite)            后端 (Rust + Rocket)        │
│  http://localhost:3007  ───►  http://localhost:8007       │
│                                     │                      │
│  主工作区三栏布局:                  ▼                      │
│  ┌──────────┬──────────┬─────────┐  SQLite (本地文件)      │
│  │服务工单   │过程核验   │复核归档  │  service_tickets.db    │
│  │登记      │(详情/审计)│(队列/批量)│                        │
│  └──────────┴──────────┴─────────┘                        │
└───────────────────────────────────────────────────────────┘
```

---

## 功能概览

### 主工作区（三栏联动）
| 区域 | 功能说明 |
|------|---------|
| **左侧：服务工单登记** | 工单列表（按状态分组）、搜索、状态筛选、新建工单、**批量导入入口** |
| **中间：过程核验** | 工单详情字段展示、办理/核验/退回/补正/归档操作、证据和异常原因、**审计轨迹时间线** |
| **右侧：复核归档** | 待复核工单队列、最近批量导入结果统计、点击批次查看详情 |

### 状态流转（严格校验）
```
registered ──办理──► processing ──核验──► verified ──归档──► archived
     ▲                │  │
     │                │  └──退回──► returned
     │                │                │
     └────补正────────┘                │
                                       ▼
                                conflict (批量导入冲突)
```

### 批量导入规则
| 导入结果 | 说明 | 工单状态 |
|---------|------|---------|
| **new（新增）** | `ticket_no` 不存在，创建新工单 | `registered` |
| **overwrite（覆盖）** | `ticket_no` 存在且开启覆盖开关，更新内容 | 保持原有或 `registered` |
| **conflict（冲突）** | `ticket_no` 存在但未开启覆盖 | 标记为 `conflict` |
| **fail（失败）** | 数据校验不通过（必填缺失、优先级非法等） | 不创建 |

> 所有失败和冲突项均保留 `retry_count` / `last_retry_at` 记录，支持 **单条重试** 和 **全部重试**。

### 审计轨迹
每次操作（登记/办理/核验/退回/补正/归档/导入/冲突/重试/更新状态）都写入 `audit_trails` 表，包含：
- 操作前后状态、操作人、操作时间
- 备注说明（如异常原因、核验结论、补正说明）
- 关联证据

---

## 本地运行说明

### 环境要求
- **Rust** >= 1.75（建议 `rustup` 安装）
- **Node.js** >= 18
- **SQLite**：已通过 rusqlite `bundled` 特性内置，无需额外安装

---

### 第一步：启动后端（端口 8007）

```bash
cd backend

# 首次编译（约 1~2 分钟，后续增量编译很快）
cargo build

# 启动服务
cargo run
```

启动成功后看到：
```
🚀 Rocket has launched from http://127.0.0.1:8007
```

**自动初始化**：
- 首次启动自动执行 `migrations/001_init.sql` 创建所有表和索引
- 自动 seed 演示账号、演示工单、批量导入演示数据
- SQLite 数据库文件：`backend/service_tickets.db`

**CORS 配置**：后端已允许 `http://localhost:3007` 跨域访问。

---

### 第二步：启动前端（端口 3007）

```bash
cd frontend

# 首次安装依赖
npm install

# 启动开发服务器
npm run dev
```

启动成功后访问 **http://localhost:3007**

**Vite 代理**：`/api/*` 请求自动转发到 `http://localhost:8007/api/*`。

---

## 演示账号

| 用户名 | 密码 | 角色 | 说明 |
|-------|------|------|------|
| `consultant` | `123456` | **交付顾问（张伟）** | 可办理工单、补正退回工单、执行批量导入 |
| `leader` | `123456` | **客户成功负责人（李娜）** | 可核验通过/退回、复核归档 |
| `admin` | `123456` | **管理员（王强）** | 拥有全部权限 |

> 登录页提供角色快速切换按钮，默认已填入 `consultant / 123456`。

---

## 四类演示数据（Seed）

启动后端后自动生成以下工单，覆盖全部业务场景：

| 工单号 | 场景 | 当前状态 | 说明 |
|-------|------|---------|------|
| **SC001** | ✅ **顺利场景** | `archived`（已归档） | 已走完登记→办理→核验→归档全链路，用于查看完整审计轨迹和归档详情 |
| **SC002** | 📦 **缺料场景** | `processing`（办理中） | 已由顾问办理，evidence 标注客户物料缺失待跟进，供 leader 角色核验退回练习 |
| **SC003** | ⏰ **超时场景** | `returned`（已退回） | due_at 已过期，上一轮办理核验因超时被退回，exception_reason 记录了原因，**补正入口在这里** |
| **SC004** | 📝 **退回补正** | `registered`（待登记） | 已补正完成重新进入待办理状态，assigned_to 指向顾问，练习重新办理流程 |
| **SC005** | ⚠️ **状态冲突** | `conflict`（冲突） | 批量导入时 ticket_no 与已有重复且未覆盖，展示冲突拦截效果及 conflict 状态 |

批量导入演示数据：1 个批次（BATCH 前缀 + 时间戳），含 5 条明细：
- 2 条 **new**（成功创建）
- 1 条 **overwrite**（成功覆盖 SC001 字段）
- 1 条 **conflict**（与 SC002 冲突，SC005 即因此被标记 conflict）
- 1 条 **fail**（必填字段缺失，可点击重试）

---

## 补正入口指引

1. **登录** consultant 账号（张伟）
2. **左侧工单列表** → 选中状态为「已退回」的 **SC003（超时场景）**
3. **中间过程核验区** → 底部操作栏出现 **「补正资料」** 黄色按钮（仅 returned 状态 + 指派顾问可见）
4. 点击后弹出补正弹窗：
   - 填写 **补正说明**（必填）
   - 可修改问题描述、联系方式
5. 提交补正后：
   - 工单状态 `returned → registered`
   - 审计轨迹新增一条 `correct` 动作，记录补正说明和操作人
   - 「补正资料」按钮消失，出现「办理工单」按钮
6. 继续办理 → 提交办理证据 → 进入 leader 复核队列

---

## SQLite 数据查询

所有操作均可通过 SQLite 直接溯源：

```bash
# 进入 backend 目录，用 sqlite3 客户端查看（如已安装）
cd backend
sqlite3 service_tickets.db

-- 查看所有服务工单
SELECT ticket_no, status, customer_name, priority, due_at FROM service_tickets;

-- 查看某工单完整审计轨迹（以 SC003 为例）
SELECT a.created_at, a.action, a.old_status, a.new_status, a.operator_name, a.remark
FROM audit_trails a
JOIN service_tickets t ON a.ticket_id = t.id
WHERE t.ticket_no = 'SC003'
ORDER BY a.created_at;

-- 查看批量导入统计
SELECT batch_no, status, total_count, success_count, new_count, overwrite_count, conflict_count, fail_count
FROM batch_imports;

-- 查看批量导入失败项（含重试次数）
SELECT b.ticket_no, bi.row_index, bi.action, bi.status, bi.error_message, bi.retry_count, bi.last_retry_at
FROM batch_import_items bi
JOIN batch_imports b ON bi.batch_id = b.id
WHERE bi.status IN ('failed', 'retried');
```

---

## 接口拦截规则（前端页面 + 后端 API 双重校验）

| 规则 | 前端页面表现 | 后端返回 |
|------|------------|---------|
| 状态转换合法性（如不能直接 registered→archived） | 对应按钮不渲染 | `400 Bad Request` |
| 角色权限（leader 不能办理、consultant 不能归档） | 按钮不显示 | `400 Bad Request`（状态校验连带触发） |
| 指派匹配（非 assigned_to 顾问不能操作该工单） | canProcess/canCorrect 返回 false | `400`（状态+指派双重校验） |
| 必填字段（创建工单、办理、退回、补正） | 前端校验提示 | `400 Bad Request` |
| 工单号唯一冲突 | 批量导入标记为 conflict / 创建失败 | 建单接口 `400`、批量接口 conflict 分类 |
| 优先级枚举合法性 | 下拉选择限定范围 | `400 Bad Request` |

---

## 项目结构

```
trae-123-7/
├── backend/                          # Rust + Rocket 后端
│   ├── Cargo.toml
│   ├── Rocket.toml                   # 端口 8007 配置
│   ├── migrations/
│   │   └── 001_init.sql              # 建表 SQL + 索引
│   └── src/
│       ├── main.rs                   # Rocket 启动入口 + CORS
│       ├── db.rs                     # SQLite 连接管理 + CRUD 封装
│       ├── models.rs                 # 数据模型 + DTO
│       ├── routes.rs                 # 21 个 REST API 路由
│       └── seed.rs                   # 演示账号 + 场景工单 + 批量演示
│
├── frontend/                         # Lit + Vite 前端
│   ├── package.json                  # dev 端口 3007
│   ├── vite.config.ts                # /api → http://localhost:8007 代理
│   ├── index.html
│   └── src/
│       ├── main.ts                   # 入口 + 组件注册
│       ├── types.ts                  # 所有 TS 类型定义（与后端对齐）
│       ├── api-client.ts             # Fetch 封装 + 20+ API 方法
│       ├── styles/global.css         # 设计系统 + 通用样式
│       └── components/
│           ├── my-app.ts             # 主应用：顶栏 + 三栏布局 + 状态联动
│           ├── login-form.ts         # 登录表单 + 角色快速切换
│           ├── ticket-list.ts        # 左侧：工单列表（分组 + 搜索 + 筛选）
│           ├── ticket-detail.ts      # 中间：详情 + 审计时间线 + 5 种操作
│           ├── review-queue.ts       # 右侧：待复核 + 批量结果统计
│           ├── batch-import.ts       # 批量导入向导（3步 + 重试）
│           └── batch-detail.ts       # 批量详情（明细分组 + 失败重试）
│
└── README.md
```

---

## 生产构建

```bash
# 前端构建（输出 frontend/dist/）
cd frontend && npm run build

# 后端 release 构建（优化体积和性能）
cd backend && cargo build --release
# 可执行文件: backend/target/release/service-ticket-backend
```

---

## 常见问题

**Q: 数据库想重置？**  
A: 删除 `backend/service_tickets.db`，重新 `cargo run` 会自动重建表并重新 seed。

**Q: 后端端口被占用？**  
A: 修改 `backend/Rocket.toml` 的 `port` 字段。如改端口，前端 `vite.config.ts` 的 proxy target 也要同步改。

**Q: 批量导入如何传 JSON？**  
A: 批量导入弹窗 Step1 支持粘贴 JSON 数组，示例：
```json
[
  {"ticket_no":"NEW001","customer_name":"新客户A","customer_contact":"13800000001","service_type":"技术支持","priority":"high","description":"新工单","due_at":"2026-12-31T00:00:00Z"},
  {"ticket_no":"SC001","customer_name":"更新客户","customer_contact":"13800000002","service_type":"咨询服务","priority":"medium","description":"覆盖工单","due_at":"2026-12-31T00:00:00Z"}
]
```
> 第二条 SC001 会根据 Overwrite 开关决定是 overwrite（成功覆盖）还是 conflict（标记冲突）。
