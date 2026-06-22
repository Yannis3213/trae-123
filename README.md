# 生鲜超市-历史记录追溯生鲜采购单系统

## 项目概述

生鲜采购单全生命周期管理系统，按岗位拆分操作权限，原始记录与补录记录分栏呈现，全流程可追溯。

## 技术栈

- 前端：React 18 + Vite + TailwindCSS + Zustand（端口 **3006**）
- 后端：Go + Gin（端口 **8006**）
- 数据库：SQLite（本地文件 `server/data/fresh_purchase.db`）

## 本地启动

### 前置条件

- Node.js >= 18
- Go >= 1.21
- GCC（SQLite CGO 编译需要）

### 1. 启动后端

```bash
cd server
go build -o fresh-purchase-server ./cmd/
./fresh-purchase-server
```

后端启动后监听 `http://localhost:8006`，首次启动自动初始化 SQLite 数据库并写入种子数据。

### 2. 启动前端

```bash
npm install
npm run dev
```

前端启动后监听 `http://localhost:3006`，API 请求自动代理到后端 8006 端口。

### 一键启动（两个终端）

```bash
# 终端1：后端
cd server && go run ./cmd/

# 终端2：前端
npm run dev
```

## SQLite 初始化

数据库文件位于 `server/data/fresh_purchase.db`，首次启动后端自动创建表结构并写入种子数据（12 条采购单、4 类异常样例、6 个演示账号）。

删除数据库重建（重置所有数据）：

```bash
rm -f server/data/fresh_purchase.db
# 重启后端即可自动重建
```

初始化方式：
- 自动：`go run ./cmd/` 启动时自动调用 `InitDB()`
- 建表：`repository/db.go` 中的 `createTables()` + `createIndexes()`
- 种子数据：`repository/db.go` 中的 `seedData()`，仅当 `users` 表为空时执行

## 演示账号

| 角色 | 用户名 | 密码 | 姓名 | 权限说明 |
|------|--------|------|------|----------|
| 生鲜采购登记员 | `registrar1` | `123456` | 张登记 | 发起/补正采购单 |
| 生鲜采购审核主管 | `audit1` | `123456` | 李审核 | 办理（核验通过/失败） |
| 生鲜超市复核负责人 | `review1` | `123456` | 王复核 | 复核/归档 |
| 采购员 | `purchaser1` | `123456` | 赵采购 | 仅查看本人相关记录 |
| 门店主管 | `store_mgr1` | `123456` | 钱店长 | 仅查看本门店记录 |
| 区域督导 | `area_sup1` | `123456` | 孙督导 | 复核前查看采购员/门店主管记录（只读） |

## 异常入口

系统内置 **4 类固定异常样例**（`is_demo=1`），为只读演示数据，不允许修改或批量操作。

样例数据通过后端只读接口 `/api/demo/examples` 公开访问，前端首页「异常样例快速入口」卡片直接点击即可直达对应采购单详情的失败记录区域。

| 异常类型 | 订单号 | 失败摘要 | 附件 | 操作轨迹 |
|----------|--------|----------|------|----------|
| 缺材料（missing_material） | `XS202606080001` | 冷链运输资质证明缺失 | 冷链资质证明.pdf | 李审核 · 核验不通过 |
| 逾期（overdue） | `XS202606190001` | 供应商到货逾期超过48小时，蔬菜部分已不新鲜 | 到货延误确认单.pdf | 李审核 · 核验不通过 |
| 退回（returned） | `XS202606120001` | 鲜羊肉价格异常高于市场均价30%，作退回处理 | 价格对比分析报告.pdf | 李审核 · 退回 |
| 并发冲突（concurrent_conflict） | `XS202606200001` | 并发更新冲突，订单已被其他操作员修改 | 并发操作日志.txt | 系统 · 自动记录并发冲突 |

访问方式：
- 首页「异常样例快速入口」卡片 → 点击直达详情失败记录区
- 订单队列筛选 → 失败类型下拉选择
- 公开接口：`GET /api/demo/examples`（无需登录）
- 列表行内显示失败类型标识，演示订单标记「只读样例」且不可批量选择

所有异常样例均包含：原始记录、补录记录、操作轨迹、失败原因、证据摘要、附件，完整关联可追溯。

## CORS 白名单

后端 CORS 中间件允许的来源：

- `http://localhost:3006`
- `http://127.0.0.1:3006`

修改 CORS 白名单：编辑 `server/internal/middleware/cors.go` 中的 `AllowOrigins` 列表。

## 接口地址

接口基础地址：`http://localhost:8006`

前端通过 Vite dev server 代理 `/api` 到后端，直接使用相对路径即可。

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| POST | `/api/auth/login` | 登录 | 公开 |
| GET | `/api/demo/examples` | 异常样例列表 | 公开 |
| GET | `/api/orders` | 采购单列表（支持 `failure_type` 参数筛选） | 登录用户 |
| GET | `/api/orders/:id` | 采购单详情 | 登录用户 |
| POST | `/api/orders` | 创建采购单 | 登记员 |
| POST | `/api/orders/:id/action` | 采购单操作（演示数据禁止） | 角色限定 |
| POST | `/api/orders/batch` | 批量操作（演示数据禁止） | 审核主管/复核负责人 |
| POST | `/api/orders/:id/attachments` | 上传附件 | 登录用户 |
| GET | `/api/orders/:id/evidence` | 证据摘要 | 登录用户 |
| GET | `/api/statistics` | 统计面板 | 登录用户 |

## 端口说明

| 服务 | 端口 | 说明 |
|------|------|------|
| 前端开发服务器 | 3006 | Vite dev server |
| 后端 API 服务器 | 8006 | Go + Gin |

前端开发服务器自动将 `/api` 请求代理到后端 8006 端口。

## 项目结构

```
├── src/                          # 前端源码
│   ├── api/client.ts             # API 客户端
│   ├── components/               # React 组件
│   │   ├── Layout.tsx            # 主布局
│   │   ├── LoginPage.tsx         # 登录页
│   │   ├── OrderQueue.tsx        # 采购单队列
│   │   ├── OrderDetail.tsx       # 采购单详情
│   │   ├── OrderCreateModal.tsx  # 新建采购单弹窗
│   │   ├── BatchActionBar.tsx    # 批量操作栏
│   │   ├── EvidenceDrawer.tsx    # 证据摘要抽屉
│   │   ├── StatisticsPanel.tsx   # 统计面板
│   │   ├── StatusBadge.tsx       # 状态徽章
│   │   └── RoleGuard.tsx         # 角色守卫
│   ├── store/                    # Zustand 状态管理
│   │   ├── auth.ts               # 认证状态
│   │   └── order.ts              # 订单状态
│   ├── types/index.ts            # TypeScript 类型定义
│   └── App.tsx                   # 路由配置
├── server/                       # 后端源码
│   ├── cmd/main.go               # 入口文件
│   ├── internal/
│   │   ├── controller/           # 控制器层
│   │   ├── service/              # 服务层
│   │   ├── repository/           # 仓储层
│   │   ├── middleware/           # 中间件（认证/CORS/角色）
│   │   └── model/model.go        # 数据模型
│   └── data/                     # SQLite 数据文件目录
└── .trae/documents/              # 产品文档
```
