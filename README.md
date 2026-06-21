# SaaS客户成功团队-月底集中处理需求跟踪单系统

围绕 SaaS 客户成功团队需求反馈场景构建的一体化需求跟踪单管理系统，将登记、过程核验、复核归档集中在可操作区域，状态回写、审计轨迹、批量结果统一按「需求跟踪单」主线命名，避免散落在通知和导出中。

---

## 📋 目录

- [技术栈](#技术栈)
- [目录结构](#目录结构)
- [SQLite 初始化](#sqlite-初始化)
- [演示账号](#演示账号)
- [异常入口](#异常入口)
- [本地运行说明](#本地运行说明)
- [需求跟踪单状态流转](#需求跟踪单状态流转)
- [核心功能与命名统一](#核心功能与命名统一)
- [CORS 与接口地址](#cors-与接口地址)

---

## 技术栈

| 层级 | 技术 | 端口 |
|------|------|------|
| 前端 | React 18 + Vite + React Router v6 + Ant Design 5 + Axios + Day.js | **3005** |
| 后端 | Python 3 + Flask + Flask-CORS + Flask-SQLAlchemy + PyJWT | **8005** |
| 数据库 | SQLite (本地文件：`backend/demand_tracking.db`) | - |

---

## 目录结构

```
trae-123-5/
├── backend/                              # Flask 后端 (端口 8005)
│   ├── app.py                            # 主应用入口
│   ├── models.py                         # 数据模型 (User/DemandTicket/TicketTimeline/BatchResult)
│   ├── init_db.py                        # SQLite 初始化脚本（含演示数据）
│   ├── requirements.txt                  # Python 依赖
│   ├── .env.example                      # 环境变量示例
│   ├── demand_tracking.db                # SQLite 数据库文件
│   └── routes/
│       ├── __init__.py
│       ├── auth.py                       # 登录/Token 验证
│       ├── users.py                      # 用户接口
│       └── tickets.py                    # 需求跟踪单核心接口
│
├── frontend/                             # React 前端 (端口 3005)
│   ├── package.json
│   ├── vite.config.js                    # Vite 配置 (server.port=3005)
│   ├── index.html
│   └── src/
│       ├── main.jsx                      # 入口 + AntD 中文语言包
│       ├── App.jsx                       # 路由守卫与路由配置
│       ├── index.css
│       ├── api/index.js                  # Axios 封装 (baseURL=http://localhost:8005/api)
│       ├── utils/
│       │   ├── auth.js                   # Token/用户信息存取
│       │   ├── constants.js              # 状态/角色/优先级枚举、演示账号
│       │   └── date.js                   # 临期/逾期判断
│       ├── components/
│       │   ├── Layout.jsx                # 主框架（侧边栏+顶栏）
│       │   ├── TicketTimeline.jsx        # 处理步骤时间线
│       │   ├── TicketRectifyForm.jsx     # 补正表单（状态/证据/异常原因）
│       │   └── AuditTrail.jsx            # 审计轨迹列表
│       └── pages/
│           ├── Login.jsx                 # 登录页
│           ├── Dashboard.jsx             # 统计概览
│           ├── TicketList.jsx            # 需求跟踪单列表（临期/逾期分组）
│           ├── TicketDetail.jsx          # 需求跟踪单详情（处理顺序+操作区）
│           └── BatchResult.jsx           # 批量操作结果
│
└── README.md
```

---

## SQLite 初始化

> 数据库文件已预置：`backend/demand_tracking.db`，包含 5 个用户、6 条需求跟踪单、27 条审计轨迹。

### 重置数据库

如需重新初始化（清空数据后重新创建演示数据），执行以下步骤：

```bash
cd backend

# 1. 安装 Python 依赖（如未安装）
pip3 install -r requirements.txt

# 2. 删除旧数据库（可选）
rm -f demand_tracking.db

# 3. 运行初始化脚本（创建表结构 + 演示账号 + 样例需求跟踪单）
python3 init_db.py
```

初始化脚本会自动完成：
1. 创建 4 张核心表：`users`、`demand_tickets`、`ticket_timeline`、`batch_results`
2. 插入 5 个演示账号（见下节）
3. 插入 6 条样例需求跟踪单，覆盖三种状态：
   - **待补正**（2 条，含异常原因，驳回回流场景）
   - **复核中**（2 条，含办理证据，待负责人确认）
   - **已办结**（2 条，含完整审计轨迹，归档前状态）
4. 为每条样例生成对应的完整审计轨迹（登记→补正→提交办理→办理完成→复核等）

### 数据模型说明

| 表名 | 说明 | 关键字段 |
|------|------|---------|
| **users** | 用户表 | username, password(加密), role(角色中文值), name |
| **demand_tickets** | 需求跟踪单主表 | ticket_no(单号), status(中文状态), due_date(截止日期), csm_id/delivery_id/leader_id, evidence_urls(JSON), anomaly_reason(异常原因) |
| **ticket_timeline** | 需求跟踪单审计轨迹 | ticket_id, action(操作类型中文值), operator_role, status_before, status_after, remark, evidence, anomaly_reason |
| **batch_results** | 批量操作结果 | action, total_count, success_count, fail_count, results(JSON) |

> **所有状态、角色均采用中文值存储**，与前端显示完全一致，无需二次转换，确保状态回写不另起一套口径。

---

## 演示账号

| 用户名 | 密码 | 角色 | 姓名 | 职责 |
|--------|------|------|------|------|
| `csm01` | `123456` | CSM客户成功经理 | 张三 | 登记需求跟踪单、补正信息、提交给交付顾问 |
| `csm02` | `123456` | CSM客户成功经理 | 赵六 | 同上（备用） |
| `delivery01` | `123456` | DELIVERY交付顾问 | 李四 | 办理需求跟踪单、上传证据、提交复核 |
| `delivery02` | `123456` | DELIVERY交付顾问 | 孙七 | 同上（备用） |
| `leader01` | `123456` | LEADER客户成功负责人 | 王五 | 复核需求跟踪单（通过/驳回）、归档 |

### 登录使用提示

1. 打开 `http://localhost:3005/login`
2. 在登录页底部「演示账号」区域点击对应角色卡片，一键填入账号密码
3. 点击登录即可进入系统，不同角色看到的操作按钮不同（权限隔离）

---

## 异常入口

系统中所有异常流程均通过「**异常原因**」字段串联，以下是进入异常状态的入口：

### 1. 复核驳回（负责人操作）→ 状态回退到「待补正」

- **位置**：需求跟踪单详情页 → 负责人在「复核中」状态下，点击「**复核驳回**」
- **触发条件**：必须填写异常原因（前端校验必填，后端同样校验）
- **效果**：
  - 状态：`复核中` → `待补正`
  - 当前处理人：回到原 CSM 客户成功经理
  - 审计轨迹：新增一条「复核驳回」记录，**携带异常原因**
  - 主表 `anomaly_reason` 字段同步写入异常原因

### 2. 补正表单中主动标记异常（CSM 操作）

- **位置**：需求跟踪单详情页 → 「待补正」状态 → 补正表单中的「异常原因」输入框
- **用途**：说明补正原因或遇到的特殊情况，该内容会同步写入审计轨迹和主表

### 3. 异常原因在界面中的展示

- **列表页**：鼠标悬停在「待补正」状态 Tag 上，Tooltip 显示异常原因摘要
- **详情页**：
  - 顶部基本信息卡片单独展示「异常原因」区块（高亮显示）
  - 「审计轨迹」表格的「异常原因」列，每条记录单独展示
  - 时间线组件中驳回/补正节点显示异常原因图标

### 4. 异常原因在 SQLite 中的存储位置

```sql
-- 需求跟踪单主表：当前最新异常原因
SELECT ticket_no, status, anomaly_reason FROM demand_tickets WHERE status = '待补正';

-- 审计轨迹表：每次操作关联的异常原因（历史回溯）
SELECT action, operator_name, anomaly_reason, created_at
FROM ticket_timeline
WHERE ticket_id = 1 AND anomaly_reason IS NOT NULL
ORDER BY created_at;
```

> 通过 `ticket_timeline` 表可以完整还原异常的来龙去脉（谁、何时、因何原因驳回/补正），结合 `demand_tickets` 主表的当前状态，SQLite 即可串起补正、办理、复核和异常原因的完整链路。

---

## 本地运行说明

### 前置条件

- Python 3.8+（建议 3.10+）
- Node.js 16+（建议 18+）和 npm
- 本地 3005 和 8005 端口未被占用

---

### 第一步：启动后端（端口 8005）

```bash
# 进入后端目录
cd /Users/kuzhiluoya/Desktop/zqzl/yannis3213/trae-123-5/backend

# （推荐）创建虚拟环境
python3 -m venv venv
source venv/bin/activate   # macOS/Linux
# venv\Scripts\activate    # Windows

# 安装依赖
pip3 install -r requirements.txt

# 初始化数据库（如未初始化，或需要重置演示数据）
python3 init_db.py

# 启动 Flask 服务
python3 app.py
```

后端启动成功输出：

```
需求跟踪系统后端启动中...
服务地址: http://0.0.0.0:8005
健康检查: http://0.0.0.0:8005/api/health
CORS 允许: http://localhost:3005
==================================================
 * Serving Flask app 'app'
 * Running on http://0.0.0.0:8005
```

**验证后端**：浏览器打开 [http://localhost:8005/api/health](http://localhost:8005/api/health)，应返回：

```json
{"code":200,"message":"服务运行正常","data":{"status":"ok","service":"demand-tracking-backend","version":"1.0.0"}}
```

---

### 第二步：启动前端（端口 3005）

打开新的终端窗口，执行：

```bash
# 进入前端目录
cd /Users/kuzhiluoya/Desktop/zqzl/yannis3213/trae-123-5/frontend

# 安装依赖（首次运行）
npm install

# 启动 Vite 开发服务器
npm run dev
```

前端启动成功输出：

```
VITE v5.x.x  ready in xxx ms
➜  Local:   http://localhost:3005/
➜  Network: http://x.x.x.x:3005/
```

**访问前端**：浏览器打开 [http://localhost:3005](http://localhost:3005)，跳转到登录页，使用 [演示账号](#演示账号) 登录。

---

### 一键启动（可选）

如需同时启动前后端，可在两个终端分别运行上述命令，或使用项目根目录执行：

```bash
# 终端 1 - 后端
cd backend && source venv/bin/activate && python3 app.py

# 终端 2 - 前端
cd frontend && npm run dev
```

---

## 需求跟踪单状态流转

```
                    ┌──────────────────────────────────────────────────┐
                    │                                                  ▼
  ┌──────┐    ┌──────────┐    提交办理    ┌──────────┐   办理完成   ┌──────────┐
  │ 登记 │───▶│  待补正  │───────────────▶│  办理中  │─────────────▶│  复核中  │
  └──────┘    └──────────┘                └──────────┘              └────┬─────┘
               ▲      ▲                                                  │
               │      │                                          通过    │    驳回
               │      │ （补正信息完善后也可直接提交办理）                  │        │
               │      │                                          ▼        ▼
               │      └──────────────────────────────────────┐  ┌──────────┐
               │                                             │  │  已办结  │──┐
               │                                             │  └──────────┘  │
               │                                             │        │        │
               └──────────────────────复核驳回（附异常原因）────┘        │ 归档   │
                                                                        ▼        │
                                                                  ┌──────────┐   │
                                                                  │  已归档  │   │
                                                                  └──────────┘   │
                                                                                 │
                                                       （样例数据覆盖的流转路径）
```

### 处理顺序与角色分工

需求跟踪单详情页的**时间线组件**按以下顺序可视化流转过程，详情看得出处理顺序：

| 步骤 | 操作 | 执行角色 | 状态变化 | 审计轨迹自动写入 |
|------|------|---------|---------|-----------------|
| 1 | 登记 | CSM客户成功经理 | (无) → 待补正 / 办理中 | ✓ 操作人、备注、证据 |
| 2 | 补正（可多次） | CSM客户成功经理 | 待补正 → 待补正 | ✓ 补正内容、异常原因 |
| 3 | 提交办理 | CSM客户成功经理 | 待补正 → 办理中 | ✓ 转交记录 |
| 4 | 办理完成 | DELIVERY交付顾问 | 办理中 → 复核中 | ✓ 办理证据附件 |
| 5a | 复核通过 | LEADER客户成功负责人 | 复核中 → 已办结 | ✓ 复核意见 |
| 5b | 复核驳回 | LEADER客户成功负责人 | 复核中 → 待补正 | ✓ **异常原因（必填）** |
| 6 | 归档 | CSM / LEADER | 已办结 → 已归档 | ✓ 归档备注 |

### 状态回写口径统一原则

- 所有页面（列表、详情、统计、批量结果）的状态名称、颜色、含义**完全一致**，使用同一套中文值常量
- 状态变化发生时**同时写两个地方**：
  1. `demand_tickets.status` 主表字段（当前状态）
  2. `ticket_timeline` 审计轨迹新增一条记录（`status_before` → `status_after`）
- 审计轨迹是状态变化的「账本」，主表状态是审计轨迹的「余额」

---

## 核心功能与命名统一

系统严格按照「**需求跟踪单**」这条主线命名所有模块，确保不散落：

| 功能区域 | 命名规范（均围绕需求跟踪单） | 说明 |
|---------|----------------------------|------|
| 列表页 | 需求跟踪单列表 | 按临期/逾期分组，刷新后分组不丢失（基于当前日期实时计算） |
| 详情页 | 需求跟踪单详情 | 顶部信息卡片 + 处理步骤时间线 + 可操作区 + 审计轨迹 |
| 统计卡片 | 需求跟踪单统计 | 待补正/办理中/复核中/已办结/临期/逾期 数量 |
| 批量页 | 需求跟踪单批量结果 | 批量提交办理、批量复核通过、批量归档的结果明细 |
| 审计轨迹 | 需求跟踪单审计轨迹 | 每条状态变更的操作人、时间、原因、证据，按需求跟踪单查询 |
| 状态口径 | 同一套中文状态 | 待补正、办理中、复核中、已办结、已归档（5 个状态，全系统统一） |

### 临期/逾期分组刷新不丢失

- **临期**：截止日期 <= 今天 + 3 天（且未逾期）
- **逾期**：截止日期 < 今天
- **正常**：截止日期 > 今天 + 3 天

> 分组逻辑在前端 `utils/date.js` 和后端 `routes/tickets.py` 中各实现一份，前后端一致，刷新列表时由后端返回 `date_group` 字段，前端直接按此字段分组展示，确保刷新后分组永不丢失。

### 详情页继续补正

在需求跟踪单详情页，只要状态为「待补正」，补正表单始终可见并可操作，支持：
- 补正基本信息（标题、客户、联系人、需求描述、优先级、截止日期）
- 重新指定交付顾问
- 上传或补充证据附件
- 填写异常原因说明
- **勾选「补正后立即提交办理」**：信息完善后直接流转到「办理中」，无需额外点提交

---

## CORS 与接口地址

### CORS 配置（后端）

后端 `backend/app.py` 中已配置跨域白名单：

```python
CORS(app, resources={
    r"/api/*": {
        "origins": [
            "http://localhost:3005",
            "http://127.0.0.1:3005"
        ],
        "methods": ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
        "allow_headers": ["Content-Type", "Authorization", "X-Requested-With"],
        "expose_headers": ["Content-Type", "Authorization"],
        "supports_credentials": True,
        "max_age": 3600
    }
})
```

仅允许前端 `3005` 端口访问，符合题目要求。

### 接口地址（前端）

前端 `frontend/src/api/index.js` 中配置：

```javascript
const request = axios.create({
  baseURL: 'http://localhost:8005/api',
  timeout: 15000
})
```

所有接口统一走 `/api` 前缀，后端端口 **8005**。

### 核心接口清单

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/auth/login` | 登录 |
| GET | `/api/demand-tickets` | 需求跟踪单列表（分页、筛选、临期/逾期分组） |
| GET | `/api/demand-tickets/statistics` | 需求跟踪单统计 |
| GET | `/api/demand-tickets/<id>` | 需求跟踪单详情（含审计轨迹） |
| POST | `/api/demand-tickets` | 需求跟踪单登记（新建） |
| PUT | `/api/demand-tickets/<id>/rectify` | 需求跟踪单补正（支持 submit_now） |
| PUT | `/api/demand-tickets/<id>/submit-delivery` | 提交给交付顾问 |
| PUT | `/api/demand-tickets/<id>/complete-delivery` | 交付顾问办理完成（需证据） |
| PUT | `/api/demand-tickets/<id>/review` | 负责人复核（通过/驳回+异常原因） |
| PUT | `/api/demand-tickets/<id>/archive` | 归档 |
| POST | `/api/demand-tickets/batch` | 需求跟踪单批量操作 |
| GET | `/api/batch-results/<batch_id>` | 需求跟踪单批量结果详情 |
| GET | `/api/health` | 健康检查 |

> 所有接口命名围绕「demand-tickets / 需求跟踪单」，与前端页面命名一致，状态口径一致，审计轨迹记录完整。

---

## 常见问题

**Q1：数据库文件可以删除后重新生成吗？**
可以，删除 `backend/demand_tracking.db` 后运行 `python3 init_db.py` 即可重新初始化（所有演示数据将重新生成）。

**Q2：前端访问后端提示 CORS 错误？**
确认后端使用 `python3 app.py` 启动（不是其他方式），且浏览器访问的是 `http://localhost:3005`（不是 127.0.0.1 或其他端口）。

**Q3：如何调整临期天数？**
前后端各改一处：
- 后端 `backend/routes/tickets.py` 中 `get_date_info()` 函数的 `timedelta(days=3)`
- 前端 `frontend/src/utils/date.js` 中 `URGENT_DAYS = 3`

**Q4：Token 过期时间？**
默认 24 小时，修改 `backend/routes/auth.py` 中 `timedelta(hours=24)`。
