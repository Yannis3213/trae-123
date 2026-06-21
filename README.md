# 🌾 农业合作社 - 月底集中处理采收记录系统

面向农业合作社月底集中处理采收记录的全流程管理系统，覆盖 **田间管理员发起 → 农技员处理 → 合作社主任确认** 的完整业务链路，支持采收预约、分级入库、销售交接三大可操作区域，以及补正、办理、复核全流程状态留痕与异常登记。

---

## 一、系统概览

### 业务流程

```
  田间管理员              农技员                合作社主任
  ──────────          ──────────            ────────────
  发起采收记录 ──────► 核验预约 ────────► 复核入库
      ▲               分级入库 ────────► 确认销售交接
      │               提交主任                 │
      │                  │                     │
      └─── 异常回传 ─────┘                     ▼
                                         签收完成（流程结束）
```

### 状态说明

| 状态 | 含义 | 当前办理角色 |
| --- | --- | --- |
| **待签收** | 单据等待下一角色签收/办理 | 田间管理员 / 农技员 / 合作社主任 |
| **异常回传** | 农技员发现问题回传至田间管理员补正 | 田间管理员 |
| **签收完成** | 合作社主任确认，流程结束 | -（已归档）|

### 三大可操作区域

1. **📅 采收预约**：田间管理员发起（预约日期、时段、设备、工人） → 农技员核验
2. **📦 分级入库**：农技员录入优等/合格/不合格重量、仓库号 → 主任复核
3. **🚚 销售交接**：主任录入收购方、交接重量、单价 → 自动生成金额并签收

> 补正、办理、复核任何操作都会同步留下：**状态变更 + 证据链接 + 异常原因 + 操作日志**。

---

## 二、数据库初始化

系统使用 **项目内本地 SQLite 文件**，无需额外安装数据库服务。

数据库文件路径：
```
backend/data/harvest.db
```

### 初始化命令

```bash
# 进入后端目录
cd backend

# 首次使用或重置数据时执行：
python init_db.py
```

初始化脚本会完成：

1. ✅ 创建所有业务表（用户、采收记录、操作日志、异常日志）
2. ✅ 创建 5 个演示账号（2 田间管理员 + 2 农技员 + 1 合作社主任）
3. ✅ 生成 24 条月底集中处理的示例采收记录（覆盖不同状态、优先级、临期/逾期）
4. ✅ 生成配套操作日志 + 异常登记，确保一打开就能看到完整流程

> ⚠️ **重置数据**：删除 `backend/data/harvest.db` 后，重新执行初始化脚本即可。

---

## 三、演示账号

| 角色 | 用户名 | 姓名 | 部门 |
| --- | --- | --- | --- |
| 🌱 田间管理员 | `field01` | 张大壮 | 东河种植大队 |
| 🌱 田间管理员 | `field02` | 李丰收 | 西河种植大队 |
| 🔬 农技员 | `tech01` | 王农技 | 农技服务中心 |
| 🔬 农技员 | `tech02` | 赵科学 | 农技服务中心 |
| 🎩 合作社主任 | `director01` | 陈主任 | 合作社管理委员会 |

> 登录页直接点击「演示账号行」即可一键快捷登录。也可在顶部栏切换身份视角，模拟不同角色的业务按钮变化。

---

## 四、常见异常

| 现象 | 原因 | 解决方式 |
| --- | --- | --- |
| 前端 404 / API 请求失败 | 后端未启动 | 按 第五节启动后端服务（端口 8004） |
| CORS 跨域报错 | 前端端口或后端配置未对齐 | 检查 `backend/app/config.py` 的 `cors_origins`，默认已包含 `localhost:3004` |
| 数据库文件不存在 | 未执行初始化 | 执行 `cd backend && python init_db.py` |
| 找不到演示用户 | 数据库未初始化 | 同上，执行初始化脚本 |
| Python `ModuleNotFoundError` | 依赖未安装 | 执行 `pip install -r backend/requirements.txt` |
| 前端端口被占用（3004） | 其他进程占用 | `lsof -i :3004` 找到进程后 kill 掉，或修改 `frontend/package.json` 的端口并同步 CORS |
| 后端端口被占用（8004） | 其他进程占用 | `lsof -i :8004` 找到进程后 kill 掉，或修改 `backend/app/config.py` 的端口 |
| 列表临期/逾期分组刷新丢失 | 浏览器旧缓存 | 硬刷新页面（Cmd+Shift+R），分组逻辑是按当前日期计算，不会实际丢失 |
| 详情页补正后未同步 | 本地缓存状态 | 补正操作会同步写入操作日志，刷新页面或再次进入即可看到最新状态和时间线 |

---

## 五、本地启动方式

### 技术栈

| 层级 | 技术 | 端口 |
| --- | --- | --- |
| 前端 | Next.js 14 (App Router) + React 18 + TypeScript | **3004** |
| 后端 | Python 3.10+ + Litestar + SQLAlchemy + Pydantic v2 | **8004** |
| 数据库 | SQLite（项目本地文件） | - |

### Step 1：启动后端服务（端口 8004）

```bash
cd backend

# 1. 创建虚拟环境（可选，推荐）
python3 -m venv .venv
source .venv/bin/activate   # macOS / Linux

# 2. 安装依赖
pip install -r requirements.txt

# 3. 初始化数据库（仅首次，或需要重置时）
python init_db.py

# 4. 启动后端服务
python run.py
```

启动成功后访问：
- API 健康检查（打开浏览器）：<http://localhost:8004/api/harvest/statistics>
- Swagger 文档（Litestar 自带）：<http://localhost:8004/schema>

### Step 2：启动前端服务（端口 3004）

新开一个终端：

```bash
cd frontend

# 1. 安装依赖
npm install

# 2. 启动开发服务（固定 3004 端口）
npm run dev
```

启动成功后访问：<http://localhost:3004>

### CORS 和请求地址同步说明

1. **前端请求**：使用 Next.js `rewrites` 代理 `/api/*` → `http://localhost:8004/api/*`
   - 配置文件：[frontend/next.config.js](frontend/next.config.js)
   - 前端 API 基础路径：`/api/...`

2. **后端 CORS**：默认放行 `http://localhost:3004` 与 `http://127.0.0.1:3004`
   - 配置文件：[backend/app/config.py](backend/app/config.py) 的 `cors_origins`

3. **端口变更同步**：
   - 改前端端口：修改 `frontend/package.json` 的 `dev` / `start`，并同步到后端 `cors_origins`
   - 改后端端口：修改 `backend/app/config.py` 的 `backend_port`，并同步 `frontend/next.config.js` 的 `destination`

---

## 六、功能清单

### 采收记录列表页（/records）
- ✅ 统计面板：总数 / 待签收 / 异常回传 / 签收完成 / 逾期 / 临期 + 多维分布图
- ✅ 筛选条件：责任人、优先级、截止起止、状态、办理角色、关键字（标题/编号/作物/田块）
- ✅ 筛选条件本地持久化（刷新不丢）
- ✅ 临期 / 逾期 / 正常 / 已完成 四分组，优先级和截止日排序
- ✅ 批量选择 + 按身份批量办理按钮
- ✅ 每 60 秒自动刷新列表数据

### 详情页（/records/[id]）
- ✅ 基础信息栏：编号、状态、当前角色、优先级、截止、作物、田块、三方责任人
- ✅ 流程步骤条（发起 → 农技员处理 → 主任确认 → 签收完成）
- ✅ 采收预约 / 分级入库 / 销售交接 三大区域：独立编辑开关、状态 Pill、可核验
- ✅ 证据链接栏 + 操作备注，每次办理自动留痕
- ✅ 业务按钮随身份变化：
  - **田间管理员**：提交至农技员 / 补正后重新发起 / 保存补正
  - **农技员**：核验+入库并提交主任 / 异常回传（弹窗登记原因与环节）/ 保存补正
  - **合作社主任**：确认签收完成 / 仅复核入库 / 保存补正
- ✅ 操作记录 + 异常时间线合并展示（单据粒度）

### 新建页（/records/new）
- ✅ 田间管理员快速发起，预填常用字段
- ✅ 采收预约区初始化录入

### 全局操作记录（/logs）
- ✅ 全量操作记录，按单据追溯
- ✅ 每 30 秒自动刷新

---

## 七、目录结构

```
trae-123-4/
├── backend/
│   ├── requirements.txt        # Python 依赖
│   ├── run.py                  # 后端启动入口（8004）
│   ├── init_db.py              # 数据库初始化入口
│   ├── data/
│   │   └── harvest.db          # SQLite 文件（首次初始化生成）
│   └── app/
│       ├── config.py           # 端口 & CORS 配置
│       ├── database.py         # SQLAlchemy 引擎/会话
│       ├── models.py           # 数据模型（User/HarvestRecord/OperationLog/ExceptionLog）
│       ├── schemas.py          # Pydantic 请求/响应模型
│       ├── crud.py             # 业务逻辑
│       ├── init_db.py          # 种子数据脚本
│       └── main.py             # Litestar 路由注册
├── frontend/
│   ├── package.json            # 前端依赖，dev 端口 3004
│   ├── tsconfig.json
│   ├── next.config.js          # rewrites 代理 /api → 8004
│   ├── lib/
│   │   ├── types.ts            # TS 类型
│   │   ├── api.ts              # fetch 封装
│   │   ├── auth.tsx            # 身份 + 角色切换 Provider
│   │   └── utils.ts            # 日期/分组/样式工具
│   ├── components/
│   │   └── StatisticsPanel.tsx # 统计面板
│   └── app/
│       ├── globals.css         # 全局样式
│       ├── layout.tsx          # 根布局
│       ├── ClientLayout.tsx    # 登录/侧栏/顶栏/身份切换
│       ├── page.tsx            # 跳转 /records
│       ├── records/
│       │   ├── page.tsx        # 列表页
│       │   ├── new/page.tsx    # 新建页
│       │   └── [id]/page.tsx   # 详情页
│       └── logs/page.tsx       # 全局操作记录
└── README.md
```
