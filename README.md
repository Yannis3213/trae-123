# 小贷公司 - 月底集中处理贷后跟进单系统

贷后跟进单全流程处理系统，支持贷后回访、风险预警、催收跟进三类单据的连续办理。

## 技术栈

- **前端**: TanStack Start（@tanstack/start + React Router + React 18），端口 3010
- **后端**: Node.js + Fastify，端口 8010
- **数据库**: SQLite (better-sqlite3)，内置 seed 演示数据

## 端口约定

- 前端: http://localhost:3010
- 后端: http://localhost:8010
- CORS 白名单仅允许 localhost:3010 / 127.0.0.1:3010

## 快速启动

```bash
# 1. 安装后端依赖并初始化数据
cd backend
npm install
npm run seed   # 初始化 SQLite 数据库和演示数据

# 2. 启动后端服务 (端口 8010)
npm start

# 3. 新开终端，安装前端依赖（@tanstack/start + vinxi）
cd ../frontend
npm install

# 4. 启动前端 TanStack Start 开发服务器 (端口 3010)
npm run dev
```

前端 `npm run dev` 使用 `vinxi dev` 启动真实的 TanStack Start 全栈开发服务器，文件式路由位于 `app/routes/`。

## 演示账号 (Token)

系统使用 Token 作为身份凭证，可在登录页直接使用：

| Token | 姓名 | 角色 | 职责 |
|---|---|---|---|
| `token-registrar` | 张明 | 贷后跟进登记员 | 发起/补正跟进单 |
| `token-supervisor` | 李华 | 贷后跟进审核主管 | 审核中段办理 |
| `token-reviewer` | 王芳 | 小贷公司复核负责人 | 复核归档最终意见 |
| `token-credit` | 陈勇 | 信贷员 | 初始队列查看、发起跟进单 |
| `token-risk` | 赵静 | 风控审核员 | 风控处理中段 |

## 业务流程

```
草稿(发起) → 待审核(登记员提交) → 复核中(审核主管通过) → 办结(复核负责人归档)
   ↓              ↓                      ↓
待补正        待补正(退回)           待补正(退回)
   ↑______________↑_____________________↑
                重新提交
```

## 核心功能

- 角色切换: 顶部"切换身份"按钮可快速切换演示身份
- 列表页: 状态/类型/紧急度筛选，关键词搜索，正常/临期/逾期预警
- 发起跟进单: 登记员/信贷员可从列表页顶部"+ 发起跟进单"打开弹窗创建（草稿）
- 详情页: 基本信息、处理记录、审计备注、异常原因、附件材料 Tab 切换
- 草稿/待补正提交: 详情页可选择责任人、截止时间，填写意见/审计备注后提交/重新提交
- 办理操作: 审核通过、退回补正（带异常原因）、归档办结
- 批量处理: 支持多选单据批量通过/退回/归档，逐条返回成功/失败原因
- 后端校验: 详情按角色权限过滤；统一校验状态、版本(乐观锁)、责任人、截止时间、处理意见、审计备注、异常原因

## 统一校验规则

所有创建/提交/审核/退回/归档动作统一校验：

| 动作 | 责任人 | 截止时间 | 处理意见 | 审计备注 | 版本 | 异常原因 |
|---|---|---|---|---|---|---|
| 创建（发起） | ✅ 必填 | ✅ 必填 | ✅ 必填 | ✅ 必填 | - | - |
| 草稿提交 | ✅ 必填 | ✅ 必填 | ✅ 必填 | ✅ 必填 | ✅ 校验 | - |
| 待补正重提 | ✅ 必填 | ✅ 必填 | ✅ 必填 | ✅ 必填 | ✅ 校验 | - |
| 审核通过 | 可选 | 可选 | ✅ 必填 | ✅ 必填 | ✅ 校验 | - |
| 退回补正 | - | - | ✅ 必填 | ✅ 必填 | ✅ 校验 | ✅ 必填 |
| 复核归档 | - | - | ✅ 必填 | ✅ 必填 | ✅ 校验 | - |

## 接口说明

所有接口需在 Header 中携带 `x-auth-token`。错误统一返回：

```json
{ "error": "描述", "errors": ["逐条错误"], "errorType": "permission_denied|validation_error|missing_opinion|..." }
```

- `GET /api/users` - 用户列表（用于责任人选择）
- `GET /api/followup` - 列表查询（支持 status/followup_type/urgency/keyword 参数）
- `GET /api/followup/:id` - 详情（按角色权限过滤，含 canHandle 字段）
- `POST /api/followup` - 发起跟进单（角色：registrar / credit_officer）
- `POST /api/followup/:id/submit` - 草稿提交 / 待补正重新提交
- `POST /api/followup/:id/approve` - 审核通过 / 复核通过
- `POST /api/followup/:id/reject` - 退回补正（需 exception_reason）
- `POST /api/followup/:id/archive` - 复核负责人直接归档办结
- `POST /api/followup/batch/process` - 批量处理，逐条返回成功/失败原因
- `POST /api/followup/:id/attachments` - 上传附件

## 项目结构

```
trae-123-10/
├── backend/                     # Node + Fastify 后端
│   ├── src/
│   │   ├── server.js            # 服务入口 (0.0.0.0:8010)
│   │   ├── db.js                # SQLite 连接与 Schema
│   │   ├── seed.js              # 演示数据 Seed
│   │   ├── constants.js         # 角色/状态/类型常量
│   │   ├── utils.js             # 工具函数
│   │   └── routes/followup.js   # 跟进单接口路由
│   └── data/followup.db         # SQLite 数据库文件
└── frontend/                    # TanStack Start 前端
    ├── app.config.ts            # TanStack Start 配置（端口 3010）
    ├── app/
    │   ├── client.tsx           # TanStack Start 客户端入口
    │   ├── server.tsx           # TanStack Start SSR 入口
    │   ├── router.ts            # Router 工厂
    │   ├── routeTree.gen.js     # 自动生成的路由树
    │   ├── components/          # Header / Login / AppShell 等组件
    │   ├── pages/               # ListPage / DetailPage 页面组件
    │   ├── lib/                 # api.js / constants.js
    │   └── routes/              # TanStack Start 文件式路由
    │       ├── __root.tsx       # HTML 根路由
    │       ├── login.tsx        # /login 登录页（布局外）
    │       ├── _layout.tsx      # 认证布局（需登录）
    │       ├── _layout.index.tsx              # / 列表页
    │       └── _layout.followup.$id.tsx       # /followup/:id 详情页
    └── package.json             # 脚本: dev (vinxi dev) / build / preview
```
