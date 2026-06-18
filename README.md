# 农业合作社-批量导入后校验农机服务单系统

月底农机预约集中冒头时，田间管理员需要的不是展示页，而是能把批量导入后校验农机服务单当场跑通的工作系统。

## 数据库初始化

系统使用 **SQLite** 作为本地数据库，数据库文件位于 `server/data/agri.db`，首次启动后端服务时自动完成以下操作：

1. 创建 `data/` 目录（如不存在）
2. 初始化 `service_orders`、`import_records`、`operation_logs` 三张表
3. 写入 6 条演示数据（涵盖顺利、缺证据、逾期、退回补正、状态冲突等场景）

无需手动建表或执行 SQL 脚本。

## 演示账号

本系统为单机本地部署，暂不设登录鉴权。操作人角色通过下拉选择：

| 角色 | 职责范围 |
|------|---------|
| 田间管理员 | 补齐材料、创建服务单、批量导入 |
| 农技员 | 办理作业确认 |
| 合作社主任 | 收口签收、审计备注 |

演示数据中涉及的责任人：**李主任**、**赵主任**；操作员：**张农技**、**王农技**、**陈农技**、**刘农技**。

## 常见异常

| 异常现象 | 原因 | 处理方式 |
|---------|------|---------|
| 后端启动报 `database is locked` | SQLite 文件被其他进程占用 | 关闭其他连接或删除 `server/data/agri.db` 重新启动 |
| 前端请求 404 / 502 | 后端未启动或端口不对 | 确认后端在 8001 端口运行 |
| 批量导入全部 conflict | 导入模式选了「新增」但单号已存在 | 改用「覆盖」或「冲突」模式 |
| 状态流转报 invalid transition | 不允许的状态跳转（如从待签收直接跳到自身） | 检查当前状态是否允许目标状态 |
| 前端页面空白 | `node_modules` 未安装 | 执行 `npm install` |
| SQLite 驱动编译失败 | 缺少 C 编译器（CGO 依赖） | 安装 Xcode Command Line Tools：`xcode-select --install` |

## 本地启动方式

### 环境要求

- Go 1.21+（需启用 CGO，因为 go-sqlite3 依赖）
- Node.js 18+ / npm 9+
- macOS / Linux（Windows 需确保 CGO 编译环境可用）

### 1. 启动后端服务（端口 8001）

```bash
cd server
go mod tidy
go run main.go
```

后端启动成功后会输出：

```
Server starting on :8001
```

数据库文件自动创建在 `server/data/agri.db`。

### 2. 启动前端服务（端口 3001）

```bash
cd client
npm install
npm run dev
```

前端启动后访问：**http://localhost:3001**

### 端口与 CORS 说明

| 服务 | 端口 | 说明 |
|------|------|------|
| 前端 Vite Dev Server | 3001 | 通过 proxy 将 `/api` 请求转发至 8001 |
| 后端 Go Fiber | 8001 | CORS 允许 `http://localhost:3001` |

前端的 `vite.config.js` 已配置代理：

```js
proxy: {
  '/api': {
    target: 'http://localhost:8001',
    changeOrigin: true,
  },
}
```

后端 `main.go` 已配置 CORS：

```go
app.Use(cors.New(cors.Config{
    AllowOrigins: "http://localhost:3001",
    AllowMethods: "GET,POST,PUT,DELETE,OPTIONS",
    AllowHeaders: "Origin,Content-Type,Accept,Authorization",
    AllowCredentials: true,
}))
```

两者保持同步，无需额外配置。

## 功能概览

### 主工作区

三栏布局，按状态分区：
- **农机服务单登记**：展示所有「待签收」服务单
- **过程核验**：展示所有「异常回传」服务单及异常原因
- **复核归档**：展示所有「签收完成」服务单及费用结算

### 状态流转

```
待签收 → 异常回传 → 待签收（补正后重新流转）
待签收 → 签收完成
异常回传 → 签收完成
签收完成 → 异常回传（发现问题回退）
```

状态限定在 **待签收**、**异常回传**、**签收完成** 三个值内，审计备注可追踪每次变更。

### 批量导入

支持三种模式：
- **新增（add）**：单号已存在则跳过并标记冲突
- **覆盖（overwrite）**：单号已存在则直接覆盖更新
- **冲突（conflict）**：单号已存在则标记冲突后覆盖

导入失败记录保留重试次数和最后重试时间，支持按批次号重试。

### 场景覆盖

每张服务单的 `scene` 字段覆盖五种场景：

| 场景 | 说明 |
|------|------|
| normal | 顺利流转 |
| missing_evidence | 缺证据需补正 |
| overdue | 已逾期 |
| returned_correction | 退回补正 |
| status_conflict | 状态冲突待核实 |
