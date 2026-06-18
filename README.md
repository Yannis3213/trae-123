# 政务服务大厅 - 批量导入后校验政务投诉单系统

面向政务服务大厅的投诉单办理闭环落地系统，围绕 **群众投诉 / 科室转办 / 回复销项** 三条业务线推进，将「待确认 / 异常 / 已复查」三类审计状态贯穿列表、详情、批量导入结果、审计轨迹，实现线下台账可追溯、重复回填可拦截、状态回写同口径。

---

## 🔧 技术栈

| 层级 | 选型 | 端口 |
|---|---|---|
| 前端 | **SolidStart** (Solid.js + Vite + SSR) | **3005** |
| 后端 | **Go 1.22 + Gin** | **8005** |
| 数据库 | **SQLite 3** (本地文件，WAL 模式) | - |
| 鉴权 | Bearer Token + localStorage | - |
| 跨域 | CORS 白名单（见下） | - |

---

## ⚡ 快速启动（两终端并行）

### ① 启动后端 (Go + Gin, 端口 8005)

```bash
cd backend

# 1. 首次运行：下载依赖（Go 1.22+）
go mod tidy

# 2. 编译（可选，也可直接 go run）
go build -o gov-complaint-server .

# 3. 启动后端服务
./gov-complaint-server
# 或者直接：
go run .
```

> SQLite 数据库文件会在首次启动时**自动初始化**到 `backend/data/gov_complaint.db`，并写入 12 条演示投诉单、4 个演示账号、4 个导入批次、以及完整的处理记录 / 审计备注 / 异常原因 / 附件证据。

### ② 启动前端 (SolidStart, 端口 3005)

```bash
cd frontend

# 1. 首次运行：安装依赖 (Node 18+)
npm install --legacy-peer-deps

# 2. 开发模式启动
npm run dev
```

### ③ 打开浏览器

访问 **http://localhost:3005**，使用下方演示账号登录。

---

## 🔑 演示账号

| 账号 | 密码 | 角色 | 权限范围 |
|---|---|---|---|
| `clerk01` | `clerk01` | 窗口受理员 · 张敏 | 补齐材料 · 确认受理 · 登记缺证据 |
| `approval01` | `approval01` | 审批科员 · 李刚 | 科室转办 · 回复销项 · 异常登记 |
| `leader01` | `leader01` | 大厅负责人 · 王建国 | 复查通过 · 收口销项 · 重点督办 |
| `admin` | `admin` | 系统管理员 | 全角色权限 |

> 登录页支持 **一键填入** 演示账号。

---

## ⚠️ 异常入口（4 类场景演示数据）

登录后通过以下任一方式进入异常场景：

### 方式 1：列表页「异常入口」按钮
左侧导航栏 **⚠️ 异常入口**，或列表页右上角 **异常入口** 红色按钮。

### 方式 2：筛选状态 =「异常」
| 异常类型 | 示例投诉单 | 说明 |
|---|---|---|
| **📎 缺证据** | `ZW-2026-0615-005` 企业公章刻制收费 | 证据附件 Tab 为空，审计备注标记缺 4 类材料 |
| **⏰ 逾期** | `ZW-2026-0615-011` 身份证办理 | 超承诺时限 15 天，列表有红色「逾期」标签 |
| **📝 退回补正** | `ZW-2026-0615-012` 道路运输许可证 | 补正依据引用条款不明确，存在判定争议 |
| **🔀 状态冲突 + 重复回填** | `ZW-2026-0615-009` 不动产重复投诉 | 与 `ZW-2026-0615-001` 同编号同投诉人，但正文有 128 字差异 |

> 在 **批量导入页** 点击「🎲 生成演示数据」可体验重复 + 差异 + 缺失校验的完整拦截流程。

---

## 🌐 CORS 白名单 & 接口地址

### CORS 白名单（后端 `main.go` 配置）

```
http://localhost:3005
http://127.0.0.1:3005
```

> 如需修改，设置环境变量：`export FRONTEND_ORIGIN="http://your-domain:3005"`

### 统一接口前缀

- 前端开发模式：通过 Vite 代理 `/api` → `http://localhost:8005/api`（见 `frontend/app.config.ts`）
- 直接调用后端：`http://localhost:8005/api`
- 所有鉴权接口需携带 Header：`Authorization: Bearer <token>`

### 完整接口列表

| 方法 | 路径 | 说明 | 是否鉴权 |
|---|---|---|---|
| POST | `/api/login` | 登录（账号密码） | ❌ |
| GET | `/api/stats` | 首页统计（总数/各状态/按业务线/按部门） | ❌ |
| GET | `/api/complaints` | 投诉单列表（分页 / 筛选 / 搜索 / 异常过滤） | ✅ |
| GET | `/api/complaints/:id` | 投诉单详情（含 4 类关联数据） | ✅ |
| PATCH | `/api/complaints/:id/status` | 状态流转（自动写入处理记录+审计备注） | ✅ |
| POST | `/api/complaints/import` | 批量导入（重复+差异+字段校验） | ✅ |
| GET | `/api/batches` | 批次台账列表 | ✅ |
| GET | `/api/departments` | 承办部门去重列表（用于筛选器） | ✅ |

### 状态流转主链路

```
待确认 → 办理中 → 已转办 → 已回复 → 已销项
   ⬇        ⬇
  异常 ──→ 已复查（大厅负责人）
```

**角色权责**：
1. **窗口受理员** (张敏)：补齐材料 → 受理确认 → 待确认→办理中
2. **审批科员** (李刚)：科室转办 → 回复销项 → 异常登记
3. **大厅负责人** (王建国)：复查通过 → 收口销项

---

## 💾 SQLite 数据模型（6 张表）

### `complaints` - 政务投诉单主表
- **business_line**：群众投诉 / 科室转办 / 回复销项（三条业务线同口径）
- **status**：待确认 / 异常 / 已复查 / 办理中 / 已转办 / 已回复 / 已销项
- **is_duplicate + parent_complaint_no + diff_info**：重复回填拦截三连字段
- **is_overdue**：逾期自动标记（结合 deadline 判定）
- **batch_id + batch_no + source**：线下台账追溯（批次、来源全记录）

### `import_batches` - 导入批次台账
- 每批总数 / 成功 / 重复 / 差异 / 失败 五项指标，UI 卡片化展示

### `attachments` - 证据附件
- 与投诉单一对多，「缺证据」异常即此表对应记录为空

### `process_records` - 处理记录
- 三条业务线全部推进轨迹，from_status / to_status 完整可追溯
- 自动关联操作人 + 角色 + 时间戳

### `audit_remarks` - 审计备注
- 专门记录 **待确认 / 异常 / 已复查** 三类审计状态
- **is_key_track**：重点督办标记

### `exception_reasons` - 异常原因
- 4 类异常：缺证据 / 逾期 / 退回补正 / 状态冲突
- 支持已解决 / 未解决，附带整改说明和处理人

### `users` - 账号表
- 密码加盐 SHA-256 哈希存储

---

## 📂 项目结构

```
trae-123-5/
├── backend/
│   ├── main.go                      # Gin 入口 · CORS · 端口 8005
│   ├── go.mod
│   ├── internal/
│   │   ├── models/models.go         # 10+ Go 结构体 · 全量字段类型
│   │   ├── database/database.go     # SQLite 建表 + 12 条演示种子数据
│   │   └── handlers/handlers.go     # 8 个 API 路由 · 事务+重复拦截
│   └── data/
│       └── gov_complaint.db         # (首次启动自动生成)
│
├── frontend/
│   ├── package.json                 # SolidStart + Vinxi 0.4.x
│   ├── app.config.ts                # 端口 3005 · /api 代理到 8005
│   ├── tsconfig.json
│   └── src/
│       ├── root.tsx / entry-*.tsx   # SolidStart 入口
│       ├── global.css               # 2000+ 行 · 政务风设计系统
│       ├── types.ts                 # TypeScript 类型定义
│       ├── api.ts                   # fetch 封装 · Token 管理
│       ├── components/AppLayout.tsx # 侧栏导航 · 三条业务线入口
│       └── routes/
│           ├── index.tsx            # 登录页 · 演示账号一键填入
│           ├── dashboard.tsx        # 概览看板 · 6 张统计卡
│           ├── complaints/index.tsx # 投诉单列表 · 业务线 Tab · 筛选
│           ├── complaints/[id].tsx  # 详情页 · 4 Tab · 状态流转
│           ├── import.tsx           # 批量导入 · JSON解析 · 结果展示
│           └── batches.tsx          # 批次台账 · 线下管理
│
└── README.md
```

---

## 🔄 数据一致性保证

- **SQLite WAL 模式**：`_journal_mode=WAL + _busy_timeout=5000`，并发安全
- **状态流转事务化**：`PATCH /status` 使用数据库事务，同时写入：
  1. `complaints.status / current_handler / updated_at`
  2. `process_records`（from→to 状态 + 操作人角色）
  3. 若进入「待确认/异常/已复查」，自动追加 `audit_remarks`
- **批量导入事务化**：整批解析 + 重复查重（`complaint_no` UNIQUE 约束）+ 差异比对（标题正文逐字段对比），成功才提交
- **前端刷新无差异**：列表 / 详情 / 批次页全部实时 API 拉取，不依赖前端状态

---

## ⚙️ 环境变量（可选）

| 变量 | 默认 | 说明 |
|---|---|---|
| `BACKEND_PORT` | `8005` | 后端监听端口 |
| `FRONTEND_ORIGIN` | `http://localhost:3005` | CORS 允许的前端域名 |
| `DB_PATH` | `backend/data/gov_complaint.db` | SQLite 数据库文件路径 |

---

## 🧪 冒烟测试清单

启动后按以下路径验证：

1. ✅ 登录 `clerk01/clerk01` → 进入看板看到 6 张统计卡
2. ✅ 点击左侧「群众投诉」→ 列表有 3 个业务线 Tab，筛选「异常」看 3~4 条记录
3. ✅ 打开 `ZW-2026-0615-005`（缺证据）→ 异常原因 Tab 有红色卡片，证据 Tab 为空
4. ✅ 打开 `ZW-2026-0615-003`（已复查）→ 审计备注 Tab 有黄色「重点督办」标签
5. ✅ 详情右侧「推进办理」→ 选择「受理并办理」→ 提交成功 → 左侧时间线追加新记录
6. ✅ 前往「批量导入」→ 点击生成演示数据 → 确认导入 → 结果页显示 5 行（成功/重复/差异/失败）
7. ✅ 前往「批次管理」→ 看到 4+ 条历史批次卡片
8. ✅ 退出登录 → 使用 `leader01/leader01` 登录 → 「推进办理」可以选择「复查通过 / 收口销项」

---

> **端口统一约定**：前端 **3005**，后端 **8005**，所有文档和代码均引用此两值，无需额外配置。
