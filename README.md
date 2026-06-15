# 公关传播团队 - 批量导入后校验媒体邀约单系统

媒体邀约单全流程闭环管理系统，支持**客户经理、媒体邀约登记员、媒体邀约审核主管、公关传播团队复核负责人**四种角色分工协作，覆盖媒体邀约 → 嘉宾确认 → 邀约单登记三大主流程，以及线下台账批量导入、重复拦截、差异对比、审计轨迹追溯等能力。

---

## 目录结构

```
trae-123-6/
├── backend/                  # NestJS + SQLite + TypeORM 后端
│   ├── src/
│   │   ├── entities/         # 数据模型（5 张核心表）
│   │   ├── auth/             # 认证与角色权限模块
│   │   ├── services/         # 业务服务层
│   │   ├── controllers/      # REST API 控制器
│   │   ├── seed.ts           # SQLite 初始化 + 演示数据脚本
│   │   ├── app.module.ts     # 根模块
│   │   └── main.ts           # 启动入口
│   └── package.json
├── frontend/                 # React 18 + Rsbuild + Ant Design 前端
│   ├── src/
│   │   ├── pages/            # 登录页、列表页、详情页、批量导入页
│   │   ├── components/       # 布局组件
│   │   ├── store/            # zustand 全局状态（持久化）
│   │   ├── api/              # axios 封装与接口定义
│   │   ├── constants/        # 状态枚举与中文映射
│   │   ├── styles/           # 全局样式
│   │   ├── App.tsx
│   │   └── index.tsx
│   ├── rsbuild.config.ts
│   └── package.json
└── README.md
```

---

## 端口分配

| 服务   | 端口 | 地址                  |
|--------|------|-----------------------|
| 前端   | 3006 | http://localhost:3006 |
| 后端   | 8006 | http://localhost:8006 |

前端 `/api` 路径通过 Rsbuild dev server 自动代理到 `http://localhost:8006/api`。

---

## 一、SQLite 初始化与演示数据

> SQLite 数据库文件会自动创建在 `backend/data/media-invitation.db`，首次启动或运行 seed 脚本时自动建表。

**演示数据包含 5 个完整样例场景：**

| 样例编号 | 场景 | 当前阶段 | 当前状态 | 说明 |
|----------|------|----------|----------|------|
| 1 | **顺利归档** | 媒体邀约单登记 | 已归档（ARCHIVED） | 全流程正常走完，4 份附件齐全，审计轨迹完整 |
| 2 | **缺料待补** | 嘉宾确认 | 材料缺失（MATERIALS_MISSING） | 缺少嘉宾签字确认函、场地布置图，主管标记缺料 |
| 3 | **超时未处理** | 媒体邀约 | 超时（TIMEOUT） | 超过预约截止时间，嘉宾档期协调失败 |
| 4 | **退回补正** | 媒体邀约 | 退回补正（RETURNED_FOR_CORRECTION） | 首次提交未通过：缺少记者证、采访提纲不全、无资质证明 |
| 5 | **状态冲突** | 嘉宾确认 | 状态冲突（STATUS_CONFLICT） | 线下台账与系统登记嘉宾确认日期、采访地点不一致 |

---

## 二、演示账号

**所有账号密码统一为：`Pass@1234`**

| 用户名     | 角色                     | 英文标识                | 职责与权限 |
|------------|--------------------------|-------------------------|------------|
| `manager`  | 客户经理                 | `account_manager`       | 查看邀约单、发起草稿（可选）、批量导入入口 |
| `registrar`| **媒体邀约登记员**       | `invitation_registrar`  | **发起邀约单、补正材料、提交主管审核**；执行批量导入入库 |
| `supervisor` | **媒体邀约审核主管**    | `invitation_supervisor` | **办理邀约单**：审批推进下一阶段 / 退回补正 / 标记缺料 / 标记超时 / 标记冲突 / 提交复核归档 |
| `reviewer` | **复核负责人**           | `review_leader`         | **复核归档**：归档 / 退回补正 / 驳回 |

**登录页支持一键切换角色，点击登录页顶部按钮自动填入用户名密码。**

---

## 三、本地启动命令

### 0. 前置环境
- Node.js >= 18
- pnpm / npm / yarn 任选

### 1. 后端启动（先启后端）

```bash
cd backend

# 1. 安装依赖
npm install

# 2. 初始化 SQLite + 种子数据（5 个样例场景）
npm run seed

# 3. 开发模式启动（端口 8006）
npm run start:dev
```

启动后访问健康检查：`GET http://localhost:8006/api/auth/me`（需要登录）

### 2. 前端启动（另开终端）

```bash
cd frontend

# 1. 安装依赖
npm install

# 2. 开发模式启动（端口 3006）
npm run dev
```

浏览器打开：**http://localhost:3006**

---

## 四、异常入口（快速体验 5 个样例场景）

| 场景 | 入口 |
|------|------|
| 顺利归档 | 登录后列表页 → `MI202606100001` → 查看详情 Tab：审计轨迹、附件、归档意见 |
| 缺料待补 | 列表页搜索「人民日报」→ 进入详情 → 登记员可「修改信息」→「提交审核」 |
| 超时未处理 | 列表页红色超时标签 → 进入详情 → 顶部 Alert 提示逾期 → 主管可「标记冲突/重新办理」 |
| 退回补正 | 搜索「经济观察报」→ 详情页主管退回意见 → 登记员修改后「提交审核」 |
| 状态冲突 | 搜索「第一财经」→ 详情页红色 Alert → 查看导入差异说明与线下台账原文 |

**批量导入异常体验**：左侧菜单「批量导入」→ 上传重复行或格式错误的 Excel → 查看校验详情、重复拦截提示。

---

## 五、CORS 白名单

后端 `main.ts` 中已配置 CORS 白名单：

```
http://localhost:3006
http://127.0.0.1:3006
http://localhost:3000   # 兼容开发调试
http://127.0.0.1:3000
```

如需添加，请修改 `backend/src/main.ts` 中的 `enableCors` 配置。

---

## 六、核心接口清单

所有接口均以 `/api` 开头，需要 `Authorization: Bearer <token>` 头。

### 6.1 认证模块

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/auth/login` | 用户名密码登录 |
| GET  | `/api/auth/me`    | 获取当前登录用户信息 |

### 6.2 媒体邀约单模块

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| GET    | `/api/invitations`                 | 邀约单列表（按角色自动过滤可见范围） | 所有登录用户 |
| GET    | `/api/invitations/:id`             | 邀约单详情（含附件、处理记录、审计、异常） | 所有登录用户 |
| POST   | `/api/invitations`                 | 创建邀约单草稿 | 登记员 / 客户经理 |
| PUT    | `/api/invitations/:id`             | 修改邀约单信息 | 登记员（特定状态下）/ 主管 |
| POST   | `/api/invitations/:id/submit`      | 提交主管审核 | **登记员** |
| POST   | `/api/invitations/:id/process`     | 办理：approve/return/progress/finalize/mark_missing/mark_timeout/mark_conflict | **主管** |
| POST   | `/api/invitations/:id/review`      | 复核归档：archive/reject/return | **复核负责人** |
| POST   | `/api/invitations/:id/evidence`    | 证据补齐 / 异常说明更新 | 所有登录用户 |
| GET    | `/api/invitations/:id/audit`       | 审计轨迹明细 | 所有登录用户 |
| GET    | `/api/invitations/check/duplicates`| 重复检测（按媒体名+记者+日期） | 所有登录用户 |

### 6.3 附件模块

| 方法 | 路径 | 说明 |
|------|------|------|
| POST   | `/api/attachments/invitation/:invId` | multipart/form-data 上传附件 |
| GET    | `/api/attachments/invitation/:invId` | 查询邀约单所有附件 |
| DELETE | `/api/attachments/:id`               | 删除附件 |
| GET    | `/api/attachments/:id/download`      | 下载附件流 |

### 6.4 批量导入模块

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| POST | `/api/import/upload`      | 上传 Excel 并解析+预校验 | 登记员 / 客户经理 |
| POST | `/api/import/validate`    | 纯手动录入 JSON 校验 | 登记员 / 客户经理 |
| POST | `/api/import/execute`     | 执行入库（重复拦截、生成异常单、写审计） | **登记员** |

---

## 七、核心设计要点

### 7.1 三阶段主流程（状态机）

```
阶段1：媒体邀约 → 阶段2：嘉宾确认 → 阶段3：媒体邀约单登记
    ↓                      ↓                      ↓
草稿→待提交→待审核       办理中→待审核       办理中→待复核→已归档
    ↘退回补正 ↗          ↘退回补正 ↗          ↘退回补正 ↗
    ↘缺料待补 ↗          ↘缺料待补 ↗          ↘缺料待补 ↗
    ↘ 超时 / 状态冲突 ↗（全阶段通用异常状态）
```

每次状态流转**同步写入**：
1. `processing_records` 处理记录表（from→to 阶段/状态、操作人、备注）
2. `audit_logs` 审计日志表（新旧值 JSON 对比）

### 7.2 线下台账不存原文——四要素齐全

| 字段 | 说明 |
|------|------|
| `batchNo` | 每批次自动生成 `BATCHYYYYMMDDNNN`，可手工指定 |
| `source`  | 来源：客户经理提交 / 线下台账 / 手动录入 等 |
| `differenceNote` | 与系统已有数据的逐字段差异对比 |
| `isDuplicate + duplicateOfId` | 重复回填自动拦截：媒体名 + 记者 + 日期 三维判重 |

### 7.3 前后端校验口径一致

**后端 `import.service.ts` 与 前端校验展示**统一遵循：
- 媒体名称 **必填**
- 电话格式正则：`/^[\d\-+ ]{7,20}$/`（警告而非阻断）
- 邮箱格式正则：`/^[^\s@]+@[^\s@]+\.[^\s@]+$/`（警告）
- 日期合法性：JS Date 解析
- 重复判重键：`mediaName + reporterName + interviewDate`
- 批次内互斥判重：同批次内同一 key 只过第一条

---

## 八、SQLite 数据表概览

| 表名 | 说明 | 关键字段 |
|------|------|----------|
| `users` | 用户账号 | role(4 种枚举) |
| `media_invitations` | 邀约单主表 | invitationNo, currentStage, currentStatus, 三阶段业务字段, 台账四要素字段 |
| `attachments` | 附件表 | attachmentType(6 种), mimeType, fileSize |
| `processing_records` | 处理记录表 | action, fromStage→toStage, fromStatus→toStatus, operatorId |
| `audit_logs` | 审计日志 | action, oldValue(JSON), newValue(JSON), invitationId, userId, ip |
| `exception_reasons` | 异常原因表 | category(6 种枚举), resolved, resolution |

---

## 九、常见问题

**Q: 端口冲突？**
A: 后端改 `backend/src/main.ts` 的 `port`；前端改 `frontend/rsbuild.config.ts` 的 `server.port` 和 `proxy.target`。

**Q: 想清空数据库重来？**
A: 删除 `backend/data/media-invitation.db`，再跑一遍 `cd backend && npm run seed`。

**Q: 前端请求不到后端？**
A: 先确认后端在 8006 端口已启动，再确认端口是否被防火墙拦截。Rsbuild 开发模式下 `/api` 已自动代理。

---

© 2026 公关传播团队 · 媒体邀约单全流程管理系统
