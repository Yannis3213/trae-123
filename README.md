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

数据库文件位于 `server/data/fresh_purchase.db`，首次启动自动创建。

手动初始化（可选）：

```bash
cd server
go run ./cmd/ --init-only
```

删除数据库重建：

```bash
rm -f server/data/fresh_purchase.db
# 重启后端即可自动重建
```

## 演示账号

| 角色 | 用户名 | 密码 | 姓名 | 权限说明 |
|------|--------|------|------|----------|
| 生鲜采购登记员 | `registrar1` | `123456` | 张三 | 发起/补正采购单 |
| 生鲜采购审核主管 | `audit1` | `123456` | 李四 | 办理（核验通过/失败） |
| 生鲜超市复核负责人 | `review1` | `123456` | 王五 | 复核/归档 |
| 采购员 | `purchaser1` | `123456` | 赵六 | 仅查看本人相关记录 |
| 门店主管 | `store_mgr1` | `123456` | 孙七 | 仅查看本门店记录 |
| 区域督导 | `area_sup1` | `123456` | 周八 | 复核前查看采购员/门店主管记录（只读） |

## 异常入口

系统内置以下异常场景演示数据：

| 异常类型 | 说明 | 查看方式 |
|----------|------|----------|
| 缺材料（missing_material） | 采购单缺少必要证明材料 | 采购单详情 → 失败记录红色卡片 |
| 逾期（overdue） | 采购单超过办理时限 | 列表行逾期天数红色角标 |
| 退回（returned） | 审核不通过被退回 | 详情内退回原因卡片 |
| 并发冲突（concurrent_conflict） | 多人同时操作导致冲突 | 操作时弹窗提示，提供刷新选项 |

异常数据通过种子数据自动写入，查看编号 `XS202606220008`（缺材料）和 `XS202606220009`（逾期）的采购单。

## CORS 白名单

后端 CORS 中间件允许的来源：

- `http://localhost:3006`
- `http://127.0.0.1:3006`

修改 CORS 白名单：编辑 `server/internal/middleware/cors.go` 中的 `AllowOrigins` 列表。

## 接口地址

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| POST | `/api/auth/login` | 登录 | 公开 |
| GET | `/api/orders` | 采购单列表 | 登录用户 |
| GET | `/api/orders/:id` | 采购单详情 | 登录用户 |
| POST | `/api/orders` | 创建采购单 | 登记员 |
| POST | `/api/orders/:id/action` | 采购单操作 | 角色限定 |
| POST | `/api/orders/batch` | 批量操作 | 审核主管/复核负责人 |
| POST | `/api/orders/:id/attachments` | 上传附件 | 登录用户 |
| GET | `/api/orders/:id/evidence` | 证据摘要 | 登录用户 |
| GET | `/api/statistics` | 统计面板 | 登录用户 |

接口基础地址：`http://localhost:8006`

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
