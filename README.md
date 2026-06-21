# 连锁药房-历史记录追溯处方订单系统

Chain Pharmacy Prescription Order Tracing System

基于 **Astro + React Islands + Python + Starlette + SQLite** 构建的连锁药房处方订单历史追溯系统。面向月底处方审核集中冒头场景，聚焦历史记录追溯、当场补正跑通，以「处方订单」为核心命名基准贯穿列表、详情、批量结果、审计轨迹。

---

## 目录结构

```
trae-123-3/
├── backend/                    # Python + Starlette 后端
│   ├── app/
│   │   ├── __init__.py
│   │   ├── main.py             # Starlette 入口 & 路由注册
│   │   ├── database.py         # SQLite 连接 & 建表
│   │   ├── auth.py             # JWT 鉴权 & 密码哈希
│   │   ├── seed_data.py        # 演示数据填充脚本
│   │   └── routes/
│   │       ├── __init__.py
│   │       ├── orders.py       # 处方订单：列表/详情/记录/状态/批量
│   │       ├── audit.py        # 审计轨迹
│   │       └── business.py     # 处方审核 / 药品拣配 / 顾客取药
│   ├── scripts/
│   │   └── init-db.py          # 一键初始化数据库（建表+演示数据）
│   ├── requirements.txt
│   └── pharmacy.db             # 运行后生成的 SQLite 文件
└── frontend/                   # Astro + React Islands 前端
    ├── astro.config.mjs        # 端口 3003 + /api 代理到 8003
    ├── package.json
    ├── tsconfig.json
    └── src/
        ├── layouts/Layout.astro
        ├── styles/global.css
        ├── lib/api.ts          # 接口封装 & 类型定义
        ├── components/         # React Islands（所有交互逻辑）
        │   ├── AuthContext.tsx
        │   ├── AppLayout.tsx
        │   ├── LoginForm.tsx
        │   ├── OrderList.tsx
        │   ├── OrderDetail.tsx
        │   ├── PrescriptionReview.tsx
        │   ├── DrugPicking.tsx
        │   ├── CustomerPickup.tsx
        │   └── AuditLog.tsx
        └── pages/              # Astro 页面
            ├── index.astro
            ├── login.astro
            ├── orders/[id].astro
            ├── review.astro
            ├── picking.astro
            ├── pickup.astro
            └── audit.astro
```

---

## 快速启动

### 1. 数据库初始化

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt

# 建表 + 填充演示数据
python3 scripts/init-db.py
```

### 2. 启动后端（端口 8003）

```bash
cd backend
source .venv/bin/activate
python3 -m uvicorn app.main:app --host 0.0.0.0 --port 8003
```

后端健康检查：<http://localhost:8003/health>

### 3. 启动前端（端口 3003）

```bash
cd frontend
npm install
npm run dev
```

前端 `astro.config.mjs` 已配置 `/api/*` 代理到 `http://localhost:8003`，CORS 也仅允许 `http://localhost:3003`，保持同源请求体验。

打开 <http://localhost:3003> 即可使用。

---

## 演示账号

| 用户名 | 密码 | 角色 | 说明 |
|---|---|---|---|
| `registrar01` | `123456` | 处方登记员 (李登记) | 发起补正、补充记录、重新提交 |
| `auditor01` | `123456` | 处方审核主管 (孙主任) | 分派办理、审核通过/不通过、退回补正、批量分派 |
| `reviewer01` | `123456` | 连锁药房复核负责人 (王复核) | 复核归档/驳回、登记回访、批量归档 |
| `manager01` | `123456` | 区域经理 (钱经理) | 只读全局视角，可查看门店店员+执业药师记录 |
| `clerk01` | `123456` | 门店店员 (张店员) | 药品拣配、顾客取药 |
| `pharmacist01` | `123456` | 执业药师 (赵药师) | 处方审核查看、药品拣配 |

---

## 三类岗位权限矩阵

| 动作 / 角色 | 处方登记员 | 处方审核主管 | 连锁复核负责人 | 区域经理 | 门店店员 | 执业药师 |
|---|:---:|:---:|:---:|:---:|:---:|:---:|
| 查看处方订单 | ✅（门店） | ✅ | ✅ | ✅（全部） | ✅（门店） | ✅（门店） |
| 分派办理 | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ |
| 审核通过/不通过 | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ |
| 退回补正 | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ |
| 重新提交 | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| 补充原始/补录记录 | ✅ | ❌ | ❌ | ❌ | ✅ | ❌ |
| 复核归档 | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ |
| 登记回访 | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ |
| 批量分派 | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ |
| 批量归档 | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ |
| 查看店员+药师操作轨迹 | ❌ | ✅ | ✅ | ✅ | ❌ | ✅ |
| 处方审核模块 | ❌ | ✅ | ✅ | ✅ | ❌ | ✅ |
| 药品拣配模块 | ✅ | ❌ | ❌ | ✅ | ✅ | ✅ |
| 顾客取药模块 | ✅ | ❌ | ❌ | ✅ | ✅ | ❌ |
| 确认取药 | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ |
| 退回取药 | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ |

---

## 处方订单状态流转

```
待分派 (pending_assign)
    │
    ├── 处方审核主管 [分派] ──→ 已转办 (transferred)
    │                              │
    │                              ├── [审核通过] ──→ 待复核 (pending_review)
    │                              │                      │
    │                              │                      ├── 连锁复核 [归档] ──→ 已回访 (followed_up)
    │                              │                      └── [驳回] ──→ 已转办
    │                              │
    │                              └── [退回补正] / [审核不通过]
    │                                     │
    │                                     ▼
    └──── 返回 ←──── [重新提交] ←── 退回补正 (correction_requested)
                                       （处方登记员/门店店员 可补充记录）

业务模块联动：
├── 药品拣配：执业药师/门店店员 可标记拣配（不改变主状态）
├── 顾客取药：门店店员 可确认取药（待复核 → 已回访）
└── 退回取药：门店店员 可登记退回

所有状态变更均写入 audit_trails，保证审计可追溯
```

列表筛选保留：**待分派 / 已转办 / 退回补正 / 待复核 / 已回访 / 全部**。

---

## 演示数据组织

以处方订单为命名基准，共 **13 条**订单，按状态覆盖 + 4 种异常场景组织：

| 订单号 | 状态 | 异常标记 | 门店 | 说明 |
|---|---|---|---|---|
| RX202606150001 ~ 0003 | 待分派 | — | 中心大药房总店 | 正常待分派（门店店员可见） |
| RX202606150004 ~ 0006 | 已转办 | 缺证据/逾期 | 中心大药房总店 | 订单5缺身份证复印件，订单6已逾期 |
| RX202606150007 ~ 0009 | 已回访 | — | 中心大药房总店 | 全流程跑完：拣配+取药+回访+归档 |
| RX202606150010 | 退回补正 | — | 中心大药房总店 | 缺血糖监测记录，已补录 |
| RX202606160011 | 已转办 | ⏰ 逾期 | 中心大药房朝阳店 | 处方已逾期（门店2数据，仅门店2角色可见） |
| RX202606160012 | 退回补正 | — | 中心大药房朝阳店 | 处方日期与诊断时间矛盾，已补录 |
| RX202606160013 | 待复核 | 🔀 状态冲突 | 中心大药房朝阳店 | 审核通过但药品未全部拣配（2/3） |

**原始记录 / 补录记录** 在处方订单详情中**左右分栏呈现**，每条均包含：来源、提交时间、提交人三项。

**拣配/取药/回访/补正** 全部写入 `audit_trails` 表，并联动更新 `prescription_orders.status`，保证数据一致性。

---

## 业务模块

所有业务模块均可一键回到处方订单详情：

1. **处方审核** (`/review`)：左列表右详情，支持审核通过/不通过
2. **药品拣配** (`/picking`)：按处方逐项勾选拣配，实时显示进度
3. **顾客取药** (`/pickup`)：身份核验 + 取药登记 + 退回登记

每个模块底部均提供「返回处方订单详情」链接，保持数据锚点一致。

---

## 数据一致性保障

- 所有状态变更统一写入 `prescription_orders.status`，同一次事务内同步写入 `audit_trails`
- 列表、详情、统计、操作记录均读取同一张 `prescription_orders` 表作为唯一真源
- 状态流转有明确校验（当前状态不符合则直接拒绝）
- 刷新页面或重新进入后，所有视图数据来源一致，不会出现「互相打架」

---

## 端口 & CORS 配置

| 服务 | 端口 | 说明 |
|---|---|---|
| 前端 (Astro) | **3003** | `astro.config.mjs` 中 `server.port = 3003` |
| 后端 (Starlette) | **8003** | `app/main.py` 启动参数 `port=8003` |

CORS 在后端 `CORSMiddleware` 中仅允许 `http://localhost:3003`；前端通过 Vite 代理将 `/api/*` 转发到 `http://localhost:8003`，保持同源请求体验。

---

## 常见异常 FAQ

### Q1: 前端启动后提示 `Failed to fetch`
请确认后端已在 8003 端口启动，或访问 <http://localhost:8003/health> 检查健康状态。确保后端启动命令为：
```bash
python3 -m uvicorn app.main:app --host 0.0.0.0 --port 8003
```

### Q2: 登录后页面 401 跳转回登录
JWT Token 默认 24 小时过期，或后端重启后数据库重建导致用户 ID 变化。重新登录即可。

### Q3: 操作按钮不显示
按钮根据当前用户 **角色 + 订单当前状态** 动态计算。请切换演示账号查看不同按钮。例如：
- 处方登记员在「待分派」状态下可见「补充记录」
- 处方审核主管在「待分派」状态下可见「分派办理」和「退回补正」
- 门店店员在「已转办」「待复核」「已回访」状态下可见「药品拣配」

### Q4: 数据库想重置
```bash
cd backend
rm pharmacy.db
python3 scripts/init-db.py
```
重启后端服务。

### Q5: 状态变更提示「状态不匹配」
处方订单状态流转受严格 FSM 控制。例如未分派订单不能直接「审核通过」，需先「分派办理」。请按流程操作，或参考上方状态流转图。

### Q6: 区域经理/审核主管看不到门店记录
请进入具体处方订单详情 → 「基本信息」标签页，底部会展示「门店店员操作记录」和「执业药师操作记录」两个独立区块。

### Q7: 从业务模块跳转时如何自动选中对应订单？
在订单详情页的「业务模块」Tab 点击「去审核/去拣配/去取药」时，URL 会带上 `?order_id=xxx` 参数，业务模块会自动定位到该订单。

### Q8: 门店店员/执业药师看不到某些订单
门店级角色（处方登记员、门店店员、执业药师）只能看到自己所属门店的订单。管理级角色（审核主管、连锁复核、区域经理）可以看到全部门店的订单。

### Q9: Astro Islands 架构下 React Context 不生效
本项目已适配 Astro Islands：不使用 React Context 跨组件传递登录态，改为通过 localStorage 直接管理，每个 Island 独立读取，确保各交互组件状态一致。

### Q10: 刷新页面后数据不一致？
所有状态变更统一写入 `prescription_orders` 表，同事务写入 `audit_trails`，所有视图从同一张表读取，不会出现「数据打架」。如发现不一致请检查浏览器缓存或重新登录。

---

## 技术栈

| 层 | 选型 |
|---|---|
| 前端框架 | Astro 4.x |
| 交互组件 | React 18 (Islands 模式) |
| 样式 | 内联 CSS-in-JS（零额外依赖） |
| 后端框架 | Starlette 0.37 |
| ASGI 服务 | Uvicorn |
| 数据校验 | Pydantic 2.x |
| 鉴权 | JWT (PyJWT) + bcrypt |
| 数据库 | SQLite 3（本地文件 `backend/pharmacy.db`） |
