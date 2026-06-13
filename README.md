# 工程监理公司 - 批量导入后校验进度报告系统

## 技术栈

- **前端**：SvelteKit 5 + TailwindCSS + Vite，端口 **3101**
- **后端**：NestJS + TypeScript，端口 **8101**
- **数据库**：SQLite（better-sqlite3），本地运行

## 快速启动

```bash
# 1. 启动后端（端口 8101）
cd backend
npm install
npm run seed    # 初始化数据库和演示数据
npm run start:dev

# 2. 启动前端（端口 3101，新终端）
cd frontend
npm install
npm run dev
```

访问地址：http://localhost:3101

## 端口与网络约定

| 项目 | 端口 | 配置位置 | 说明 |
|------|------|----------|------|
| 前端开发服务器 | **3101** | `frontend/vite.config.ts` `server.port` | 本地开发访问入口 |
| 后端 API 服务器 | **8101** | `backend/src/main.ts` `app.listen(8101)` | API 服务监听端口 |
| CORS 白名单 | http://localhost:3101 | `backend/src/main.ts` `app.enableCors` | 允许前端跨域访问 |
| API 代理 | /api → http://localhost:8101 | `frontend/vite.config.ts` `server.proxy` | 前端 `/api` 请求自动转发到后端 |

**API 调用方式**：前端使用相对路径 `/api/xxx`，由 Vite 代理转发，无需手动指定后端地址。

## 角色说明

| 角色 | 用户 | 权限 |
|------|------|------|
| 进度登记员 | 张监理（u1） | 发起/补正进度报告、批量导入 |
| 进度审核主管 | 李主管（u2） | 审核进度报告、退回补正 |
| 复核负责人 | 王总监（u3） | 复核归档、退回补正 |

## 状态流转

草稿（draft）→ 待审核（pending_review）→ 待复核（pending_approval）→ 已归档（approved）

退回路径：待审核/待复核 → 已退回（returned）→ 补正提交 → 待审核

## 业务模块

- **进度周报**（weekly）：报告周期、进度总结、完成事项、下周计划、问题
- **偏差分析**（deviation）：计划进度、实际进度、偏差率、偏差原因、纠偏措施
- **业主汇报**（owner）：里程碑达成、风险预警、总体评价、业主意见

## 源码交付结构

```
├── backend/src/
│   ├── reports/        # 进度报告模块（列表、详情、创建、办理、批量导入）
│   ├── export/         # 导出模块（报告导出、审计导出）
│   ├── batch/          # 批量模块（批次查询）
│   ├── audit/          # 审计模块（操作日志）
│   ├── users/          # 用户模块
│   └── database/       # 数据库模块
└── frontend/src/
    ├── routes/
    │   ├── +page.svelte          # 报告列表（含筛选、导出）
    │   ├── reports/[id]/+page.svelte  # 报告详情（含办理操作）
    │   ├── reports/new/+page.svelte   # 新建报告
    │   ├── batch/+page.svelte    # 批量导入（含逐条结果展示）
    │   └── audit/+page.svelte    # 审计日志（含筛选、导出）
    └── lib/
        └── api.ts       # API 接口封装
```

## 主要 API 接口

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/reports` | 报告列表（分页、筛选） |
| GET | `/api/reports/:id` | 报告详情（含处理记录） |
| POST | `/api/reports` | 新建报告 |
| POST | `/api/reports/:id/submit` | 提交审核 |
| POST | `/api/reports/:id/review` | 审核通过 |
| POST | `/api/reports/:id/approve` | 复核归档 |
| POST | `/api/reports/:id/return` | 退回补正 |
| POST | `/api/reports/:id/correct` | 补正提交 |
| POST | `/api/reports/batch` | 批量导入 |
| GET | `/api/export` | 报告导出（当前筛选结果） |
| GET | `/api/export/audit` | 审计导出（当前筛选结果） |
| GET | `/api/audit` | 审计日志列表 |
| GET | `/api/batch` | 导入批次列表 |

## 数据库

- 数据库文件：`backend/data/progress.db`
- 种子数据：`backend/src/seed.ts`
- 重置数据：删除 `progress.db` 后重新执行 `npm run seed`

**注意**：`*.db` 文件已在 `.gitignore` 中排除，不会提交到版本库。
