# 公关传播团队-批量导入后校验发布确认单系统

## SQLite Seed

数据库文件位于 `server/data/pr_confirmation.db`，首次启动自动创建并写入 seed 数据：

- 3 个演示账号（密码均为 `123456`）
- 8 条发布确认单（含四类演示数据：缺证据、越权、旧版本、状态冲突）
- 8 条审计轨迹
- 1 条批量导入记录（2 成功 + 2 失败）

## 演示账号

| 用户名 | 密码 | 角色 | 可操作 |
|--------|------|------|--------|
| registrar | 123456 | 发布确认登记员 | 补正 |
| supervisor | 123456 | 发布确认审核主管 | 办理 |
| reviewer | 123456 | 公关传播团队复核负责人 | 复核归档 |

## 四类演示数据

| 编号 | 标题 | 冲突类型 | 状态 |
|------|------|----------|------|
| CF-2026-001 | 新产品发布确认单-缺证据 | — | 待补正 |
| CF-2026-002 | 品牌活动发布确认单-越权 | — | 待办理 |
| CF-2026-003 | 危机公关发布确认单-旧版本 | 版本冲突 | 待复核 |
| CF-2026-004 | 媒体沟通发布确认单-状态冲突 | 状态冲突 | 补正中 |

## 补正入口

登录 registrar 账号后，在发布确认单列表或详情页中，对状态为「草稿/待补正/补正中/已退回」的单据点击「补正」按钮即可进入补正流程。

## 本地启动命令

```bash
# 后端（端口 8002）
cd server
go run .

# 前端（端口 3002）
cd ..
npm run dev
```

启动后访问 http://localhost:3002

## CORS 白名单

- `http://localhost:3002`

## 接口地址

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | /api/login | 登录 |
| GET | /api/confirmation-forms | 发布确认单列表 |
| GET | /api/confirmation-forms/:id | 发布确认单详情 |
| POST | /api/confirmation-forms | 创建发布确认单 |
| PUT | /api/confirmation-forms/:id/rectify | 补正（仅 registrar） |
| PUT | /api/confirmation-forms/:id/process | 办理（仅 supervisor） |
| PUT | /api/confirmation-forms/:id/review | 复核归档（仅 reviewer） |
| POST | /api/confirmation-forms/:id/evidence | 上传证据 |
| GET | /api/confirmation-forms/:id/evidence | 获取证据列表 |
| GET | /api/confirmation-forms/:id/audit-trails | 发布确认单审计轨迹 |
| POST | /api/batch-imports | 批量导入 |
| GET | /api/batch-imports | 批量导入列表 |
| GET | /api/batch-imports/:batchId | 批量导入详情 |
| POST | /api/batch-imports/:batchId/advance | 批量推进 |
| GET | /api/audit-trails | 审计轨迹列表 |
| GET | /api/stats | 统计 |

## 端口

- 前端：3002
- 后端：8002
