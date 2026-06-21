# 企业人事共享中心 - 月底集中处理异动申请系统

基于 **SvelteKit + Node.js + Hono + SQLite** 的企业人事异动申请集中处理系统，聚焦异动申请在「调岗调薪 → 预算校验 → 生效确认」之间的流转。

## 一、功能概览

本系统围绕**异动申请**这一条主线，提供以下能力：

### 1.1 核心流转
异动申请按以下状态在不同角色之间流转：

```
草稿 (draft, 人事专员)
    ↓ 提交
调岗调薪待复核 (pending_transfer_salary_review, 薪酬主管)
    ↓ 通过            ↘ 退回
预算校验待复核 (pending_budget_verify, 薪酬主管)    待补正 (pending_correction, 人事专员)
    ↓ 通过            ↘ 退回
生效确认待复核 (pending_effective_confirm, HRBP负责人)
    ↓ 通过            ↘ 退回
已归档 (archived)
```

### 1.2 角色与职责队列

| 角色 | 职责 | 可处理的队列 |
|------|------|------|
| 人事专员（hr_specialist） | 异动申请登记、维护入口数据、补正退回信息 | 草稿、待补正 |
| 薪酬主管（salary_supervisor） | 调岗调薪复核、预算校验 | 调岗调薪待复核、预算校验待复核 |
| HRBP负责人（hrbp_manager） | 生效确认、归档 | 生效确认待复核、已归档 |

### 1.3 异常覆盖
系统记录以下四类异常数据：
- **缺材料**（missing_materials）：缺少绩效评估表、审批单等必要附件
- **逾期**（overdue）：超过截止日期未完成办理
- **退回**（returned）：复核过程中被退回补正
- **并发冲突**（concurrent_conflict）：多人同时编辑同一份异动申请

### 1.4 主要功能
- **异动申请列表**：按逾期 / 临期 / 正常分组展示，支持按状态、角色队列、异常类型、关键字筛选
- **异动申请详情**：包含调岗调薪信息、预算影响、附件、异常记录、处理记录（审计轨迹）、审计备注
- **详情办理**：针对当前状态提供可操作区域，办理时同步留下状态、证据和异常原因
- **详情补正**：草稿和待补正状态下可继续编辑/补正信息
- **批量操作**：支持批量提交复核、批量通过/退回等
- **审计轨迹**：每次状态变更都保留处理记录、操作人、证据、备注
- **附件管理**：异动申请关联材料上传
- **审计备注**：支持在申请上加注提醒、标记、异常提示等

## 二、演示账号

数据库已预置 3 个演示账号，启动后可在登录页选择：

| 用户名 | 姓名 | 角色 | 说明 |
|--------|------|------|------|
| `hr_zhang` | 张人事 | 人事专员 | 可新建异动申请、维护草稿、补正被退回的申请 |
| `salary_li` | 李薪酬 | 薪酬主管 | 负责调岗调薪复核和预算校验 |
| `hrbp_wang` | 王HRBP | HRBP负责人 | 负责生效确认和最终归档 |

## 三、预置数据（异常样例）

首次启动会自动通过 `seed.ts` 初始化 6 条异动申请，覆盖常见场景：

| 申请编号 | 员工 | 异动类型 | 状态 | 包含的异常样例 |
|----------|------|----------|------|----------------|
| CR-2026-0601 | 陈明 | 调岗调薪 | 调岗调薪待复核 | 临期（is_near_due） |
| CR-2026-0602 | 林静 | 调薪 | 预算校验待复核 | 临期（is_near_due） |
| CR-2026-0603 | 赵强 | 调岗 | 生效确认待复核 | **逾期（is_overdue）** + 异常记录「逾期」 |
| CR-2026-0604 | 刘芳 | 调薪 | 待补正 | 异常记录「缺材料」「退回」 |
| CR-2026-0605 | 孙伟 | 调岗调薪 | 草稿 | - |
| CR-2026-0606 | 周磊 | 调薪 | 已归档 | 完整流转样例 |

## 四、技术栈

- **前端**：SvelteKit 2 + Svelte 4 + Vite 5 + TypeScript
- **后端**：Node.js + Hono 4 + TypeScript + tsx
- **数据库**：SQLite（通过 `better-sqlite3` 操作，本地文件存储）
- **数据校验**：zod
- **端口**：
  - 前端：`3001`
  - 后端：`8001`
- **CORS**：后端已配置白名单 `http://localhost:3001`
- **接口地址**：前端开发模式下通过 Vite 代理 `/api` → `http://localhost:8001`

## 五、目录结构

```
trae-123-1/
├── backend/                     # Hono 后端
│   ├── data/                    # SQLite 数据文件（运行后自动生成）
│   │   └── hr_change.db
│   ├── src/
│   │   ├── index.ts             # 服务入口，监听 8001
│   │   ├── db.ts                # SQLite 初始化 + 建表
│   │   ├── seed.ts              # 预置演示数据
│   │   ├── types.ts             # 类型定义
│   │   └── routes.ts            # API 路由
│   ├── package.json
│   └── tsconfig.json
├── frontend/                    # SvelteKit 前端
│   ├── src/
│   │   ├── lib/
│   │   │   ├── api.ts           # API 客户端
│   │   │   ├── stores.ts        # Svelte stores（当前用户、meta）
│   │   │   └── types.ts         # 类型定义
│   │   ├── routes/
│   │   │   ├── login/           # 登录页
│   │   │   ├── new/             # 异动申请登记
│   │   │   ├── change-requests/[id]/  # 异动申请详情 + 办理
│   │   │   ├── +layout.svelte   # 全局布局
│   │   │   └── +page.svelte     # 异动申请列表（首页）
│   │   ├── app.css              # 全局样式
│   │   ├── app.html
│   │   └── app.d.ts
│   ├── package.json
│   ├── svelte.config.js
│   ├── tsconfig.json
│   └── vite.config.js
└── README.md
```

## 六、SQLite 数据模型

数据库文件位于 `backend/data/hr_change.db`，包含以下表：

| 表名 | 说明 |
|------|------|
| `users` | 演示账号（用户名、姓名、角色、部门） |
| `change_requests` | 异动申请（主表，含状态、版本号、锁定信息、逾期/临期标记） |
| `attachments` | 附件（关联异动申请） |
| `process_records` | 异动申请处理记录（审计轨迹） |
| `audit_notes` | 审计备注 |
| `exception_records` | 异常记录（缺材料、逾期、退回、并发冲突） |

所有表都通过 `request_id` 关联到异动申请主表，保证刷新后列表和详情数据一致。

## 七、本地运行

### 7.1 启动后端

```bash
cd backend
npm install      # 首次运行需安装
npm run dev      # 监听 8001 端口
```

启动时会自动：
1. 创建 `backend/data/hr_change.db`（如果不存在）
2. 执行 `seed.ts` 建表并插入演示数据

### 7.2 启动前端

另开一个终端：

```bash
cd frontend
npm install      # 首次运行需安装
npm run dev      # 监听 3001 端口
```

### 7.3 访问

打开浏览器访问 <http://localhost:3001>，选择演示账号登录即可。

## 八、CORS 与接口地址

- **后端 CORS 白名单**：`http://localhost:3001`（在 `backend/src/routes.ts` 中配置）
- **后端端口**：`8001`
- **前端端口**：`3001`
- **前端接口代理**：Vite 开发模式下 `/api/*` → `http://localhost:8001/api/*`（在 `frontend/vite.config.js` 中配置）
- 若需改动端口，需同步修改以下位置：
  - 后端：`backend/src/index.ts` 中的 `port` 常量
  - 后端：`backend/src/routes.ts` 中 CORS 的 `origin`
  - 前端：`frontend/vite.config.js` 中 `server.port` 与 `proxy['/api'].target`

## 九、重置演示数据

如需恢复初始演示数据，可删除数据库文件后重启后端：

```bash
cd backend
rm -f data/hr_change.db data/hr_change.db-*
npm run dev
```
