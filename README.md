# 长租公寓 · 批量导入后校验维修工单系统

基于 **TanStack Router (Vite + React) + Python + Litestar + SQLite** 的全栈维修工单校验系统，实现设施报修、师傅接单、验收回访三段主流程的状态联动、队列流转与审计追溯。

---

## 一、业务规则概览

### 1. 核心流转规则
- **设施报修信息不齐** → 工单停留在 **租务队列**，无法派发
- **师傅接单信息不齐** → 工单停留在 **协调队列**，无法关闭
- **验收回访信息不齐** → 工单停留在 **协调队列**，无法关闭
- 信息补齐后，工单才能进入下一队列

### 2. 三段主流程
| 阶段 | 职责角色 | 关键校验字段 |
|------|----------|-------------|
| 设施报修 | 租务专员 | 设施类型、设施名称、故障描述、维修照片、联系人、联系电话 |
| 师傅接单 | 维修协调员 | 维修师傅、接单时间、诊断说明、维修方案、维修前照片、完成标记 |
| 验收回访 | 门店经理 | 回访时间、验收结果、验收后照片、租客签字、满意度评分 |

### 3. 队列拆分
- **租务队列** → 租务专员提交
- **协调队列** → 维修协调员派发
- **经理队列** → 门店经理确认关闭

### 4. 审计轨迹
所有状态变更（待派发 → 处理中 → 已关闭）及信息更新均写入审计轨迹，可追溯每一步的操作人、时间与备注。

### 5. 差异对比
当线上记录与导入来源不一致时，维修工单详情页直接展示**差异字段的具体内容**（线上值 vs 导入值），而非仅显示附件名。

---

## 二、数据库初始化

数据库使用本地 SQLite，文件位置：

```
backend/data/main.db
```

### 初始化方式
首次启动后端服务时会自动执行：
1. 创建所有数据表（用户、工单、报修、接单、回访、审计、差异、导入批次）
2. 插入 3 个演示账号
3. 插入 4 条示例工单（覆盖不同状态、不同信息完整性场景、有差异场景）

如需手动初始化：
```bash
cd backend
python3 -c "from app.seed import seed_all; seed_all()"
```

如需重置数据库：
```bash
rm -f backend/data/main.db
# 重启后端服务即可重新初始化
```

---

## 三、演示账号

所有演示账号的密码均为：**`123456`**

| 用户名 | 角色 | 姓名 | 说明 |
|--------|------|------|------|
| `rental01` | 租务专员 | 王租务 | 负责设施报修提交与信息完善 |
| `coord01` | 维修协调员 | 李协调 | 负责派发工单、师傅接单信息完善 |
| `manager01` | 门店经理 | 张经理 | 负责验收回访与工单关闭确认 |

---

## 四、常见异常说明

| 异常场景 | 提示信息 | 处理方式 |
|----------|---------|----------|
| 设施报修信息不完整 | "设施报修信息不完整，工单停留在租务队列" | 补全报修字段（照片、联系人等）后再派发 |
| 师傅接单信息不完整 | "师傅接单信息不完整，工单停留在协调队列" | 补全接单字段（诊断、方案、照片等）后再关闭 |
| 验收回访信息不完整 | "验收回访信息不完整，工单停留在协调队列" | 补全回访字段（照片、签字、评分等）后再关闭 |
| 线上与导入数据不一致 | 详情页紫色「存在导入差异」卡片，列出所有差异字段 | 人工核验后决定以哪边为准，编辑对应字段 |
| 刷新页面后数据不一致 | 无（所有数据读写同一套 SQLite） | 前端列表/详情/统计/操作记录均请求同一后端 API，自动保持一致 |
| 登录失败 | "用户名或密码错误" | 检查演示账号或使用正确密码 `123456` |
| CORS 跨域被拒绝 | 浏览器控制台 CORS 错误 | 确认前端走 `http://localhost:3007`，后端走 `http://localhost:8007` |

---

## 五、本地启动方式

### 前置条件
- Python 3.9+
- Node.js 18+
- npm 或 pnpm

### 方式一：使用启动脚本（推荐）

**终端 1：启动后端（端口 8007）**
```bash
cd backend
chmod +x start.sh
./start.sh
```

**终端 2：启动前端（端口 3007）**
```bash
cd frontend
chmod +x start.sh
./start.sh
```

### 方式二：手动启动

**后端服务（端口 8007）**
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python run.py
```
后端启动后访问：<http://localhost:8007/api/health>

**前端服务（端口 3007）**
```bash
cd frontend
npm install
npm run dev
```
前端启动后访问：<http://localhost:3007>

### CORS 与请求地址
- 后端已配置 CORS 白名单：`http://localhost:3007`
- 前端 API 请求基地址：`http://localhost:8007`（通过 `__API_BASE__` 全局变量注入）
- 如需修改端口，请同步修改：
  - 后端：`backend/run.py` 中的 `port=8007`
  - 后端：`backend/app/main.py` 中 `CORSConfig.allow_origins`
  - 前端：`frontend/app.config.ts` 中的 `defineConfig.vite.server.port`
  - 前端：`frontend/app.config.ts` 中的 `__API_BASE__`

---

## 六、功能清单

### 1. 工作台（/dashboard）
- 工单总数、待派发、处理中、已关闭统计卡片
- 按优先级分布、按队列分布可视化
- 信息不齐与差异告警卡片

### 2. 维修工单列表（/work-orders）
- 关键字搜索（工单号、房间、设施）
- 状态筛选（待派发 / 处理中 / 已关闭）
- 优先级筛选（紧急 / 高 / 中 / 低）
- 所属队列筛选（租务 / 协调 / 经理）
- 异常标记展示（报修不齐 / 接单不齐 / 回访不齐 / 有差异）

### 3. 维修工单详情（/work-orders/:id）
- 基本信息与状态流转按钮
- 设施报修模块：可编辑、可核验、异常联动提示
- 师傅接单模块：可编辑、可核验、异常联动提示
- 验收回访模块：可编辑、可核验、异常联动提示
- 线上与导入差异字段对比（紫色卡片，左右对比）
- 审计轨迹时间线（所有操作、状态变更）

### 4. 批量导入（/batch-import）
- JSON 数组格式批量录入
- 内置 3 条示例数据（含 1 条带差异）
- 导入批次记录列表
- 导入成功/失败统计与错误详情
- 导入后自动触发校验规则，标注信息是否完整

---

## 七、技术栈

| 层级 | 技术 | 版本 |
|------|------|------|
| 前端框架 | Vite + React 18 | 5.4 / 18.3 |
| 前端路由 | TanStack Router | 1.82 |
| 前端样式 | Tailwind CSS (CDN) | 3.4 |
| 后端框架 | Litestar | 2.12 |
| 后端运行 | Uvicorn | 0.30 |
| 数据验证 | Pydantic | 2.9 |
| ORM | SQLAlchemy | 2.0 |
| 数据库 | SQLite | 本地文件 |

---

## 八、目录结构

```
.
├── backend/                     # Python + Litestar 后端
│   ├── app/
│   │   ├── __init__.py
│   │   ├── db.py               # 数据库模型（SQLAlchemy）
│   │   ├── main.py             # Litestar 入口 + 所有路由
│   │   ├── schemas.py          # Pydantic 请求/响应模型
│   │   └── seed.py             # 初始化 & 演示数据
│   ├── data/
│   │   └── main.db             # SQLite 数据库（首次启动生成）
│   ├── requirements.txt
│   ├── run.py
│   └── start.sh
├── frontend/                    # Vite + React + TanStack Router 前端
│   ├── src/
│   │   ├── components/         # 通用组件
│   │   ├── lib/api.ts          # API 请求封装
│   │   ├── pages/              # 页面组件
│   │   │   ├── LoginPage.tsx         # 登录页
│   │   │   ├── DashboardPage.tsx     # 工作台
│   │   │   ├── WorkOrdersPage.tsx   # 工单列表
│   │   │   ├── WorkOrderDetailPage.tsx # 工单详情
│   │   │   └── BatchImportPage.tsx # 批量导入
│   │   ├── main.tsx
│   │   └── routeTree.tsx       # TanStack Router 路由树
│   ├── index.html
│   ├── package.json
│   ├── tsconfig.json
│   ├── vite.config.ts
│   └── start.sh
└── README.md
```
