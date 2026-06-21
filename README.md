# 新能源汽车充电站-历史记录追溯设备巡检单系统

## 系统概述

面向运维工程师的设备巡检单管理系统，核心流程覆盖**充电桩巡检 → 故障上报 → 修复验收**的连续办理，支持补正、办理、复核与异常原因的 SQLite 全链路追溯。通知、统计、导出作为辅助功能。

## 技术栈

| 层 | 技术 |
|---|---|
| 前端 | Remix + React 18 + TypeScript + Vite |
| 后端 | Rust Axum 0.7 |
| 数据库 | 本地 SQLite（rusqlite） |
| 端口 | 前端 `3004`，后端 `8004` |

## 本地运行

### 前置条件

- Rust 1.75+（`rustup` 安装）
- Node.js 18+ / npm 9+

### 启动后端

```bash
cd backend
cargo run
```

后端启动在 `http://localhost:8004`，首次运行自动创建 `charging_inspection.db` 并初始化表结构与演示数据。

### 启动前端

```bash
cd frontend
npm install
npm run dev
```

前端启动在 `http://localhost:3004`，API 请求代理到后端 `http://localhost:8004`。

## SQLite 初始化

后端启动时自动执行 `db::init_schema`，创建以下 7 张表：

| 表名 | 用途 |
|------|------|
| `users` | 用户与角色（admin / inspector / reviewer） |
| `inspection_forms` | 设备巡检单主表，含 9 种状态 |
| `inspection_items` | 巡检项目，支持原值与补录标记 |
| `form_status_log` | 状态流转日志，串起补正、办理、复核全链路 |
| `supplement_records` | 补录记录，保留原始值与补录值 |
| `anomaly_records` | 异常原因记录，异常停队列时写入 |
| `notifications` | 通知消息 |

巡检单状态机：

```
待签收(pending_sign) → 巡检中(inspecting) → 正常完成(normal_complete)
                                        ↘ 异常上报(anomaly_reported) → 故障确认(fault_confirmed)
                                                                          → 修复提交(repair_submitted)
                                                                            → 修复验收(repair_accepted)
任意可处理状态 → 已退回(returned) → 补正中(correcting) → 回到退回前状态
```

## 演示账号

| 角色 | 用户名 | 密码 | 权限 |
|------|--------|------|------|
| 系统管理员 | `admin` | `admin123` | 全部操作 |
| 巡检员 | `inspector1` | `insp123` | 签收、巡检、正常完成、异常上报 |
| 审核员 | `reviewer1` | `rev123` | 确认故障、验收通过、退回 |

预置 3 条巡检单：
- `INS-2024-001`：城南充电站 P-001，待签收
- `INS-2024-002`：城北充电站 P-002（紧急），巡检中
- `INS-2024-003`：城东充电站 P-003，异常上报（外壳裂纹）

## 历史补录异常样例

### 补录不覆盖原值

巡检单详情页同时展示**原记录**与**补录记录**：

```
┌──────────┬────────────┬────────────┬──────────┐
│ 检查项目  │ 原始检查值   │ 补录检查值   │ 标准值    │
├──────────┼────────────┼────────────┼──────────┤
│ 充电接口  │ 接触不良     │ 已更换接口   │ 正常      │
│ 外观检查  │ 有裂纹       │ 已更换外壳   │ 正常      │
└──────────┴────────────┴────────────┴──────────┘
```

补录通过 `POST /api/inspections/:id/supplement` 提交，系统在 `inspection_items` 表新增 `is_supplement=1` 的记录并关联 `original_item_id`，同时在 `supplement_records` 表记录原始值、补录值与补正原因。

### 异常停队列

提交处理结果时若检测到异常（如巡检项异常、越权操作、缺少补正原因），系统：
1. 停止巡检单在原队列的流转
2. 将异常原因写入 `anomaly_records` 表
3. 异常原因同步返回到页面和 API 响应

### 批量处理容错

批量操作（如批量签收、批量验收）时，每条记录独立处理：
- 成功项继续走流程
- 失败项返回具体原因：

| 错误类型 | 中文说明 | 触发场景 |
|----------|---------|---------|
| `missing_evidence` | 缺证据 | 补正未提供补录值或补正原因 |
| `unauthorized` | 越权 | 当前角色无权执行该操作 |
| `old_version` | 旧版本 | 提交的数据版本已被他人更新 |
| `status_conflict` | 状态冲突 | 当前状态不允许该操作 |

## 追溯入口

1. **详情页追溯**：点击巡检单卡片进入详情页，查看状态流转时间线、原始与补录对比、异常记录
2. **API 追溯**：`GET /api/inspections/:id/history` 返回完整状态变更链，`GET /api/inspections/:id/supplements` 返回所有补录记录
3. **统计页追溯**：`/statistics` 页面展示各状态分布、各站点分布与近期异常
4. **导出追溯**：`/export` 页面按条件导出 CSV，含全部状态与补录信息

## CORS 白名单与接口地址

- CORS 允许来源：`http://localhost:3004`
- 前端 API 基地址：`http://localhost:8004`
- 后端监听：`0.0.0.0:8004`

## API 概览

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/auth/login` | 登录获取 JWT |
| GET | `/api/auth/me` | 当前用户信息 |
| GET | `/api/inspections` | 巡检单列表（分页、筛选） |
| GET | `/api/inspections/:id` | 巡检单详情（含原值与补录） |
| POST | `/api/inspections` | 创建巡检单 |
| POST | `/api/inspections/:id/action` | 处理巡检单（签收/完成/上报/确认/验收/退回/补正） |
| POST | `/api/inspections/batch` | 批量处理 |
| GET | `/api/inspections/:id/history` | 状态流转历史 |
| GET | `/api/inspections/:id/supplements` | 补录记录 |
| POST | `/api/inspections/:id/supplement` | 新增补录 |
| GET | `/api/notifications` | 通知列表 |
| PUT | `/api/notifications/:id/read` | 标记已读 |
| GET | `/api/statistics` | 统计数据 |
| GET | `/api/export` | 导出 CSV |
