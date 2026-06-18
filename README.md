# 证券营业部-月底集中处理交易核查单系统

理财顾问（登记员）、合规专员（审核主管）、营业部经理（复核负责人）分工协作处理月底交易核查单。
状态围绕交易核查单本身推进：**待派发 → 处理中 → 已关闭**。
每次状态变更都会在 SQLite 中留下审计记录，刷新后可以继续办理。

> 技术栈：前端 Lit + Vite；后端 Python Litestar + SQLAlchemy；SQLite 项目内本地文件。

---

## 📁 目录结构

```
.
├── backend/
│   ├── app/
│   │   ├── api/                 # Litestar 路由（auth / users / orders）
│   │   ├── core/                # 配置 / 数据库 / 鉴权 / 工具
│   │   ├── data/                # SQLite 数据文件目录
│   │   │   └── verification.db  # 执行 init_db.py 后生成
│   │   ├── models/              # SQLAlchemy 模型
│   │   ├── schemas/             # Pydantic 请求 / 响应 Schema
│   │   └── main.py              # Litestar 入口
│   ├── init_db.py               # SQLite 初始化 + 演示数据脚本
│   └── requirements.txt
└── frontend/
    ├── index.html
    ├── vite.config.js           # 已配置代理 /api → http://localhost:8002
    ├── package.json
    └── src/
        ├── app.js               # 根组件 + 简易 hash 路由
        ├── api.js               # fetch 封装 + 接口地址
        ├── styles/main.css
        ├── components/
        └── pages/
            ├── login-page.js
            ├── orders-page.js       # 统计卡 + 列表 + 筛选 + 批量
            └── order-detail-page.js # 流转步骤 + 业务按钮 + 审计轨迹
```

---

## 🔌 端口 / CORS 白名单 / 接口地址

| 层级 | 端口 | 说明 |
|---|---|---|
| 前端 Vite | **3002** | http://localhost:3002 |
| 后端 Litestar | **8002** | http://localhost:8002 |
| OpenAPI 文档 | 8002 | http://localhost:8002/schema |
| 健康检查 | 8002 | http://localhost:8002/health |

**CORS 白名单**（已在 `backend/app/core/config.py` 中配置）：

- `http://localhost:3002`
- `http://127.0.0.1:3002`

前端开发时 `/api` 请求会由 Vite 代理到 `http://localhost:8002`，避免跨域问题，参见 [vite.config.js](file:///Users/kuzhiluoya/Desktop/zqzl/yannis3213/trae-123-2/frontend/vite.config.js)。

所有业务接口均以 `/api` 开头，核心接口如下：

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/api/auth/login` | 登录，返回 token + 当前用户信息 |
| GET | `/api/auth/me` | 当前用户信息 |
| GET | `/api/users/registrars` | 登记员（理财顾问）列表（用于派发） |
| GET | `/api/orders/stats` | 统计卡数据（按当前身份聚合） |
| GET | `/api/orders/?scope=&keyword=&status=&exception_type=&warning=&page=&page_size=` | 交易核查单列表（后端按身份过滤可见范围） |
| POST | `/api/orders/` | 新建交易核查单（异常入口，仅主管/经理可创建） |
| GET | `/api/orders/{id}` | 核查单详情 + 审计轨迹 + 当前身份允许动作列表 |
| PUT | `/api/orders/{id}` | 编辑基础信息 / 处理记录（严格按身份限制字段） |
| POST | `/api/orders/{id}/assign` | 派发：待派发 → 处理中（经理/主管） |
| POST | `/api/orders/{id}/submit-supervisor` | 登记员提交 → 合规专员审核 |
| POST | `/api/orders/{id}/reject-registrar` | 合规退回 → 登记员补正 |
| POST | `/api/orders/{id}/submit-manager` | 合规提交 → 营业部经理复核 |
| POST | `/api/orders/{id}/reject-supervisor` | 经理退回 → 合规重新审核 |
| POST | `/api/orders/{id}/archive` | 经理复核归档：处理中 → 已关闭 |
| POST | `/api/orders/batch` | 批量派发 / 批量归档 |
| GET | `/api/orders/{id}/audit` | 单独查询审计轨迹 |

---

## 👤 演示账号（密码统一为 `123456`）

| 账号 | 角色 | 角色代码 | 说明 |
|---|---|---|---|
| `advisor1` | **交易核查登记员**（理财顾问：张伟） | `registrar` | 补正登记、提交合规审核 |
| `advisor2` | **交易核查登记员**（理财顾问：李娜） | `registrar` | 补正登记、提交合规审核 |
| `compliance1` | **交易核查审核主管**（合规专员：王磊） | `supervisor` | 办理审核、退回复核、提交经理 |
| `manager1` | **证券营业部复核负责人**（经理：赵敏） | `manager` | 派发任务、复核、归档、完整数据可见 |

---

## 🔄 流转 & 岗位分工

- **登记员（理财顾问）**：补正异常原因、证据材料、登记员记录；仅可看到自己名下的核查单，流转按钮按「我待处理 / 我已处理」筛选。
- **审核主管（合规专员）**：审核登记员材料、可退回登记员继续补正、也可提交营业部经理；可看到待派发和自己名下的核查单。
- **复核负责人（营业部经理）**：派发、复核前可同时看到理财顾问和合规专员的完整记录、可退回合规、可最终归档关闭；全局可见。

**状态机（始终围绕交易核查单本身）**：

```
  待派发 ──派发──▶ 处理中 ──登记员补正──▶ 提交合规 ──退回──▶ 登记员补正
                      │                              │
                      │                              └─▶ 提交经理 ──退回──▶ 合规重审
                      │                                              │
                      └──────────────────────────────────────────────└─▶ 复核归档 ──▶ 已关闭
```

**到期预警**（针对截止日期 `deadline_at`）：

| 等级 | 触发条件 | UI 标识 |
|---|---|---|
| 正常 | 截止日期 > 2 天 | 绿色 `正常` |
| 临期 | 剩余 ≤ 2 天 且 未关闭 | 黄色 `临期` |
| 逾期 | 截止日期已过 且 未关闭 | 红色 `逾期` |

超时会落到当前 `current_handler_id` 对应的责任人。

---

## 🚀 本地启动命令

### 1. 后端（端口 8002）

```bash
cd backend

# 仅首次需要，创建虚拟环境并安装依赖
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

# 仅首次（或需要重置数据时）执行：生成 SQLite 文件 + 演示账号 + 演示核查单
python init_db.py
# 完成后将生成：backend/app/data/verification.db

# 启动 Litestar 服务（监听 8002）
python -m app.main
# 或：uvicorn app.main:app --host 0.0.0.0 --port 8002 --reload
```

健康检查：`curl http://localhost:8002/health` → `{"status":"ok", ...}`

### 2. 前端（端口 3002）

```bash
cd frontend

# 仅首次需要
npm install   # 或 pnpm i / yarn

npm run dev   # 启动 Vite 开发服务，访问 http://localhost:3002
```

登录后即可按对应身份体验：

- 经理 `manager1`：**新建核查单 → 派发 → 全程看到理财顾问/合规记录 → 复核归档**
- 合规 `compliance1`：**审核登记员补正 → 退回或提交经理**
- 登记员 `advisor1`：**补正证据/记录 → 提交合规**

### 异常入口体验路径

1. 以 `manager1` 登录 → 列表右上角「＋ 新建交易核查单」
2. 填写客户姓名、资金账号、异常类型（系统预设 5 类：大额异常、频繁买卖、关联账户、可疑资金、合规风控）
3. 可选立即派发登记员，或提交后在列表中使用「批量派发」
4. 以对应登记员/合规/经理账号接力进入详情页推进，审计轨迹自动留痕
5. 刷新浏览器后重新进入详情页，核查单当前状态、处理人、版本、备注保持可继续办理

---

## 🗄️ SQLite 主要表

- `users`：账号（username/password/role/full_name/department）
- `verification_orders`：交易核查单（单号、客户、异常类型、原因、证据、状态、截止时间、三段处理记录、四类处理人 ID、版本号等）
- `audit_logs`：审计轨迹（操作人、角色、动作、原状态、新状态、备注、时间）

每次更新、流转都会使 `version` +1，并写入一条 `audit_logs`。
