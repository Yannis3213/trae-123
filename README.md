# 旅行社-月底集中处理导游派单

面向旅行社月底集中处理导游派遣、行程确认、团后评价三段证据的线上化审批管理系统。

## 技术栈

| 层级 | 技术 |
|------|------|
| 前端 | Nuxt 3 + TailwindCSS + Pinia |
| 后端 | Go + Chi v5 |
| 数据库 | SQLite（项目内本地文件） |
| 前端端口 | 3004 |
| 后端端口 | 8004 |

## 快速启动

### 后端

```bash
cd server
go run main.go
```

后端启动后监听 `:8004`，首次运行自动执行数据库迁移和种子数据填充。

### 前端

```bash
cd client
npm install
npm run dev
```

前端启动后访问 http://localhost:3004

## SQLite 种子数据

数据库文件位于 `server/data/guide_dispatch.db`，首次启动自动创建。包含 7 张表：

- `users` — 用户账号
- `guide_dispatches` — 导游派单主表
- `dispatch_infos` — 派遣信息（导游身份证号、导游证号等）
- `itinerary_confirmations` — 行程确认记录
- `post_evaluations` — 团后评价记录
- `attachments` — 附件记录
- `audit_trails` — 操作轨迹

如需重置数据，删除 `server/data/guide_dispatch.db` 后重启后端即可。

## 演示账号

| 用户名 | 密码 | 角色 | 职责 |
|--------|------|------|------|
| ji_diao | 123456 | 计调专员（ops_specialist） | 创建/编辑派单、提交补正 |
| dao_you_zg | 123456 | 导游主管（guide_supervisor） | 复核行程确认、退回补正 |
| yun_ying | 123456 | 运营负责人（ops_manager） | 确认办结、退回补正 |

## 四类演示数据

| 团号 | 导游 | 类型 | 状态 | 说明 |
|------|------|------|------|------|
| GD-2026-001 | 张伟 | 顺利派单 | 办结 | 完整流程：创建→提交→复核→确认 |
| GD-2026-002 | 李娜 | 缺料补正 | 待补正 | 缺少导游身份证号，无法提交 |
| GD-2026-003 | 王强 | 超时预警 | 待补正 | 临期派单，截止日期在3天内 |
| GD-2026-004 | 赵敏 | 退回补正 | 待补正 | 被导游主管退回，含4条操作轨迹 |

## 补正入口

1. 在派单列表页，状态为「待补正」的派单显示「编辑」按钮
2. 在派单详情页，状态为「待补正」时显示「编辑」和「提交」按钮
3. 点击编辑进入 `/dispatch/:id/edit` 补正页面，可修改所有字段并上传附件
4. 补正完成后点击「提交」，系统校验必填字段（团号、导游姓名、路线、出发日期、截止日期、导游身份证号）通过后状态变为「复核中」

## 状态流转

```
待补正 ──提交──→ 复核中 ──导游主管复核──→ 复核中(待运营确认) ──运营负责人确认──→ 办结
  ↑                  │                                              │
  └──────退回补正────┘──────────────退回补正──────────────────────────┘
```

页面标签只出现三种状态：**待补正**、**复核中**、**办结**。

## 到期预警

| 预警级别 | 条件 | 颜色 |
|----------|------|------|
| 正常 | 距截止日期 > 3 天 | 绿色 |
| 临期 | 距截止日期 1-3 天 | 橙色 |
| 逾期 | 已超过截止日期 | 红色 |

逾期节点落实到创建该派单的计调专员。

## API 基址与 CORS

- API 基址：`http://localhost:8004/api/v1`
- CORS 白名单：`http://localhost:3004`
- 前端 `nuxt.config.ts` 中 `runtimeConfig.public.apiBase` 与后端一致
- 后端 `middleware/cors.go` 中白名单与前端端口一致

## 项目结构

```
├── client/                  # 前端 Nuxt 3 项目
│   ├── components/          # 12 个组件
│   ├── composables/         # useApi, useExpiry
│   ├── layouts/             # default 布局
│   ├── pages/               # 5 个页面路由
│   ├── stores/              # auth, dispatch
│   └── types/               # TypeScript 类型定义
├── server/                  # 后端 Go + Chi 项目
│   ├── db/                  # 数据库初始化 + 种子数据
│   ├── handler/             # API 处理器
│   ├── middleware/          # JWT 认证 + CORS
│   ├── model/               # 数据模型
│   ├── repository/          # 数据访问层
│   ├── service/             # 业务逻辑层
│   └── data/                # SQLite 文件 + 上传目录
└── .trae/documents/         # PRD + 技术架构文档
```
