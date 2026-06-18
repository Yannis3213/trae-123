# 制造工厂 · 月底集中处理来料检验单系统

基于 **Angular 17 + Vite** 前端和 **Python + Flask** 后端的来料检验单闭环管理系统，支持三条业务线、三段角色权限、列表/详情/批量处理互相回写。

---

## 一、功能亮点

### 1.1 三条业务线
- 📋 **来料检验**：来料到厂后，车间主任进行检验登记
- 🔍 **不良判定**：发现质量异常后，车间主任进行不良确认或排除
- 📝 **来料检验单登记**：来料检验和不良判定完成后，最终登记入账

> 来料检验单**登记前**，必须先完成：**检验结果 + 不良判定**核对，系统会强制校验。

### 1.2 三段角色与权限

| 角色 | 用户名 | 密码 | 权限 | 对应状态 |
|------|--------|------|------|----------|
| 🏭 **生产计划员** | `planner01` | `123456` | 创建单据、补正缺项（含检验/判定缺项） | **待审核**（pending） |
| 👷 **车间主任** | `director01` | `123456` | 处理检验/不良判定/登记 | **审核通过**（approved） |
| 📋 **厂务经理** | `manager01` | `123456` | 复核同步、退回重处理 | **已同步**（synced）/ **已退回**（returned）|

### 1.3 三段状态流程
```
待审核 (pending) ──车间主任处理──▶ 审核通过 (approved) ──厂务经理复核──▶ 已同步 (synced) ✅ 闭环
     │                                    │
     └──── 计划员补正可重入              └──── 退回(returned) ──▶ 重回待审核
```

### 1.4 核心特性
- ✅ **列表 / 详情 / 批量处理** 三组页面共用同一状态，互相回写
- ✅ **详情页**清晰展示处理顺序、上一处理人意见、附件、审计备注
- ✅ **来料检验或不良判定缺项**时可从详情页直接补正（留痕）
- ✅ **月底批量推进**：
  - 所选单据全部逾期 → **仍然落 batch_records 和 audit_trails 留痕**，禁止整批放行，返回可追溯的失败原因（含单据ID/单号/逾期天数）
  - 部分逾期 → 批量执行，逾期单据单独失败显示原因（含逾期天数）
  - 补正动作 & 异常原因 → 全部写入审计轨迹留痕
  - 批量完成后 → 返回列表自动刷新，点击成功/失败单据跳转详情页带 `refresh` 参数
- ✅ **批量记录可追溯**：提供 `GET /api/orders/batch-records` 列表接口和 `GET /api/orders/batch-records/:id` 详情接口，返回失败原因解析、逾期拦截说明、角色状态规则
- ✅ **附件 / 处理轨迹 / 失败原因全部入库**，统计口径和详情显示完全一致
- ✅ **演示数据覆盖四大异常场景**

### 1.5 异常 & 批量演示入口

在列表页 / 详情页可查看到如下异常标记，也可通过顶部状态筛选：

| 异常类型 | 演示单据号 | 说明 |
|---------|-----------|------|
| 🟥 **缺材料** | `INSP-2026-06002` / `INSP-2026-06006` | 来料数量不全或附件资料缺项 |
| 🟧 **逾期** | `INSP-2026-06002` / `INSP-2026-06006` / `INSP-2026-06008` | 超过截止日期，月底批量时需重点关注 |
| 🟥 **退回** | `INSP-2026-06003` | 厂务经理复核不通过，退回车间重处理 |
| 🟪 **并发冲突** | `INSP-2026-06004` / `INSP-2026-06008` | 多人同时编辑，版本冲突需刷新重处理 |
| ✅ **已闭环（手动）** | `INSP-2026-06005` | 手动完整走完全流程的示例单据 |
| ✅ **已闭环（批量）** | `INSP-2026-06001` / `INSP-2026-06007` | 通过月底批量处理走完全流程，审计轨迹含 📦 批量标记 |
| 📦 **批量记录演示** | `BATCH-DEMO-0601` / `0602` / `0603` | 全部逾期拦截、部分逾期失败、并发冲突失败三类批量场景 |

---

## 二、技术架构

```
┌──────────────────────────────────────┐
│     前端 (Angular 17 + Vite)          │
│     http://localhost:3004             │
│  ├─ 登录页 /login                     │
│  ├─ 列表页 /orders （三Tab + 筛选）    │
│  ├─ 详情页 /orders/:id （流程/操作）   │
│  └─ 月底批量 /batch                   │
└──────────────┬───────────────────────┘
               │  /api/*   CORS: http://localhost:3004
┌──────────────▼───────────────────────┐
│     后端 (Flask + PyJWT + Werkzeug)   │
│     http://localhost:8004             │
│  ├─ /api/auth/*   登录 / 鉴权          │
│  ├─ /api/orders/* 单据 CRUD/流转/批量  │
│  └─ /api/attachments/* 附件上传/下载   │
└──────────────┬───────────────────────┘
               │
┌──────────────▼───────────────────────┐
│     SQLite 数据库 (本地)               │
│     server/data/inspection.db         │
│  ├─ users              用户表         │
│  ├─ inspection_orders  检验单主表     │
│  ├─ audit_trails       审计轨迹表     │
│  ├─ attachments        附件表         │
│  └─ batch_records      批量记录表     │
└──────────────────────────────────────┘
```

---

## 三、快速开始 · 三分钟跑起来

> 以下步骤假设你的机器已安装 Python 3.10+ 和 Node.js 18+。首次初始化只需执行一次。

### Step 1：初始化 SQLite & 导入演示数据
```bash
cd server
pip install -r requirements.txt
python src/seed.py      # 自动建库、建表、插入 3 个演示账号 + 8 张单据
cd ..
```

### Step 2：启动后端（终端 1，端口 **8004**）
```bash
cd server
python run.py
# 看到 Running on http://0.0.0.0:8004 即成功
```

### Step 3：启动前端（终端 2，端口 **3004**）
```bash
cd client
npm install --legacy-peer-deps   # 首次安装依赖
npm run dev                      # 默认 ng serve 启动
# 看到 Compiled successfully. + http://localhost:3004 即成功
```

### Step 4：打开浏览器登录
访问 http://localhost:3004 ，使用下列演示账号之一登录：

| 角色 | 用户名 | 密码 | 推荐用来体验 |
|------|--------|------|-------------|
| 🏭 生产计划员 | `planner01` | `123456` | 创建单据 / 补正缺项 |
| 👷 车间主任 | `director01` | `123456` | 处理检验 / 不良判定 / 批量处理 |
| 📋 厂务经理 | `manager01` | `123456` | 复核同步 / 退回 / 批量复核 |

---

## 四、本地运行说明（详细）

### 4.1 环境要求
- Python **≥ 3.10**
- Node.js **≥ 18.x**（推荐 18 / 20 LTS）
- npm / pnpm / yarn 任意包管理器
- （可选）虚拟环境工具：venv / conda

### 4.2 后端（Flask，端口 **8004**）

```bash
# 1. 进入后端目录
cd server

# 2. （推荐）创建虚拟环境
python3 -m venv .venv
# macOS / Linux
source .venv/bin/activate
# Windows（PowerShell）
# .venv\Scripts\Activate.ps1

# 3. 安装依赖
pip install -r requirements.txt

# 4. 初始化数据库 + 导入演示数据（只需执行一次，详见第五章）
python src/seed.py

# 5. 启动后端服务（端口 8004）
python run.py
```

**后端启动成功标志**：
```
 * Running on http://0.0.0.0:8004
```
浏览器打开 `http://localhost:8004` 应返回 JSON 格式欢迎信息（含 name / version / endpoints 字段）。

> 📌 **CORS 配置**（`server/config.py`）：已默认配置允许来源 `http://localhost:3004`，支持 GET/POST/PUT/DELETE/OPTIONS，允许 Content-Type 和 Authorization 头。如需切换前端端口，请同步修改 `Config.FRONTEND_ORIGIN`。

### 4.3 前端（Angular + Vite，端口 **3004**）

```bash
# 1. 进入前端目录（另开一个终端）
cd client

# 2. 安装依赖（Angular 17 + TS 5.4 需加 --legacy-peer-deps）
npm install --legacy-peer-deps

# 3. 启动开发服务器（端口 3004，已内置代理到 8004）
npm run dev
# 或使用 Vite 模式（构建备选）：
# npm run dev:vite
```

**前端启动成功标志**：
```
  ➜  Local:   http://localhost:3004/
  ✔ Compiled successfully.
```
浏览器打开 `http://localhost:3004` 进入登录页。

> 📌 **接口代理配置**：
> - **方式一（`@angular/cli` 默认）**：使用 `proxy.conf.json`，`/api` 和 `/uploads` 代理到 `http://localhost:8004`。
> - **方式二（Vite 构建）**：`vite.config.ts` 中同样配置了 `/api`、`/uploads` 代理。
> - 所有前端代码使用相对路径（如 `/api/auth/login`），**无需手动拼接 8004 端口**，代理会自动转发。

### 4.4 快捷启动（多终端分工）

| 终端 | 目录 | 命令 | 端口 | 说明 |
|------|------|------|------|------|
| 终端 1 | `server/` | `python run.py` | **8004** | Flask API + SQLite |
| 终端 2 | `client/` | `npm run dev` | **3004** | Angular CLI Dev Server |

### 4.5 一键启动脚本（可选）

项目根目录已提供两个启动脚本，省去 `cd` 操作：

```bash
# 终端 1：启动后端
bash start_backend.sh

# 终端 2：启动前端
bash start_frontend.sh
```

---

## 五、SQLite 初始化与数据目录

### 5.1 路径与说明

| 路径 | 说明 | 生成方式 |
|------|------|----------|
| `server/data/` | SQLite 数据库文件目录 | `seed.py` 自动创建 |
| `server/data/inspection.db` | 主数据库（含所有表+索引+外键） | `python src/seed.py` |
| `server/uploads/` | 附件上传保存目录 | 首次上传时自动创建，或 `seed.py` 预创建 |
| `server/uploads/{uuid}.{ext}` | 单个附件文件（随机 UUID 文件名） | 调用上传接口后生成 |

### 5.2 `python src/seed.py` 执行内容详解

首次初始化或重置数据时，**只需运行一条命令**：

```bash
cd server
rm -f data/inspection.db   # 可选：先删掉旧库
python src/seed.py
```

脚本会按以下顺序**一次性完成**所有初始化动作：

```
① 建库建表（5 张表 + 4 个索引 + 外键 ON DELETE CASCADE）
   ├─ users                    用户
   ├─ inspection_orders        来料检验单主表
   ├─ audit_trails             审计轨迹 / 处理轨迹
   ├─ attachments              附件元数据
   └─ batch_records            批量处理记录

② 写入 3 个演示账号（密码哈希 pbkdf2:260000$...）
   ├─ planner01  密码 123456   生产计划员（ROLE=planner）
   ├─ director01 密码 123456   车间主任（ROLE=director）
   └─ manager01  密码 123456   厂务经理（ROLE=manager）

③ 写入 8 张演示单据（INSP-2026-06001 ~ 06008），覆盖四大异常场景
   ├─ 缺材料        ← INSP-2026-06002、INSP-2026-06006
   ├─ 逾期          ← INSP-2026-06002、INSP-2026-06006、INSP-2026-06008
   ├─ 退回状态      ← INSP-2026-06003（厂务退回，等待车间重处理）
   ├─ 并发冲突版本  ← INSP-2026-06004、INSP-2026-06008（conflict_version ≥ 2）
   └─ 已闭环参考    ← INSP-2026-06005（已走完全流程，状态=synced）

④ 写入 25 条审计轨迹（每条单据 2~3 条：创建 / 补正 / 处理 / 复核 / 退回 / 批量留痕，其中 10 条为批量留痕，覆盖 3 个演示批次）
⑤ 写入 18 条附件元数据记录 + **真实可下载文件（pdf/jpg/png/xlsx/zip/txt/docx 7 种格式，覆盖创建/处理/复核/补正 4 个阶段）
⑥ 写入 3 条批量处理记录（3 类场景：全部逾期拦截 / 部分逾期失败 / 并发冲突失败，均含 success_details + fail_details JSON 持久化快照）
```

初始化完成后终端会输出：
```
✅ 数据库初始化完成：3 用户 / 8 单据 / 25 审计轨迹 / 3 批量记录 / 18 附件
```

### 5.3 四大异常 + 批量演示的体验入口

登录后可通过以下路径快速体验每种异常场景：

| 异常类型 | 列表页筛选 | 推荐演示单据 | 体验要点 |
|---------|-----------|-------------|---------|
| 🟥 **缺材料** | 顶部筛选「缺材料=是」 | `INSP-2026-06002` | 查看详情 → 补正缺材料字段 → 留痕到审计轨迹 |
| 🟧 **逾期** | 顶部筛选「是否逾期=逾期」 | `INSP-2026-06006` + 06002 + 06008 | 进入批量页 → 全选这 3 张 → 触发「全部逾期拦截」，**即使失败也会落 batch_records + audit_trails** |
| 🟥 **退回** | 状态筛选「已退回」 | `INSP-2026-06003` | 查看详情 → 处理顺序可见退回节点 → 上一处理人意见 = 退回原因 |
| 🟪 **并发冲突** | 列表标签「有并发冲突版本」 | `INSP-2026-06004` | 详情页底部冲突警告 → 提交处理时后端校验版本号，冲突返回 409 |

### 5.4 批量处理记录演示入口

| 场景 | 批次号 | 包含单据与状态 | 查看路径与页面字段 |
|------|--------|---------------|-------------------|
| 🛑 **全部逾期拦截** | `BATCH-DEMO-0601-ALL-OVERDUE` | INSP-06002(❌逾期9天) / 06006(❌逾期14天) / 06008(❌逾期8天) | 批量页勾选 3 张逾期 → 提交 → 结果面板展示失败详情；同时写入 `batch_records`（rule_type=all_overdue_blocked）和每张单据 `audit_trails`（带「批量*失败-全部逾期」标记） |
| ⚠️ **部分逾期失败** | `BATCH-DEMO-0602-PARTIAL` | INSP-06001(✅检验合格) / 06007(✅检验合格) / 06002(❌缺材料+逾期9天) / 06006(❌前置条件不满足+逾期14天) | 接口 `GET /api/orders/batch-records?batch_no=BATCH-DEMO-0602-PARTIAL` 返回 `success_details_parsed` + `fail_details_parsed`（每条含原因+逾期天数）+ `overdue_block_note` + `rule_type_label` |
| 💥 **并发冲突失败** | `BATCH-DEMO-0603-MANAGER-SYNC` | INSP-06001(✅同步闭环) / 06007(✅同步闭环) / 06004(❌并发冲突v3) | 从批量结果页点击任一单据跳转详情页，**详情页顶部自动展示「📦 本次批量处理结果」卡片**，含批次号、本单状态（成功/失败）、失败原因、批次统计、操作人、数据来源说明 |

> 💡 **批量记录核心字段与页面展示一一对应**：
> - `batch_no` → 批次号标签
> - `rule_type_label` → 规则中文名（部分逾期单据 / 厂务复核遇并发冲突 等）
> - `success_count` / `fail_count` → 批次统计数
> - `success_details_parsed` / `fail_details_parsed` → 解析后的成功/失败明细数组（每条含 id/order_no/reason）
> - `overdue_block_note` → 逾期拦截说明（橙色提示）
> - `success_orders` / `failed_orders` → 关联单据详情（从明细快照+订单表合并）
> - `success_details` / `fail_details` → JSON 持久化原始数据（批量写入时快照）

### 5.5 重置演示数据

回到初始 8 张单据 + 3 用户的干净状态：

```bash
cd server
rm -f data/inspection.db
python src/seed.py
```

---

## 六、API 接口速览

> 📌 **Base URL**：`http://localhost:8004`
>
> - 前端代码使用相对路径 `/api/*`，通过 **proxy.conf.json**（Angular CLI）或 **vite.config.ts**（Vite）代理到 8004，无需拼接端口。
> - Postman / curl 直连时，使用完整地址如 `http://localhost:8004/api/auth/login`。
> - 除登录接口外，所有请求需在 Header 中携带 `Authorization: Bearer <JWT Token>`。

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| POST | `/api/auth/login` | 登录（返回 JWT，24h 有效） | 公开 |
| GET  | `/api/auth/profile` | 当前用户信息 | 已登录 |
| GET  | `/api/orders` | 单据列表（分页+筛选+统计+枚举字典） | 已登录 |
| POST | `/api/orders` | 新建单据（自动生成 INSP-YYYY-###### 单号） | 计划员 |
| GET  | `/api/orders/:id` | 单据详情（含审计+附件+处理步骤+权限位） | 已登录 |
| PUT  | `/api/orders/:id/correct` | 补正（逐字段 diff 留痕 correction_detail） | 计划员 |
| PUT  | `/api/orders/:id/process` | 车间主任处理→审核通过（registration 需检验+判定齐备；并发冲突版本校验） | 车间主任 |
| PUT  | `/api/orders/:id/return` | 厂务经理→退回重处理（状态 approved → returned → pending） | 厂务经理 |
| PUT  | `/api/orders/:id/review` | 厂务经理复核→已同步闭环（approved → synced） | 厂务经理 |
| POST | `/api/orders/batch-process` | 月底批量处理（全部逾期拦截落库留痕；成功/失败均以 JSON 写入 success_details/fail_details；单条失败不影响其他，逐条写轨迹） | 车间主任/厂务经理 |
| GET  | `/api/orders/batch-records` | 批量记录列表（分页+rule_type筛选+batch_no筛选+success_details/fail_details JSON解析+规则标签+逾期拦截说明+角色规则） | 已登录 |
| GET  | `/api/orders/batch-records/:id` | 批量记录详情（success_orders/failed_orders 关联单据 + success_details/fail_details JSON 持久化快照 + overdue_block_note 逾期拦截说明） | 已登录 |
| GET  | `/api/orders/stats/overview` | 全局统计（9 项聚合） | 已登录 |
| POST | `/api/attachments/upload/:oid` | 上传附件（UUID 文件名 + 入库留痕 audit） | 已登录 |
| GET  | `/api/attachments/download/:id` | 下载附件（Content-Disposition 响应头） | 已登录 |
| DELETE | `/api/attachments/:id` | 删除附件（仅上传者本人 / 厂务经理） | 已登录 |

---

## 七、月底批量处理操作指南

1. 使用 **车间主任（director01）** 或 **厂务经理（manager01）** 登录
2. **列表页勾选单据**：在列表页勾选需要批量处理的单据，点击「📦 月底批量处理」按钮，勾选的单据 ID 会自动带入批量页
3. 在两个 Tab（🔧待处理 / ✅待复核）中确认单据
4. ⚠️ 注意顶部**风险提示**等级：
   - **高**：所选全部逾期 → **仍然会落 batch_records 和 audit_trails 留痕**，但不能整批放行，需逐条处理
   - **中**：部分逾期 → 执行后逾期会单独失败，成功单据更新状态
   - **低**：全部正常 → 可顺利通过
5. 填写批量备注后点击「提交处理 / 复核同步」
6. 下方会展示**上一次批量结果**，分「成功单据」和「失败单据」两个表格：
   - 成功单据：✅ 状态标记，点击单号或「查看详情」跳转详情页（带 `refresh` + `batch_no` 参数）
   - 失败单据：❌ 状态标记 + 红色失败原因，点击「单独处理」跳转详情页（带 `refresh` + `batch_no` 参数）
7. 跳转详情页后，**顶部自动展示「📦 本次批量处理结果」卡片**，包含：
   - 批次号、本单据在本次批量中的状态（成功/失败）
   - 失败原因（红色高亮，标注「来自批次明细」，与 `fail_details_parsed` 完全一致）
   - 批次整体统计（总数/成功/失败）、操作人、处理时间、规则标签
   - 逾期拦截说明（橙色提示，如适用）
   - 数据来源：`batch_records` 批量记录明细（JSON 持久化快照）
8. 点击「🔄 返回列表查看最新状态」，列表页会自动刷新

> 💡 **批量处理全部可追溯**：无论成功或失败（包括全部逾期拦截），都会写入 `batch_records` 批量记录表和每张单据的 `audit_trails` 审计轨迹，可通过 `GET /api/orders/batch-records` 接口查询历史记录。

---

## 八、目录结构

```
trae-123-4/
├── README.md                ← 本文件
├── start_backend.sh         ← 后端一键启动脚本（端口 8004）
├── start_frontend.sh        ← 前端一键启动脚本（端口 3004）
├── .gitignore
│
├── server/                  ← Python Flask 后端
│   ├── run.py               ← 启动入口
│   ├── config.py            ← 配置（端口/CORS/密钥/路径）
│   ├── requirements.txt     ← Python 依赖
│   ├── src/
│   │   ├── database.py      ← SQLite 建表 & 初始化
│   │   ├── auth.py          ← JWT 鉴权 & 密码哈希
│   │   ├── seed.py          ← 演示数据种子脚本
│   │   └── routes/
│   │       ├── __init__.py
│   │       ├── auth.py          ← 登录接口
│   │       ├── orders.py        ← 单据 CRUD / 状态流转 / 批量
│   │       └── attachments.py   ← 附件上传下载
│   ├── data/                ← SQLite 数据文件（seed 后生成）
│   └── uploads/             ← 附件存储目录
│
└── client/                  ← Angular 17 + Vite 前端
    ├── package.json
    ├── vite.config.ts       ← 端口 3004 + /api 代理
    ├── angular.json
    ├── tsconfig.json
    └── src/
        ├── index.html
        ├── main.ts
        ├── styles.css       ← 全局样式（Tag / Toast / 时间线...）
        └── app/
            ├── app.component.ts
            ├── app.routes.ts
            ├── models/
            │   └── index.ts     ← 类型定义 + 常量
            ├── services/        ← 核心服务
            │   ├── auth.service.ts
            │   ├── order.service.ts
            │   ├── attachment.service.ts
            │   └── toast.service.ts
            ├── guards/
            │   └── auth.guard.ts    ← 登录 & 角色守卫
            ├── interceptors/
            │   └── auth.interceptor.ts  ← JWT 注入 & 错误提示
            └── components/
                ├── login/     ← 登录页
                ├── list/      ← 列表页（三业务线 Tab + 统计卡）
                ├── detail/    ← 详情页（进度/操作/附件/审计）
                └── batch/     ← 月底批量处理页
```

---

## 九、常见问题

**Q1：前端提示 401 未授权？**
> 登录态过期，重新登录即可。JWT 24 小时有效。

**Q2：月底批量提示「全部逾期，禁止整批放行」？**
> 业务规则：逾期单据风险高，必须**逐条单独处理**。可在详情页操作，或勾选非逾期的部分先批。

**Q3：登记业务线提示「未完成检验/不良判定」？**
> 按业务要求，登记前必须前两项齐备。可在**详情页点击「补正」**一次性补齐（留痕）。

**Q4：并发冲突如何解决？**
> 版本号 + 后端校验。出现冲突时刷新详情页重新获取最新版本后再提交。

**Q5：如何重置回演示数据？**
> 删除 `server/data/inspection.db`，再运行 `python src/seed.py` 即可。

---

© 制造工厂月底集中处理系统 · 本地开发版
