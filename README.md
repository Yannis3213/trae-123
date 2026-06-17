# 燃气服务公司-批量导入后校验燃气报修单

## 项目简介

燃气服务公司一线口径的「批量导入后校验燃气报修单系统」，支持按岗位（客服坐席、安检主管、运营负责人）拆分页面视角，实现燃气报修单从用户报修、抢险派工到处置回访的连续办理。系统严格校验权限和状态流转，确保流程合规。

## 技术栈

- **前端**：React 18 + Vite 5（端口 3006）
- **后端**：Go + Chi 路由框架（端口 8006）
- **数据库**：SQLite（本地文件 `backend/gas_repair.db`）

## 办理链路

燃气报修单连续办理流程：

```
用户报修 → 抢险派工 → 审核 → 处置回访 → 已同步
  (agent)    (agent)  (supervisor) (agent)  (manager)
```

- 每个节点在列表页以「办理节点」列展示（报修→派工→审核→回访→同步）
- 工单详情页顶部展示进度条，已完成节点高亮
- 三岗位页面统一「待审核 / 审核通过 / 已同步」三类页签

## SQLite Seed 数据

首次启动后端时自动执行 seed，创建以下数据：

### 演示账号

| 用户名 | 密码 | 角色 | 显示名 |
|--------|------|------|--------|
| agent01 | agent123 | agent（客服坐席） | 客服坐席-张敏 |
| supervisor01 | super123 | supervisor（安检主管） | 安检主管-李强 |
| manager01 | manager123 | manager（运营负责人） | 运营负责人-王芳 |

### 五类演示数据

1. **可回访工单**（RQ20240001）：线上来源，普通紧急程度，审核通过状态（v3），已派工已审核，等待处置回访，工作流节点高亮"可回访"
2. **缺证据工单**（RQ20240002）：导入来源，批次号 BATCH001，标记为证据缺失，存在导入差异（reporter_name: "王建国" vs "王建囯"；reporter_phone: "13800138002" vs "13800138020"）
3. **逾期工单**（RQ20240003）：线上来源，紧急程度，报修时间为7天前，标记为逾期，待派工待审核
4. **已回访工单**（RQ20240004）：导入来源，批次号 BATCH001，完整生命周期演示（退回补正→补正提交→抢险派工→审核通过→处置回访），当前审核通过状态（v5），已完成处置回访，等待运营确认同步
5. **状态冲突工单**（RQ20240005）：线上来源，特急，历史记录中有"审核通过"操作但工单实际状态仍为"待审核"，exception_reason 记录冲突原因，工作流节点高亮"状态冲突"警告

### 补正入口

- 工单 RQ20240004 已完成补正并审核通过，可作为回访操作入口
- 被退回的工单在客服坐席视图中可见"补正"按钮
- 工单详情页也会展示退回补正原因面板和补正按钮
- 补正页面会预填原有信息，提交后清除 correction_reason 和 evidence_missing 标记

## 本地运行说明

### 前置条件

- Go 1.21+
- Node.js 18+
- GCC（SQLite CGO 依赖）

### 启动后端

```bash
cd backend
go mod tidy
go build -o gas-repair-backend .
./gas-repair-backend
```

后端启动在 `http://localhost:8006`，首次运行自动创建 `gas_repair.db` 并插入 seed 数据。

### 启动前端

```bash
cd frontend
npm install
npm run dev
```

前端启动在 `http://localhost:3006`。

### CORS 白名单配置

- 后端 CORS 中间件仅允许 `http://localhost:3006` 跨域访问
- 前端 API 请求地址配置为 `http://localhost:8006`
- 如需修改端口，请同步修改：
  - 后端 `middleware/cors.go` 中的允许来源
  - 前端 `src/api/index.js` 中的 `BASE_URL`
  - 前端 `vite.config.js` 中的 proxy 配置

## 状态枚举

| 状态 | 标签颜色 | 说明 |
|------|---------|------|
| 待审核 | 橙色 | 新建或退回补正后的初始状态 |
| 审核通过 | 绿色 | 安检主管审核通过 |
| 已同步 | 蓝色 | 运营负责人确认同步 |

状态流转严格遵循：**待审核 → 审核通过 → 已同步**，不允许跨状态或逆向流转（退回补正保持待审核）。

## 角色与权限

| 角色 | 可操作 | 页面 |
|------|--------|------|
| 客服坐席（agent） | 新建、编辑（仅待审核）、抢险派工（仅待审核）、补正被退回工单、处置回访（仅审核通过） | `/agent` |
| 安检主管（supervisor） | 审核（通过/退回）待审核工单 | `/supervisor` |
| 运营负责人（manager） | 确认同步审核通过的工单 | `/manager` |

## 接口校验规则

- **重复提交拦截**：基于 version 字段乐观锁，提交时 version 不匹配则拒绝（错误码 DUPLICATE_SUBMIT）
- **跨角色操作拦截**：非当前角色可执行的操作将被拒绝（错误码 CROSS_ROLE）
- **状态顺序校验**：不合法的状态变更将被拒绝（错误码 INVALID_STATUS_TRANSITION）
- **抢险派工校验**：仅待审核状态可派工，已存在 `dispatch_time` 的工单禁止重复派工（异常原因写回原工单）
- **处置回访校验**：仅审核通过状态可回访，已存在 `callback_time` 的工单禁止重复回访（异常原因写回原工单）
- **运营确认校验**：运营负责人确认同步前必须已完成处置回访（`callback_time` 非空）
- **异常处理**：校验失败时工单停在原队列，`exception_reason` 同步到接口响应和前端页面

## 接口列表

| 方法 | 路径 | 角色 | 说明 |
|------|------|------|------|
| POST | `/api/login` | 公开 | 登录 |
| GET | `/api/me` | 认证用户 | 获取当前用户信息 |
| GET | `/api/orders` | 认证用户 | 工单列表（支持筛选分页） |
| GET | `/api/orders/{id}` | 认证用户 | 工单详情（含差异和历史） |
| POST | `/api/orders` | agent | 创建工单 |
| PUT | `/api/orders/{id}` | agent | 修改工单 |
| POST | `/api/orders/{id}/dispatch` | agent | 抢险派工 |
| POST | `/api/orders/{id}/review` | supervisor | 审核（通过/退回） |
| POST | `/api/orders/{id}/callback` | agent | 处置回访 |
| POST | `/api/orders/{id}/confirm` | manager | 确认同步 |
| POST | `/api/orders/{id}/correct` | agent | 补正提交 |
| GET | `/api/stats` | 认证用户 | 统计数据 |
| GET | `/api/export` | 认证用户 | 导出 CSV |
| GET | `/api/notifications` | 认证用户 | 通知列表 |
| PUT | `/api/notifications/{id}/read` | 认证用户 | 标记通知已读 |
