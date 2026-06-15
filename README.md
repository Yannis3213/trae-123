# 行政后勤中心 · 月底集中处理用品申领单系统

> 办公用品驱动的处理工作台 · Angular 17 (Vite) + Koa 2 + SQLite

---

## 一、系统总览

| 模块 | 说明 |
|---|---|
| 办公用品模块 | 用品主数据 / 库存 / 低库存预警 / 用量统计 |
| 申领审批模块 | 行政经理审核申领单、退回补正、调整截止日 |
| 库存扣减模块 | 后勤主管核验库存、执行扣减、上传出库凭证 |
| 到期预警中心 | **正常 / 临期 / 逾期** 三组，节点超时自动落到责任人 |
| 用品申领单台账 | 沉淀处理结果，支持按「办公用品线索」筛选，追踪审批/扣减核验状态 |
| 处理记录/审计备注 | 完整留痕时间线，每次操作记录版本号变化 |

**端口约定（前端/后端/CORS/启动命令必须共用）**

- ✅ **前端端口：3009**  (`ng serve --port 3009`)
- ✅ **后端端口：8009**  (`Koa.listen(8009)`)
- ✅ **前端请求地址**：`http://localhost:8009`
- ✅ **CORS 白名单**：`http://localhost:3009`
- ❌ 代码中未写死任何其他端口

---

## 二、快速启动

```bash
# 0. 前提：Node.js ≥ 18（已验证 v22）

# 1. 初始化后端依赖 + SQLite 数据库
cd backend
npm install           # 首次安装依赖
node src/init-db.js   # 初始化 SQLite + 写入演示数据

# 2. 启动后端（终端 1，端口 8009）
cd backend
npm start             # 等价于 node server.js

# 3. 安装前端依赖并启动（终端 2，端口 3009）
cd frontend
npm install           # 首次安装依赖（Angular 17 + Vite builder）
npm start             # 等价于 ng serve --port 3009

# 4. 浏览器访问
open http://localhost:3009
```

健康检查：`GET http://localhost:8009/health`

---

## 三、SQLite 初始化说明

- 数据库文件位置：`backend/data/admin-logistics.db`
- 持久化表：
  - `users` 用户表
  - `office_supplies` 办公用品主数据
  - `supply_requests` 用品申领单主表
  - `request_items` 申领明细行项目
  - `attachments` 附件表（材料 / 扣减凭证）
  - `processing_records` 处理记录（完整时间线，含版本、异常）
  - `audit_notes` 审计备注
- **重置数据**：删除 `backend/data/admin-logistics.db*` 后重新执行 `node src/init-db.js`

---

## 四、演示账号

所有账号密码统一为 `123456`

| 用户名 | 角色 | 主要权限 |
|---|---|---|
| `admin_manager` | **行政经理** 👔 | 审核通过 / 退回补正 / 调整截止日 / 批量处理 |
| `logistics_supervisor` | **后勤主管** 📦 | 库存扣减同步 / 退回补正 / 批量扣减 |
| `admin_clerk` | **行政专员** ✏️ | 创建申领单 / 查看台账 |
| `zhangsan` | **申请人** 🧑‍💼 | 个人视角发起申领 / 跟踪进度 |
| `lisi` | **申请人** 🧑‍💼 | 同上 |

**登录页提供「演示角色快捷进入」**，点击角色卡片一键切换，无需输密码。

**角色切换权限隔离：**

- 后勤主管 ❌ 不能替行政经理归档
- 行政专员 ❌ 不能跳处理环节（只能走"提交→待审核"）
- 行政经理 ❌ 不能跳过行政专员直接扣减库存

---

## 五、四类演示单据（穿透测试覆盖）

| 编号 | 标题 | 当前状态 | 覆盖场景 | 异常入口 |
|---|---|---|---|---|
| **REQ-2026-001** | 研发中心6月办公用品申领 | **待审核** | ✅ **正常流转**，紧急单，材料齐全（2份附件） | 正常通道 |
| **REQ-2026-002** | 市场部展会物资申领 | **待审核** | ❌ **缺材料 + 逾期** 复合异常：<br>1. 无附件且 materials 为 null<br>2. 截止日为昨日（审批超时） | 审核时自动拦截：<br>缺材料 → `MATERIAL_MISSING`<br>超时 → `APPROVE_TIMEOUT` |
| **REQ-2026-003** | 行政部日常耗材补充 | **审核通过** | ⏳ 待库存扣减，已走**审批通过**流程 | 扣减时缺凭证 → `STOCK_EVIDENCE_MISSING`<br>库存不足 → `STOCK_INSUFFICIENT` |
| **REQ-2026-004** | 财务部办公用品申领 | **已同步** | 📚 **完整流程**参考样例，含3个处理记录+2份附件 | 已完成流程 |

---

## 六、状态机与权限校验

### 状态流转（严格顺序）

```
待审核 ──(行政经理)──▶ 审核通过 ──(后勤主管)──▶ 已同步
   │                        │
   └──(退回补正)────────────┘
```

状态常量：`待审核` / `审核通过` / `已同步`

### 后端提交时的权限校验（拦截点）

每次 `/review`、`/deduct-stock`、`/batch` 请求时，后端按以下顺序逐项校验：

| 拦截点 | 说明 | HTTP 状态 | 类型码 |
|---|---|---|---|
| 🔒 **越权校验** | 当前用户角色不具备该动作权限 | `403` | `PERMISSION_DENIED` |
| 👤 **处理人校验** | 当前处理人字段非空且不是我 | `403` | `PERMISSION_DENIED` |
| 🔄 **状态冲突** | 当前状态不在允许执行该动作的状态 | `400` | `STATUS_CONFLICT` |
| 🏷️ **版本冲突** | 提交的 `version`  ≠ 数据库当前 `version` | `409` | `VERSION_CONFLICT` |
| 📎 **申领材料校验** | 审核时无附件 + 未填材料清单 | `422` | `MATERIAL_MISSING` |
| ⏰ **审批时限校验** | 审核时当前日期已超过截止日 | `422` | `APPROVE_TIMEOUT` |
| 🧾 **扣减证据校验** | 扣减时未上传/填写出库凭证 | `422` | `STOCK_EVIDENCE_MISSING` |
| 📦 **库存充足校验** | 库存 < 申领数量 | `422` | `STOCK_INSUFFICIENT` |
| 🚫 **退回原因** | 退回补正必须填原因 | `400` | `REJECT_REASON_REQUIRED` |

**异常处理规则：**
- ✋ 任一异常命中，流程**停在原队列**（状态不变，current_handler 不变）
- 📋 异常原因写入 `supply_requests.exception_reason` + `exception_type`
- 🔔 同步返回给接口响应体，页面顶部红色告警条展示
- 🕓 同时写入 `processing_records.exception_detected` 永久留痕

---

## 七、接口直调测试示例（Postman / curl）

请求头必须带：`X-User-Id: <userId>`（如 `u_admin_mgr`）

```bash
# 登录拿 userId
curl -X POST http://localhost:8009/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"username":"admin_manager","password":"123456"}'

# === 1. 越权测试（后勤主管调审核） ===
curl -X POST http://localhost:8009/api/supply-requests/r1/review \
  -H 'Content-Type: application/json' \
  -H 'X-User-Id: u_logistics_sup' \
  -d '{"action":"approve","version":1}'
# => 403 PERMISSION_DENIED

# === 2. 版本冲突测试 ===
curl -X POST http://localhost:8009/api/supply-requests/r1/review \
  -H 'Content-Type: application/json' \
  -H 'X-User-Id: u_admin_mgr' \
  -d '{"action":"approve","version":999}'
# => 409 VERSION_CONFLICT

# === 3. 状态冲突测试（已同步单再审核） ===
curl -X POST http://localhost:8009/api/supply-requests/r4/review \
  -H 'Content-Type: application/json' \
  -H 'X-User-Id: u_admin_mgr' \
  -d '{"action":"approve"}'
# => 400 STATUS_CONFLICT

# === 4. 缺材料异常（REQ-2026-002） ===
curl -X POST http://localhost:8009/api/supply-requests/r2/review \
  -H 'Content-Type: application/json' \
  -H 'X-User-Id: u_admin_mgr' \
  -d '{"action":"approve","version":1}'
# => 422 MATERIAL_MISSING，停原队列

# === 5. 缺扣减证据（REQ-2026-003） ===
curl -X POST http://localhost:8009/api/supply-requests/r3/deduct-stock \
  -H 'Content-Type: application/json' \
  -H 'X-User-Id: u_logistics_sup' \
  -d '{"version":2,"evidence":""}'
# => 422 STOCK_EVIDENCE_MISSING

# === 6. 批量处理（逐条返回结果） ===
curl -X POST http://localhost:8009/api/supply-requests/batch \
  -H 'Content-Type: application/json' \
  -H 'X-User-Id: u_admin_mgr' \
  -d '{"action":"approve","ids":["r1","r2"]}'
# => data.details 逐条给出 success / message / exception.type
```

---

## 八、批量处理结果格式

```json
{
  "success": true,
  "data": {
    "total": 3,
    "success": 1,
    "failed": 2,
    "details": [
      { "request_id":"r1", "request_no":"REQ-2026-001", "success":true,
        "message":"审核通过", "status":"审核通过", "version":2 },
      { "request_id":"r2", "request_no":"REQ-2026-002", "success":false,
        "message":"异常拦截：缺少申领材料，流程已暂停",
        "exception":{ "type":"MATERIAL_MISSING" } },
      { "request_id":"r3", "request_no":"REQ-2026-003", "success":false,
        "message":"状态冲突：当前为\"审核通过\"，无法审核" }
    ]
  },
  "message": "批量处理完成：成功 1，失败 2"
}
```

前端展示：**不只给总数，逐条列出成功/失败原因**，点击失败行可直接跳详情页补正。

---

## 九、到期预警分组

| 分组 | 条件 | 颜色 |
|---|---|---|
| ✅ **正常** | 剩余 > 2 天 | 绿色 |
| ⚡ **临期** | 剩余 0 ~ 2 天 | 橙色 |
| 🚨 **逾期** | `deadline` < 今日 且 状态 ≠ 已同步 | 红色 |

- 归属责任人：按 `current_handler_role` / `current_handler` 落到具体角色+人员
- **逾期批量推进**：按当前角色选择 `approve` 或 `deduct-stock` 动作，**逐条拦截**，成功通过/失败原样返回，失败项可点"去详情补正"
- 详情页顶部显示"节点超时"黄色告警条，行政经理可一键"调整截止日"

---

## 十、页面导航

| 路由 | 页面 | 功能 |
|---|---|---|
| `/login` | 登录页 | 账号密码 + 角色快捷切换 |
| `/dashboard` | **处理工作台** | 三大业务模块并列 + 处理记录时间线 |
| `/requests` | **用品申领单台账** | 按办公用品线索筛选 / 批量处理 / 新建 |
| `/requests/:id` | **详情办理页** | 办公用品 / 申领审批 / 库存扣减 三栏并列，异常补正，处理记录时间线 |
| `/supplies` | 办公用品台账 | 库存视图 + 用量统计 + 低库存预警 |
| `/warning` | **到期预警中心** | 正常/临期/逾期三组，逾期批量推进，异常入口 |

---

## 十一、穿透测试建议清单

| # | 测试项 | 入口 | 期望结果 |
|---|---|---|---|
| 1 | 正常流转（r1） | 行政经理审 r1 → 后勤主管扣 r1 | 状态 `待审核→审核通过→已同步`，处理记录3条，版本 v3 |
| 2 | 缺材料异常（r2） | 行政经理审核 r2  | 停原队列，`exception_type=MATERIAL_MISSING` |
| 3 | 审批超时异常（r2） | r2 已逾期，行政经理补完材料再审 | 继续拦截，`exception_type=APPROVE_TIMEOUT`，需先调截止日 |
| 4 | 退回补正 + 状态冲突 | 行政经理把 r1 退回，后勤主管尝试直接扣库存 | `400 STATUS_CONFLICT` |
| 5 | 角色越权 | 后勤主管调审核接口 | `403 PERMISSION_DENIED` |
| 6 | 版本冲突 | 详情页开两个窗口，两个窗口都点审核 | 第二个操作返回 `409 VERSION_CONFLICT` |
| 7 | 重复提交 | 同一条请求体短时间发两次 | 第二次因版本号已+1被拦 |
| 8 | 批量逾期推进 | 预警中心「批量推进逾期」按钮 | 逐条返回结果，失败行提供"补正"入口 |
| 9 | 台账用品线索筛选 | 列表选 A4 复印纸 | 仅显示包含 A4 复印纸的单（r1/r2/r4） |
| 10 | 刷新持久化 | 刷新列表/详情/统计/操作记录 | SQLite 持久化，所有数据保持一致 |
