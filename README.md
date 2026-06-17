# 职业技能学校 - 月底集中处理证书申请单系统

> 基于 Preact + Vite + NestJS + SQLite 的职业技能学校证书申请单协作系统。覆盖招生顾问（初始队列）→ 教务主管（处理中段）→ 校务负责人（最终意见）的完整岗位流转。

---

## 📦 项目结构

```
trae-123-9/
├── backend/                    # NestJS 后端（端口 3009）
│   ├── src/
│   │   ├── entities/           # SQLite 数据实体
│   │   │   ├── certificate-application.entity.ts
│   │   │   ├── audit-trail.entity.ts
│   │   │   └── user.entity.ts
│   │   ├── services/
│   │   │   └── certificate.service.ts
│   │   ├── controllers/
│   │   │   ├── certificate.controller.ts
│   │   │   └── auth.controller.ts
│   │   ├── dto/
│   │   │   └── certificate.dto.ts
│   │   ├── types.ts
│   │   ├── app.module.ts
│   │   ├── main.ts
│   │   └── seed.ts             # SQLite 初始化脚本
│   └── data/
│       └── zqzl-certificate.db # SQLite 数据库文件（运行 seed 后生成）
├── frontend/                   # Preact + Vite 前端（端口 8009）
│   └── src/
│       ├── pages/
│       │   ├── Login.jsx
│       │   ├── CertificateList.jsx
│       │   ├── CertificateDetail.jsx
│       │   └── MonthEndQueue.jsx
│       ├── components/
│       │   ├── Toast.jsx
│       │   ├── Modal.jsx
│       │   ├── CreateCertificateModal.jsx
│       │   └── ProcessCertificateModal.jsx
│       ├── App.jsx
│       ├── main.jsx
│       ├── api.js
│       └── styles.css
└── README.md
```

---

## 🚀 快速启动

### 1. 后端（端口 3009）

```bash
cd backend

# 安装依赖
npm install

# SQLite 数据库初始化（创建演示账号、演示证书申请单、审计轨迹）
npm run seed

# 启动开发服务
npm run start:dev
# 或生产模式
npm run build && npm run start:prod
```

启动成功后，服务监听：**http://localhost:3009/api**

### 2. 前端（端口 8009）

```bash
cd frontend

# 安装依赖
npm install

# 启动开发服务
npm run dev
```

启动成功后访问：**http://localhost:8009**

---

## 🔐 演示账号

| 账号 | 密码 | 姓名 | 岗位 | 权限范围 |
|------|------|------|------|----------|
| `zs001` | `123456` | 张招生 | 招生顾问 | 初始队列：新建、待签收、异常回传、签收完成（转交教务主管） |
| `jw001` | `123456` | 李教务 | 教务主管 | 处理中段：签收完成、缺料、退回补正、状态冲突、建议顺利办结 |
| `xw001` | `123456` | 王校务 | 校务负责人 | 最终意见：顺利办结、超时、退回补正、缺料、退回待签收 |

---

## 🔀 证书申请单状态流转

统一口径状态名词（**接口返回 & 页面提示完全一致**）：

| 状态 | 说明 | 可执行岗位 |
|------|------|------------|
| **待签收** | 新建后初始状态 | 招生顾问 |
| **异常回传** | 材料/信息存在异常需回传 | 招生顾问 |
| **签收完成** | 招生顾问签收完成，转交教务主管处理 | 招生顾问 → 教务主管 |
| **顺利办结** | 全部审核通过，证书发放完成 | 教务主管建议 → 校务负责人最终 |
| **缺料** | 申报材料不完整 | 教务主管 / 校务负责人 |
| **超时** | 超过截止时间未处理 | 校务负责人 |
| **退回补正** | 需退回招生顾问补充/修正信息 | 教务主管 / 校务负责人 |
| **状态冲突** | 系统数据与外部数据源不一致 | 教务主管 |

### 流转规则

- 招生顾问：`待签收` ⇄ `异常回传` → `签收完成`
- 教务主管：`签收完成` → `缺料` / `退回补正` / `状态冲突` / `顺利办结（建议）`
- 校务负责人：`顺利办结（最终）` / `超时` / `退回补正` / `缺料` / `待签收`

---

## 📋 SQLite 存储字段

数据库文件路径：`backend/data/zqzl-certificate.db`

### 证书申请单（certificate_applications）

必存字段：

| 字段 | 说明 |
|------|------|
| `status` | 证书申请单状态（8 种统一状态） |
| `currentHandler` / `currentHandlerRole` | 当前处理人 + 岗位 |
| `version` | 版本号（每次流转自增） |
| `auditRemark` | 审计备注 |
| `responsiblePerson` | 责任人 |
| `priority` | 优先级（高/中/低） |
| `deadline` | 截止时间 |
| `warningLevel` | 预警等级（红色/橙色/黄色/无） |
| `exceptionTag` | 异常标签 |
| `processingResult` | 处理结果（顺利办结/缺料/退回补正/状态冲突） |
| `returnReason` | 退回原因 |
| `attachments` | 附件（JSON 数组） |

### 审计轨迹（audit_trails）

每次状态流转自动记录：`action`、`operator`、`operatorRole`、`fromStatus`、`toStatus`、`remark`、`version`、`createdAt`

---

## 🌐 CORS 白名单

后端已配置允许的前端来源（见 [main.ts](backend/src/main.ts)）：

- `http://localhost:8009`
- `http://127.0.0.1:8009`

如需新增来源，修改 `backend/src/main.ts` 中 `cors()` 的 `origin` 数组。

---

## 🔌 API 接口列表

统一前缀：`/api`

统一响应格式：
```json
{ "code": 200, "message": "操作成功", "data": {...} }
```

### 认证

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/auth/login` | 登录：`{ username, password }` |
| GET | `/api/auth/users` | 获取全部用户列表 |

### 证书申请单

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/certificates` | 证书申请单列表，支持查询参数：`status`、`role`（岗位视角筛选）、`isMonthEndQueue`、`warningLevel` |
| GET | `/api/certificates/:id` | 证书申请单详情（含审计轨迹） |
| POST | `/api/certificates` | 新建证书申请单 |
| POST | `/api/certificates/:id/process` | 处理/流转单个证书申请单 |
| POST | `/api/certificates/batch-process` | 批量处理证书申请单：`{ ids: string[], dto: ProcessCertificateDto }` |
| GET | `/api/certificates/:id/audit-trails` | 获取单条证书申请单审计轨迹 |
| PUT | `/api/certificates/:id/warning` | 更新预警等级：`{ warningLevel }` |

### 月底集中处理队列

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/certificates/month-end-queue` | 获取月底队列：含统计数据（总数、待处理、预警、已办结、按岗位、按预警等级分布）+ 列表 |
| GET | `/api/certificates/refresh-warnings` | 刷新全部证书申请单预警等级（根据截止时间自动计算） |

---

## ⚠️ 异常入口 & 测试用例

系统预置的 7 条演示数据覆盖所有业务异常场景：

| 申请单号 | 状态 | 异常标签 | 预警等级 | 说明 |
|----------|------|----------|----------|------|
| ZSZS2026061001 | 待签收 | - | 橙色预警 | 正常新建，可流转测试 |
| ZSZS2026061002 | 异常回传 | 材料不全 | 红色预警 | 缺料场景测试 |
| ZSZS2026061003 | 签收完成 | - | 黄色预警 | 教务主管处理中段 |
| ZSZS2026061004 | 退回补正 | 信息错误 | 红色预警 | 退回补正场景 |
| ZSZS2026061005 | 顺利办结 | - | 无 | 已办结完整流程参考 |
| ZSZS2026061006 | 超时 | 超期未处理 | 红色预警 | 超时场景（已逾期 5 天） |
| ZSZS2026061007 | 状态冲突 | 数据冲突 | 黄色预警 | 状态冲突场景测试 |

---

## 🎯 前端功能模块

| 页面 | 路径 | 功能 |
|------|------|------|
| 登录页 | `/login`（默认入口） | 演示账号选择登录 |
| 证书申请单列表 | `/` | 列表露出：申请单号、学生、证书、**状态**、**优先级**、**责任人**、**当前处理人**、**截止时间**、**预警等级**、**异常标签**；支持筛选、批量处理、新建、处理 |
| 证书申请单详情 | `/cert/:id` | Tab 页：📝基础信息 / 📎材料审核（附件列表） / ✅处理结果（处理结果、退回原因、审计备注、版本） / 📜审计轨迹（完整流转记录） |
| 月底队列 | `/month-end` | 预警等级看板（总数、待处理、预警、办结、按岗位分布、按预警等级分布）+ 按预警等级排序的待办列表，责任人/截止时间/预警等级/证书申请单状态 四要素联动 |

---

## 📝 核心名词统一口径

以下名词在 **数据库字段、接口返回、页面文案、提示消息** 中完全一致，不混用其他说法：

- ✅ 证书申请单（不叫"申请""工单""订单"）
- ✅ 列表 / 详情 / 批量结果 / 审计轨迹（不叫"历史""日志""流水"）
- ✅ 状态：待签收、异常回传、签收完成、顺利办结、缺料、超时、退回补正、状态冲突
- ✅ 处理结果：顺利办结、缺料、退回补正、状态冲突
- ✅ 预警等级：红色预警、橙色预警、黄色预警、无
- ✅ 岗位：招生顾问、教务主管、校务负责人
- ✅ 责任人、当前处理人、优先级、截止时间、异常标签

---

## 🔧 技术栈

| 层级 | 技术 | 端口 |
|------|------|------|
| 前端 | Preact 10 + Vite 5 + preact-router | **8009** |
| 后端 | NestJS 10 + TypeScript | **3009** |
| 数据库 | SQLite (better-sqlite3 + TypeORM) | 文件存储 |
| 接口通信 | REST + JSON，前端 Vite 代理 `/api` → `http://localhost:3009` | - |
