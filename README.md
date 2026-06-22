# 广告代理公司 - 月底集中处理媒介计划单系统

## 项目概述

广告代理公司月底集中处理媒介计划单的内部协同系统，围绕三类角色的明确职责边界进行设计：

- **客户执行（client_exec）**：发起 / 补正
- **创意主管（creative_director）**：处理 / 派发
- **客户总监（account_director）**：复核 / 归档

状态严格限定在 **待派发**、**处理中**、**已关闭** 三种。媒介计划单覆盖 **顺利**、**缺证据**、**逾期**、**退回补正**、**状态冲突** 五类处理结果。

**端到端闭环保证**：
- 附件、处理轨迹、补正/复核驳回原因全部入库持久化
- 补正动作和异常原因留痕（correction_records + processing_tracks 双写）
- 逾期单据不能整批放行（批量派发接口自动过滤）
- 统计口径和详情显示完全一致

## 技术栈

| 层级 | 技术 |
|------|------|
| 前端 | Lit 3 + Vite 5 |
| 后端 | Go 1.21 + Chi 5 |
| 数据库 | SQLite 3（文件：`backend/data.db`） |

---

## 本地运行

### 端口与 CORS

- **前端**：http://localhost:3001
- **后端**：http://localhost:8001
- **CORS 白名单**：`http://localhost:3001`（已在后端 `main.go` 中配置）
- **前端代理**：Vite 将 `/api` 代理到 `http://localhost:8001`（见 `frontend/vite.config.js`）

### 1. 启动后端

```bash
cd backend
go mod tidy
go run main.go          # 首次启动会自动创建 data.db 并 seed 数据
# 或显式指定参数
go run main.go -seed -db ./data.db -port 8001
```

首次运行将：
- 创建 SQLite 数据库文件 `backend/data.db`
- 写入 seed 数据（3 个演示账号 + 7 张媒介计划单 + 完整关联数据）

### 2. 启动前端

```bash
cd frontend
npm install
npm run dev             # 访问 http://localhost:3001
```

---

## 演示账号

所有账号的密码均为：`password123`

| 用户名 | 角色 | 权限边界 |
|--------|------|----------|
| `client_exec` | 客户执行 | 新建媒介计划单、补正自己的单据（仅 reject_source=creative_return 且 status=待派发 且 need_correction=1）、查看自己发起的单据列表与详情 |
| `creative_dir` | 创意主管 | 查看「待派发 / 本人处理中」队列、派发（含批量派发，自动过滤逾期和补正中）、正常处理（仅 status=处理中 且本人受理 且 need_correction=0）、退回补正、重新处理（仅 status=处理中 + 本人受理 + need_correction=1 + reject_source=director_reject） |
| `account_dir` | 客户总监 | 查看「处理中 / 已关闭」单据、复核通过并归档（仅 status=处理中 且 need_correction=0）、复核驳回（需填写驳回原因，仅 status=处理中 且 need_correction=0） |

---

## SQLite Seed 数据说明

Seed 脚本：`backend/internal/seed/seed.go`

自动插入：

1. **3 个演示用户**（见上表）
2. **7 张演示媒介计划单**，每张均写入完整生命周期处理轨迹（创建→派发→处理→提交复核→复核/驳回→归档），覆盖四类场景：
   - ✅ **顺利**：「Q3季度品牌曝光计划-运动品类」—— 已关闭，4条完整轨迹（创建→派发→处理→复核通过归档）
   - ⚠️ **缺证据**：「新品上市媒介推广计划-护肤系列」—— 处理中，3条轨迹
   - 🔴 **逾期**：「双11预热媒介计划-家电品类」—— 处理中（逾期单据不能整批放行），3条轨迹
   - 📝 **退回补正**：「品牌升级媒介传播计划」—— 待派发（创意主管退回补正，reject_source=creative_return），3条轨迹 + 1条补正记录，**客户执行可补正**
   - ❗ **状态冲突**：「母婴产品公益活动媒介计划」—— 已关闭，6条轨迹（含复核驳回→重新处理→复核通过全链路）+ 2条补正/驳回留痕（reject_source=director_reject，**创意主管重新处理**）
   - 🆕 **正常待派发**：「某品牌618大促媒介投放计划」—— 待派发，1条创建轨迹
   - 🔴 **总监驳回待重处理**：「年度品牌焕新广告投放计划」—— 处理中（客户总监驳回，reject_source=director_reject，need_correction=1），4条轨迹（创建→派发→处理提交复核→总监驳回）+ 1条驳回留痕记录，**创意主管可重新处理**
3. **关联数据**：每一张媒介计划单都附带媒介排期、预算核对（含差异百分比摘要）、效果复盘（含格式化摘要）、附件、多步处理轨迹；退回补正和复核驳回的单据额外带有补正/驳回记录（原因、内容和 reject_source 标记均入库）。

> 数据统计口径与详情显示完全一致：首页统计卡片、队列过滤、详情页 Tab 均基于同一数据源，驳回来源标记在队列和详情中同步显示。

---

## 四类演示数据 & 补正入口速览

以创意主管账号登录（`creative_dir / password123`）即可看到所有状态的单据：

| 演示场景 | 对应单据 | 推荐操作 |
|----------|----------|----------|
| 顺利 | Q3季度品牌曝光计划 | 查看已归档的完整轨迹（4步闭环） |
| 缺证据 | 新品上市媒介推广计划-护肤系列 | 详情页「处理操作」→ 选择结果并提交复核 |
| 逾期 | 双11预热媒介计划-家电品类 | 勾选批量派发时会被自动过滤，提示「逾期单据不能整批放行」 |
| 退回补正 | 品牌升级媒介传播计划 | 客户执行登录 → 详情页「补正提交」按钮；或创意主管先派发再退回补正 |
| 状态冲突 | 母婴产品公益活动媒介计划 | 查看完整驳回→重新处理→归档链路（6步轨迹 + 2条留痕）；可模拟总监驳回→创意主管重新处理流程 |
| 总监驳回待重处理 | 年度品牌焕新广告投放计划 | 创意主管登录 → 详情页「重新处理」按钮（红色驳回徽标高亮） |

**补正入口位置（reject_source = creative_return）**：
1. 客户执行登录 → 单据列表中带橙色「待补正」+「创意主管退回补正」徽标
2. 点「查看详情」 → 详情页头部出现黄色补正提示（含具体原因）
3. 点击「补正提交」按钮 → 填写原因和内容 → 提交后列表和详情自动刷新

**复核驳回入口（reject_source = director_reject）**：
1. 客户总监登录 → 点击处理中的单据 → 「复核驳回」按钮
2. 弹窗中填写驳回原因（必填）→ 提交后原因写入 correction_records 和 processing_tracks 双留痕
3. 单据状态保持「处理中」，由原创意主管重新处理

**重新处理入口（reject_source = director_reject）**：
1. 创意主管登录 → 单据列表中带橙色「待补正」+「客户总监复核驳回」徽标
2. 点「查看详情」 → 详情页头部出现红色驳回提示（含具体原因）
3. 点击「重新处理」按钮 → 填写处理说明 → 提交后可再次提交复核，列表和详情自动刷新

---

## 角色边界映射

| 页面/接口 | 客户执行 | 创意主管 | 客户总监 |
|-----------|---------|---------|---------|
| **登录页** | ✅ | ✅ | ✅ |
| **首页队列 - 查看** | 自己创建的 | 待派发 + 自己处理中的 | 处理中 + 已关闭 |
| **首页摘要** | 读取排期/预算/效果真实字段 | 同上 | 同上 |
| **新建媒介计划单** | ✅ | ❌ | ❌ |
| **派发（含批量）** | ❌ | ✅ | ❌ |
| **批量放行逾期单** | — | ❌（自动拦截） | — |
| **批量派发补正中单** | — | ❌（自动拦截） | — |
| **处理 / 退回补正** | ❌ | ✅（处理：本人处理中 + need_correction=0；退回补正：同处理权限） | ❌ |
| **补正提交** | ✅（仅自己创建 + status=待派发 + need_correction=1 + reject_source=creative_return） | ❌ | ❌ |
| **重新处理（总监驳回）** | ❌ | ✅（本人处理中 + need_correction=1 + reject_source=director_reject） | ❌ |
| **复核通过并归档** | ❌ | ❌ | ✅（仅 status=处理中 + need_correction=0） |
| **复核驳回（带原因）** | ❌ | ❌ | ✅（仅 status=处理中 + need_correction=0） |
| **详情越权查看** | ❌（仅自己的） | ❌（仅本人处理或待派发） | ❌（仅处理中/已关闭） |
| **详情无操作权限** | 显示"当前角色无操作权限" | 同上 | 同上 |

---

## 核心接口

所有接口（除登录外）需在 Header 中携带：

```
Authorization: Bearer <token>
```

| 方法 | 路径 | 说明 & 状态门禁 |
|------|------|----------------|
| POST | `/api/auth/login` | 登录 |
| GET  | `/api/auth/me` | 当前用户信息 |
| GET  | `/api/stats` | 首页统计（按角色过滤） |
| GET  | `/api/plan-summaries` | 首页摘要（含排期/预算/效果真实字段，按角色过滤） |
| GET  | `/api/media-plans?status=` | 队列列表（按角色过滤） |
| POST | `/api/media-plans` | 新建（客户执行） |
| GET  | `/api/media-plans/{id}` | 详情（按角色鉴权，含全部关联数据） |
| POST | `/api/media-plans/{id}/dispatch` | 派发（创意主管）—— 状态门禁：status=待派发 且 need_correction=0 |
| POST | `/api/media-plans/{id}/process` | 处理 / 退回补正（创意主管）—— 状态门禁：status=处理中 + 本人受理 + need_correction=0 |
| POST | `/api/media-plans/{id}/correction` | 补正提交（客户执行）—— 状态门禁：status=待派发 + 本人创建 + need_correction=1 + reject_source=creative_return |
| POST | `/api/media-plans/{id}/reprocess` | 重新处理（创意主管，总监驳回后）—— 状态门禁：status=处理中 + 本人受理 + need_correction=1 + reject_source=director_reject |
| POST | `/api/media-plans/{id}/review/approve` | 复核通过归档（客户总监）—— 状态门禁：status=处理中 + need_correction=0 |
| POST | `/api/media-plans/{id}/review/reject` | 复核驳回（客户总监，需传 remark 原因）—— 状态门禁：status=处理中 + need_correction=0 |
| POST | `/api/media-plans/batch-dispatch` | 批量派发（自动过滤逾期）—— 状态门禁：status=待派发 + 非逾期 + need_correction=0 |
| GET  | `/api/schedules/{planId}` | 媒介排期详情 |
| GET  | `/api/budgets/{planId}` | 预算核对详情 |
| GET  | `/api/effects/{planId}` | 效果复盘详情 |

---

## 三态流转规则

**驳回来源标记（reject_source）**：
- `creative_return`：创意主管退回补正 → 由 **客户执行** 补正提交
- `director_reject`：客户总监复核驳回 → 由 **创意主管** 重新处理

```
客户执行创建 → [待派发]
创意主管派发 → [处理中]
创意主管处理 → [处理中]（提交复核/退回补正）
  └ 退回补正 → [待派发]（need_correction=1，reject_source=creative_return，写 correction_record）
  └ 客户执行补正 → [待派发]（need_correction=0，reject_source 清空，写 correction_record）
客户总监复核 → 
  └ 复核通过 → [已关闭]
  └ 复核驳回 → [处理中]（need_correction=1，reject_source=director_reject，写 correction_record 留痕）
    └ 创意主管重新处理 → [处理中]（need_correction=0，reject_source 清空，写 correction_record）
      └ 可再次提交复核
```

所有状态变更均写入 processing_tracks（含 from_status → to_status），补正/驳回/重新处理均写入 correction_records（含原因、内容和 reject_source 标记）。

---

## 项目结构

```
trae-123-1/
├── backend/
│   ├── main.go                 # 入口（CORS 白名单、路由）
│   ├── go.mod
│   └── internal/
│       ├── database/           # SQLite 初始化
│       ├── handlers/           # auth + mediaplan 接口（含 GetPlanSummaries）
│       ├── middleware/         # JWT 认证 + 角色鉴权
│       ├── models/             # 数据模型 / 常量
│       └── seed/               # 演示数据 seed（完整轨迹链路）
├── frontend/
│   ├── index.html
│   ├── vite.config.js          # 端口 3001 + /api 代理
│   ├── package.json
│   └── src/
│       ├── main.js
│       ├── app.js              # 顶层路由（含 data-changed 刷新机制）
│       ├── api.js              # 请求封装 + 角色/状态常量（reviewPlan 传 remark）
│       └── pages/
│           ├── login-page.js   # 登录
│           ├── home-page.js    # 队列首页 + 真实摘要侧栏 + 批量操作
│           └── plan-detail.js  # 详情（7 个 Tab + 各角色操作 + 驳回原因输入）
└── README.md
```