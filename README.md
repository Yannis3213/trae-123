# 跨境电商-月底集中处理投放计划单系统

基于 **SolidStart (Solid.js) + Node.js + Hono + SQLite** 构建的跨境电商月底投放计划单集中处理管理系统。

## 技术栈

- **前端**: SolidStart 1.3 + Solid.js 1.9 + @solidjs/router 0.16 + vinxi 0.5（端口 3008）
- **后端**: Node.js + Hono 4 + @hono/node-server（端口 8008）
- **数据库**: SQLite（better-sqlite3，本地文件存储）
- **认证**: JWT (jsonwebtoken + bcryptjs)

## 目录结构

```
trae-123-8/
├── backend/                 # 后端服务
│   ├── index.js            # Hono 服务入口（监听 8008）
│   ├── db.js               # SQLite 数据库封装（8 张表）
│   ├── seed.js             # 演示数据初始化脚本（12 条）
│   ├── data/               # SQLite 数据库文件目录
│   └── package.json
├── frontend/                # SolidStart 前端应用
│   ├── app.config.js       # SolidStart + vinxi 配置
│   ├── package.json
│   └── src/
│       ├── app.tsx          # 根组件（Layout + AuthGuard + FileRoutes）
│       ├── entry-client.tsx # 客户端入口
│       ├── entry-server.tsx # SSR 入口
│       ├── styles.css       # 全局样式
│       ├── lib/
│       │   ├── api.ts       # API 封装（直连 http://localhost:8008/api）
│       │   └── store.ts     # 全局状态（SSR 安全）
│       └── routes/          # SolidStart 文件路由
│           ├── index.tsx              # 首页重定向 → /dashboard
│           ├── login.tsx              # 登录页
│           ├── dashboard.tsx          # 数据概览
│           ├── audit-trails.tsx       # 审计轨迹
│           ├── batch-results.tsx      # 批量处理结果
│           ├── monthly-queue.tsx      # 月底队列
│           ├── orders/
│           │   ├── index.tsx          # 投放计划单列表
│           │   └── [id].tsx           # 投放计划单详情
│           └── business/
│               ├── ad.tsx             # 广告投放业务线
│               ├── budget.tsx         # 预算消耗业务线
│               └── register.tsx       # 投放计划单登记业务线
└── README.md
```

## 快速启动

### 1. 数据库初始化（首次运行）

```bash
cd backend
npm install
node seed.js      # 初始化表结构 + 导入演示数据
```

### 2. 启动后端服务（端口 8008）

```bash
cd backend
npm run dev
# 服务地址: http://localhost:8008
```

### 3. 启动前端服务（端口 3008）

```bash
cd frontend
npm install
npm run dev
# 访问地址: http://localhost:3008
```

> **前端直连后端 8008**：前端 API 客户端（`src/lib/api.ts`）直接请求 `http://localhost:8008/api`，后端 CORS 配置允许 `http://localhost:3008` 跨域访问。无需额外代理配置。

## 演示账号（密码均为 `123456`）

| 用户名 | 角色 | 权限说明 |
|--------|------|----------|
| `register01` | 投放计划登记员 | 登记投放计划单，同步下一处理人 |
| `operator01` | 运营专员 | 接单处理（不能跳环节，必须先接单） |
| `shop01` | 店铺负责人 | 验收通过/退回补正/归档 |
| `warehouse01` | 仓配主管 | 查看，**不能替店铺负责人归档** |
| `admin` | 系统管理员 | 全部权限 |

## 核心功能模块

### 三条业务线
1. **广告投放** - 各平台广告投放计划管理
2. **预算消耗** - 广告预算消耗跟踪与统计
3. **投放计划单登记** - 投放计划单登记与流程发起

### 投放计划单管理
- **列表页**: 状态筛选、业务线筛选、预警等级、逾期/退回筛选、关键词搜索、统计卡片、批量处理、接单弹窗选择下一处理人
- **详情页**: 基本信息、处理轨迹（时间线，含下一处理人）、附件列表、审计轨迹、状态流转操作（智能过滤处理人角色）
- **状态按钮**: 仅围绕「待接单」「已接单」「验收通过」三种状态配置
- **下一处理人同步**: 列表页和详情页都同步显示当前/下一处理人信息

### 处理人流转规则

系统根据目标状态自动计算 `current_handler_id` 和 `next_handler_id`：

| 目标状态 | current_handler_id | next_handler_id | 说明 |
|----------|-------------------|-----------------|------|
| 已接单 | 操作人(operator) | 显式指定 或 shop_owner_id | 接单时建议指定店铺负责人 |
| 待接单(退回) | operator_id | shop_owner_id | 退回后回到运营专员，下一处理人为店铺负责人 |
| 验收通过 | 操作人(shop_owner) | **null（终态）** | 验收通过为终态，无下一处理人 |

> **验收通过为终态**：前端在验收通过时不提交 `next_handler_id`，后端强制 `next_handler_id = null`，即使前端误传也会被覆盖。审计轨迹、处理轨迹和批量成功详情均记录终态无下一处理人。

### 月底队列同步
- 每次状态变更时自动同步 `monthly_queue.responsible_id/responsible_name/status`
- 月底队列责任人始终与 `current_handler_id` 一致
- 验收通过后，月底队列责任人保持为验收操作人

### 批量处理
- 批量状态变更（自动记录批次号）
- 批量处理结果页：成功/失败统计、成功详情（含下一处理人）、失败详情（含原因和操作人）
- 验收通过批量处理：`next_handler_id` 强制为 null，成功详情 `next_handler_name` 为空

### 审计轨迹
- 全量操作记录，可反推责任
- 支持按投放计划单 ID 查询
- 记录操作人、角色、动作（含下一处理人信息）、原值、新值

## 演示数据场景（seed.js 生成 12 条投放计划单）

| 场景 | 状态 | 说明 |
|------|------|------|
| 顺利流程 | 验收通过 | 618大促亚马逊北美站广告投放 |
| 缺证据 | 已接单 | 缺少投放截图凭证 |
| 逾期未处理 | 待接单 | 已超过截止时间 |
| 退回补正 | 已接单 | 预算金额与申请不符 |
| 状态冲突 | 待接单 | 登记员与运营专员状态不一致 |
| 顺利流程 | 验收通过 | eBay澳洲站6月预算消耗汇总 |
| 缺证据 | 已接单 | 缺少ROI数据报表 |
| 逾期预警 | 待接单 | 截止时间已过 |
| 顺利流程 | 验收通过 | 独立站6月Google Ads预算消耗 |
| 退回补正 | 已接单 | 受众定向设置错误 |
| 状态冲突 | 待接单 | 系统状态与实际执行不同步 |
| 处理中 | 已接单 | Snapchat Z世代6月广告预算 |

## 权限与流程控制

1. **仓配主管不能替店铺负责人归档**: `warehouse_owner` 角色无法将状态变更为「验收通过」
2. **运营专员不能跳处理环节**: 
   - 「待接单」只能变更为「已接单」（不能直接验收通过）
   - 「已接单」不能直接跳转到「验收通过」，需由店铺负责人操作
3. **操作记录可反推责任**: 所有状态变更均写入 `order_tracks` 和 `audit_trails`，记录操作人、角色、时间
4. **验收通过无下一处理人**: 终态自动清空 `next_handler_id`，月底队列责任人保持验收人

## 状态口径

系统仅使用以下三种状态，列表、详情、批量结果、月底队列、审计轨迹均保持同口径：

| 状态 | 颜色 | 流转说明 |
|------|------|----------|
| 待接单 | 橙色 #e6a23c | 初始状态 / 退回补正后回到此状态 |
| 已接单 | 蓝色 #409eff | 运营专员接单处理 |
| 验收通过 | 绿色 #67c23a | 店铺负责人审核归档（**终态，无下一处理人**） |

## SolidStart 前端架构说明

- **文件路由**：`src/routes/` 目录下的文件自动映射为路由（`index.tsx` → `/`，`orders/index.tsx` → `/orders`，`orders/[id].tsx` → `/orders/:id`）
- **启动命令**：`vinxi dev --port 3008`（开发）/ `vinxi build && vinxi start --port 3008`（生产）
- **SSR 安全**：所有 `localStorage` 调用通过 `isBrowser` 守卫，避免 SSR 环境报错
- **API 直连**：前端通过 `http://localhost:8008/api` 直连后端，后端 CORS 配置 `origin: ['http://localhost:3008']`

## 常见异常处理

| 异常现象 | 原因 | 解决方法 |
|----------|------|----------|
| 前端 401 未登录 | Token 过期或未登录 | 重新登录，或清除 localStorage 后刷新 |
| 后端启动失败 `Module not found` | 未安装依赖 | `cd backend && npm install` |
| SQLite `database is locked` | 多进程并发写入 | 关闭其他连接，重试操作 |
| 批量处理部分失败 | 权限校验不通过或数据异常 | 查看批量结果页的失败详情 |
| CORS 跨域错误 | 前后端端口不一致 | 确保通过 `http://localhost:3008` 访问前端，后端 CORS 已配置允许 |
| 前端页面空白 | vinxi 编译错误 | 查看终端错误日志，修复语法错误 |
| 验收通过后下一处理人残留 | 旧代码未更新 | 确认后端 `resolveHandlerTransition` 验收通过分支 `nextHandlerId = null` |

## API 接口一览

### 认证
- `POST /api/auth/login` - 用户登录

### 用户
- `GET /api/users` - 用户列表
- `GET /api/users/handlers` - 处理人列表

### 投放计划单
- `GET /api/plan-orders` - 投放计划单列表（含统计、当前/下一处理人）
- `GET /api/plan-orders/:id` - 投放计划单详情（含轨迹/附件/审计/处理人名称）
- `POST /api/plan-orders` - 新建投放计划单
- `PUT /api/plan-orders/:id/status` - 状态变更（验收通过强制 next_handler_id=null）
- `PUT /api/plan-orders/:id/return` - 退回补正
- `POST /api/plan-orders/batch` - 批量处理（验收通过强制 next_handler_id=null）
- `GET /api/plan-orders/:id/tracks` - 处理轨迹（含 next_handler_name 解析）
- `GET /api/plan-orders/:id/attachments` - 附件列表

### 批量处理
- `GET /api/batch-results` - 批量处理结果（含 success_details 和 fail_details）

### 审计
- `GET /api/audit-trails` - 审计轨迹

### 月底队列
- `GET /api/monthly-queue` - 月底集中处理队列（含当前/下一处理人名称）

### 统计
- `GET /api/stats/dashboard` - 仪表盘统计数据

## 启动命令总结

```bash
# 后端（终端1）
cd backend && npm run dev          # http://localhost:8008

# 前端（终端2）
cd frontend && npm run dev         # http://localhost:3008

# 数据初始化（首次）
cd backend && node seed.js
```
