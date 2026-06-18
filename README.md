# 光伏运维公司-月底集中处理备件更换单系统

光伏运维公司月底集中处理备件更换单的全流程管理系统，覆盖巡检员提交、运维工程师复核、区域负责人归档三段状态流转，支持缺证据、逾期、退回补正和状态冲突等异常场景。

## 技术栈

| 层 | 技术 | 说明 |
|---|------|------|
| 前端 | Nuxt 3 | 端口 3001 |
| 后端 | Fastify (Node.js) | 端口 8001 |
| 数据库 | SQLite (better-sqlite3) | 项目内本地文件 `backend/data/app.db` |

## 本地运行

### 前置条件

- Node.js ≥ 18
- npm ≥ 9

### 启动步骤

```bash
# 1. 安装后端依赖并启动
cd backend
npm install
npm run dev
# 后端运行在 http://localhost:8001

# 2. 新开终端，安装前端依赖并启动
cd frontend
npm install
npm run dev
# 前端运行在 http://localhost:3001
```

打开浏览器访问 http://localhost:3001

## SQLite 初始化

数据库在首次启动后端时自动创建，无需手动操作：

- 数据库文件：`backend/data/app.db`
- 自动建表：`users`、`orders`、`order_audits`、`order_evidence`、`material_requisitions`、`inventory_writes`
- 自动插入演示用户和演示工单数据
- 如需重置数据库，删除 `backend/data/` 目录后重启后端即可

### 表结构

| 表名 | 用途 |
|------|------|
| `users` | 用户账号（角色：站点巡检员/运维工程师/区域负责人） |
| `orders` | 备件更换单主表 |
| `order_audits` | 审核记录（状态流转、当前处理人、版本控制、审计备注） |
| `order_evidence` | 备件更换证据 |
| `material_requisitions` | 领料登记 |
| `inventory_writes` | 库存回写 |

## 演示账号

| 用户名 | 密码 | 角色 | 姓名 | 区域 |
|--------|------|------|------|------|
| inspector01 | 123456 | 站点巡检员 | 张巡检 | 华东区 |
| inspector02 | 123456 | 站点巡检员 | 陈巡检 | 华南区 |
| engineer01 | 123456 | 运维工程师 | 李工程师 | 华东区 |
| engineer02 | 123456 | 运维工程师 | 赵工程师 | 华南区 |
| manager01 | 123456 | 区域负责人 | 王经理 | 华东区 |
| manager02 | 123456 | 区域负责人 | 孙经理 | 华南区 |

### 演示工单（8条，覆盖全部场景）

| 工单 | 状态 | 异常类型 | 说明 |
|------|------|----------|------|
| 1号站逆变器备件更换 | 草稿 | — | 新建工单，可用于测试「缺证据提交」 |
| 3号站汇流箱熔丝更换 | 待复核 | — | 证据齐全，可测试「华东区域负责人归档」或「华南负责人越权」 |
| 5号站组件接线盒更换 | 已归档 | — | 已完成工单 |
| 7号站支架螺栓更换 | 待复核 | MISSING_EVIDENCE | 缺证据案例 |
| 9号站配电柜开关更换 | 草稿 | RETURNED_FOR_CORRECTION | 退回补正案例，version=3 |
| 11号站交流接触器更换 | 待复核 | STATUS_CONFLICT | 状态冲突案例（跨区归档被拒） |
| 华南2号站防雷模块更换 | 待复核 | STATUS_CONFLICT | 越权退回案例（华东负责人退回华南站被拒） |
| 13号站温度传感器更换 | 待复核 | — | 补正闭环完整示例：提交→退回→补正→重提（version=3） |

## 状态流转

```
草稿 ──提交──→ 待复核 ──归档──→ 已归档
  ↑              │
  └────退回──────┘
```

状态枚举固定为：`草稿`、`待复核`、`已归档`

| 操作 | 执行角色 | 条件 |
|------|----------|------|
| 创建工单 | 站点巡检员 | — |
| 提交工单 | 站点巡检员 | 状态=草稿 |
| 退回工单 | 运维工程师 / 区域负责人 | 状态=待复核，运维工程师需先处理 |
| 归档工单 | 区域负责人 | 状态=待复核，具备复核权限 |
| 补正提交 | 站点巡检员 | 状态=草稿且有退回/异常记录 |

## 异常场景入口

### 1. 缺证据 (MISSING_EVIDENCE)

- **触发**：站点巡检员提交工单时未附任何证据材料
- **表现**：工单状态变为待复核，但 `exception_type` 标记为 `MISSING_EVIDENCE`
- **处理**：站点巡检员在详情页补充证据后可补正提交

### 2. 逾期 (OVERDUE)

- **触发**：工单截止日期已过且未归档
- **表现**：队列中显示逾期标记（红色），列表左侧红色边框
- **处理**：逾期分组在队列刷新后不丢失

### 3. 退回补正 (RETURNED_FOR_CORRECTION)

- **触发**：运维工程师或区域负责人退回工单
- **表现**：工单回到草稿状态，`return_reason` 记录退回原因
- **处理**：站点巡检员在详情页点击「补正提交」

### 4. 状态冲突 (STATUS_CONFLICT)

- **触发**：区域负责人跨区域审批工单
- **表现**：审批被拒绝，工单标记异常并停留在待复核状态
- **处理**：需同区域负责人进行审批

## 接口规则

### 退回重新提交

1. 确认运维工程师是否已处理（需有 `review` 类型的审核记录）
2. 确认区域负责人是否具备复核权限（区域匹配检查）
3. 任何异常立即停止当前队列流转，原因同步到页面和接口

### CORS 配置

- 后端允许来源：`http://localhost:3001`
- 前端接口地址：`http://localhost:8001`

## API 接口

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | /api/auth/login | 登录 |
| GET | /api/auth/me | 获取当前用户 |
| GET | /api/orders | 工单列表（支持 status/group 过滤） |
| GET | /api/orders/:id | 工单详情（含证据/材料/库存/审核记录） |
| POST | /api/orders | 创建工单 |
| PUT | /api/orders/:id | 编辑草稿工单 |
| POST | /api/orders/:id/submit | 提交（草稿→待复核） |
| POST | /api/orders/:id/review | 运维工程师审核（退回/归档前置条件） |
| POST | /api/orders/:id/approve | 归档（待复核→已归档） |
| POST | /api/orders/:id/return | 退回（待复核→草稿） |
| POST | /api/orders/:id/correct | 补正提交（草稿/待复核+异常→待复核） |
| GET | /api/orders/:id/evidence | 证据列表 |
| POST | /api/orders/:id/evidence | 添加证据 |
| GET | /api/orders/:id/materials | 领料列表 |
| POST | /api/orders/:id/materials | 添加领料 |
| GET | /api/orders/:id/inventory | 库存回写列表 |
| POST | /api/orders/:id/inventory | 添加库存回写 |
| PUT | /api/orders/:id/inventory/:iid/write-back | 确认回写 |

## 项目结构

```
├── backend/
│   ├── package.json
│   ├── server.js               # Fastify 入口
│   ├── db/
│   │   └── init.js             # SQLite 初始化 + 种子数据
│   ├── middleware/
│   │   └── auth.js             # 认证中间件
│   ├── routes/
│   │   ├── auth.js             # 认证路由
│   │   ├── orders.js           # 工单路由 + 状态流转
│   │   └── materials.js        # 证据/材料/库存路由
│   └── data/
│       └── app.db              # SQLite 数据库（运行时生成）
├── frontend/
│   ├── package.json
│   ├── nuxt.config.ts
│   ├── app.vue
│   ├── assets/css/main.css
│   ├── layouts/default.vue
│   ├── composables/
│   │   ├── useApi.ts           # API 客户端
│   │   └── useAuth.ts          # 认证状态管理
│   ├── components/
│   │   ├── OrderQueue.vue      # 工单队列列表
│   │   ├── EvidenceSummary.vue # 可点击证据摘要芯片
│   │   └── StatusBadge.vue     # 状态徽章
│   └── pages/
│       ├── login.vue           # 登录页
│       ├── index.vue           # 首屏（工单队列）
│       └── orders/
│           ├── [id].vue        # 工单详情（含补正）
│           └── new.vue         # 新建工单
└── README.md
```
