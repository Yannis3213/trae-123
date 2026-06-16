# 社区团购平台 - 批量导入后校验冷链配送单

冷链配送单从批量导入到校验、复核、归档的完整管理流程。围绕冷链配送单组织批量结果、审计轨迹、列表与详情，状态变更回到冷链配送单本身。

## 技术栈

| 层 | 技术 | 端口 |
|---|---|---|
| 前端 | Remix v2 + React 18 + Tailwind CSS + TypeScript | 3008 |
| 后端 | Go Fiber v2 + SQLite | 8008 |
| 数据库 | SQLite（本地文件 `backend/data/coldchain.db`） | - |

## 数据库初始化

后端首次启动时自动创建 SQLite 数据库文件及全部表结构（`users`、`cold_chain_orders`、`batch_imports`、`import_details`、`retry_records`、`audit_logs`），无需手动建表。

首次使用需调用种子接口写入演示数据：

```bash
curl -X POST http://localhost:8008/api/seed
```

## 演示账号

| 用户名 | 密码 | 角色 | 权限 |
|--------|------|------|------|
| lvyue01 | demo123 | 履约专员 | 创建/编辑配送单、提交复核（草稿→待复核） |
| citymgr01 | demo123 | 城市经理 | 归档（待复核→已归档）、退回补正（待复核→草稿） |
| leader01 | demo123 | 团长运营 | 只读查看，无权变更状态 |

## 本地启动

### 前置条件

- Go 1.21+
- Node.js 18+
- GCC（SQLite CGO 编译需要，macOS 自带）

### 启动后端

```bash
cd backend
go run main.go
```

后端服务监听 `http://localhost:8008`，首次运行自动初始化数据库。

### 启动前端

```bash
cd frontend
npm install
npm run dev
```

前端开发服务器监听 `http://localhost:3008`，CORS 已配置允许 `localhost:3008` 跨域请求 `localhost:8008`。

### 一键种子数据

两个服务启动后，先调用种子接口初始化演示数据：

```bash
curl -X POST http://localhost:8008/api/seed
```

然后访问 `http://localhost:3008` 使用演示账号登录。

## 状态流转

```
草稿 ──(履约专员)──→ 待复核 ──(城市经理)──→ 已归档
                      │
                      └──(城市经理)──→ 草稿（退回补正）
```

- **草稿**：新建或退回补正后的初始状态，仅草稿可编辑
- **待复核**：履约专员提交复核后等待城市经理审核
- **已归档**：城市经理审核通过的终态

角色约束：
- 履约专员不能替城市经理归档
- 团长运营不能跳处理环节，无权变更任何状态
- 每次状态变更版本号+1，审计日志记录操作人、前后状态和原因

## 批量导入

导入冷链配送单时自动区分三种情况：

| 类型 | 条件 | 处理方式 |
|------|------|----------|
| 新增 | 单号不存在 | 创建新记录 |
| 覆盖 | 单号已存在且状态为草稿 | 更新已有记录，版本号+1 |
| 冲突 | 单号已存在且状态非草稿 | 标记为失败，不覆盖 |

失败的导入记录保留完整原始数据，支持重试，重试记录不丢失。

## 导出

导出仅输出当前筛选范围内的数据，不会全量乱出。筛选条件与列表页一致：状态、异常类型、日期范围、处理人、关键词。

## 常见异常

| 异常场景 | 描述 | 对应样例单号 |
|----------|------|-------------|
| 顺利流程 | 正常签收、温度达标、已归档 | CC20240101001 |
| 缺材料 | 缺少温度记录单，待复核 | CC20240101002 |
| 超时/逾期 | 到达温度超标（12.5℃），草稿 | CC20240101003 |
| 退回补正 | 被城市经理退回补正，回到草稿 | CC20240101004 |
| 状态冲突 | 系统状态不一致，待复核 | CC20240101005 |
| 角色越权 | 团长运营尝试变更状态 | API 返回 403 |
| 导入冲突 | 批量导入覆盖非草稿订单 | 导入结果标记为冲突 |
| 重试成功 | 冲突订单变为草稿后重试导入 | 重试记录完整保留 |

## 项目结构

```
├── backend/
│   ├── main.go              # 入口：初始化DB、CORS、路由
│   ├── go.mod / go.sum
│   ├── database/
│   │   └── db.go            # SQLite 连接与建表
│   ├── models/
│   │   └── models.go        # 数据结构定义
│   ├── handlers/
│   │   ├── auth.go          # 登录/当前用户
│   │   ├── order.go         # 配送单 CRUD、状态变更、导出
│   │   ├── batch.go         # 批量导入、批次查询、重试
│   │   ├── audit.go         # 审计日志查询
│   │   └── seed.go          # 种子数据
│   └── middleware/
│       └── auth.go          # 认证中间件
├── frontend/
│   ├── package.json
│   ├── vite.config.ts       # Vite 配置，端口 3008
│   ├── app/
│   │   ├── root.tsx
│   │   ├── routes/
│   │   │   ├── _index.tsx           # 首页重定向
│   │   │   ├── login.tsx            # 登录页
│   │   │   ├── orders._index.tsx    # 配送单列表
│   │   │   ├── orders.$id.tsx       # 配送单详情
│   │   │   ├── batch.import.tsx     # 批量导入
│   │   │   ├── batch._index.tsx     # 导入记录
│   │   │   └── audit._index.tsx     # 审计日志
│   │   ├── components/
│   │   │   ├── Layout.tsx           # 应用外壳+导航
│   │   │   ├── StatusBadge.tsx      # 状态徽章
│   │   │   ├── OrderTable.tsx       # 配送单表格
│   │   │   ├── AuditTimeline.tsx    # 审计时间线
│   │   │   └── BatchResultTable.tsx # 批量结果表格
│   │   └── utils/
│   │       └── api.ts               # API 客户端
│   └── ...
└── README.md
```
