# K12培训机构-月底集中处理补课申请系统

> 一套完整的全栈补课申请在线处理系统，涵盖申请登记、过程核验、复核归档全流程。

---

## 🚀 快速启动

**统一端口约定：前端 3107，后端 8107**

### 方式一：一键启动（推荐）

```bash
# 1. 进入后端目录 -> 安装依赖 -> 初始化数据库 -> 启动服务
cd backend
npm install
npm run init-db          # 创建SQLite表 + 导入演示数据（7张表，12条申请，覆盖4场景）
npm run start:dev        # 后端服务: http://localhost:8107
```

```bash
# 2. 新开终端 -> 进入前端目录 -> 安装依赖 -> 启动开发服务
cd frontend
npm install
npm run dev              # 前端服务: http://localhost:3107
```

### 方式二：逐步启动

```bash
# ============== 后端 ==============
cd backend

# 安装依赖
npm install
#   @nestjs/core 10.x + typeorm + better-sqlite3 + class-validator

# 初始化本地SQLite数据库（路径: backend/data/k12.db）
npm run init-db
#   ✅ 建表 users/makeup_applications/attachments/process_records
#                       /audit_logs/exception_records/statistics
#   ✅ 插入 5 用户 / 12 申请 / 6 附件 / 39 过程记录 / 8 异常记录

# 启动 NestJS 开发服务器
npm run start:dev        # 监听 0.0.0.0:8107
#   API 文档: http://localhost:8107/api  (Swagger)
#   CORS 白名单: http://localhost:3107, http://127.0.0.1:3107

# ============== 前端 ==============
cd frontend

# 安装依赖
npm install
#   vue 3.4 + vue-router + pinia + axios + element-plus 2.7 + echarts

# 启动 Vite 开发服务器
npm run dev              # 监听 0.0.0.0:3107
#   Vite 代理: /api -> http://localhost:8107
#   浏览器访问: http://localhost:3107
```

---

## 👤 演示账号（三类身份）

打开页面后右上角 **「角色切换器」** 一键切换：

| 用户名         | 密码        | 角色         | 姓名     | 可操作权限范围 |
|---------------|------------|-------------|----------|-------------|
| `admin`       | `admin123` | 教务老师     | 王教务   | 建单登记、提交、重新提交、驳回 |
| `teacher_zhang`| `teacher123` | 班主任    | 张班主任 | 接单、核验通过、退回补正 |
| `teacher_li`  | `teacher123` | 班主任    | 李班主任 | 同上（负责不同学生） |
| `teacher_wang`| `teacher123` | 班主任    | 王班主任 | 同上（负责不同学生） |
| `principal`   | `principal123` | 校区校长 | 赵校长   | 复核归档、退回、驳回 |

> 💡 切换页面顶部身份会自动筛选该角色的待办队列

---

## 🏗️ 系统架构

```
┌───────────────────────────────────────────────────────────┐
│  前端 Vue 3 + Vite (端口 3107)                             │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐      │
│  │ Dashboard │ │ 列表筛选  │ │ 详情办理  │ │ 预警队列 │      │
│  │ (待办队列)│ │ (批量操作) │ │ (三模块)  │ │ (一眼分清)│      │
│  └────┬─────┘ └────┬─────┘ └────┬─────┘ └────┬─────┘      │
│       └─────────────┴────────────┴────────────┘            │
│                     Pinia Store                             │
│                        axios                                │
│                   /api 代理 3107→8107                       │
└────────────────────────┬───────────────────────────────────┘
                         ▼
┌───────────────────────────────────────────────────────────┐
│  后端 NestJS + TypeORM (端口 8107)                         │
│  ┌────────────┐ ┌────────────┐ ┌────────────┐              │
│  │applications│ │   auth     │ │  process   │              │
│  │ 核心业务    │ │ 角色切换    │ │ 过程/审计  │              │
│  └─────┬──────┘ └─────┬──────┘ └─────┬──────┘              │
│  ┌────────────┐ ┌────────────┐ ┌────────────┐              │
│  │   users    │ │ statistics │ │  warnings  │              │
│  │  用户管理   │ │   统计      │ │  到期预警  │              │
│  └─────┬──────┘ └─────┬──────┘ └─────┬──────┘              │
│        └──────────────┴──────────────┘                     │
│              TypeORM better-sqlite3 驱动                    │
└────────────────────────┬───────────────────────────────────┘
                         ▼
┌───────────────────────────────────────────────────────────┐
│  本地 SQLite (backend/data/k12.db)                          │
│  7 张表 + 10 索引，支持软删除、乐观锁(version字段)           │
└───────────────────────────────────────────────────────────┘
```

---

## 📋 业务流程与状态矩阵

### 三段核心状态（用户要求）
```
待接单 (pending_accept) → 已接单 (accepted) → 验收通过 (archived)
```

### 完整 7 状态流转

```
                ┌──────── 退回补正 returned ────────┐
                │                                     │
                ▼                                     │
  草稿 ───▶ 待接单 pending_accept ──▶ 已接单 accepted ──▶ 已核验 verified ──▶ 已归档 archived
 pending_submit       │                    │                  │               (终态✅)
                      │                    │                  └──▶ 已驳回 rejected (终态❌)
                      │                    │                       (教务/校长可操作)
                      └────────────────────┴───────────────────────▶ 已驳回
```

### 角色×状态×动作 权限表

| 当前状态       | 触发动作           | 必须角色        | 处理人校验        | 必填校验                                         |
|--------------|-------------------|----------------|------------------|------------------------------------------------|
| pending_submit| 提交（待接单）     | 教务老师        | creatorId本人     | materialComplete 或 (需附件且已上传附件)         |
| pending_accept| 接单（已接单）     | 班主任         | assigneeId本人    | 必须已指派责任人                                 |
| accepted      | 核验通过（已核验） | 班主任         | assigneeId本人    | 请假证明/补课凭证 + 家长确认开关开 + 课时核销>0   |
| verified      | 复核通过（已归档） | 校长           | verifierId本人    | 无                                             |
| 任意中间状态   | 退回              | 下阶段处理角色  | 对应角色         | **remark必填**（退回原因），自动写入异常记录       |
| 任意状态       | 驳回              | 教务/校长      | 无需             | **remark必填**（驳回原因）                        |

> ⚠️ **终态保护**：`archived` / `rejected` 不可再变更，强制抛出 `status` 类异常

---

## 🧪 演示场景（12条申请覆盖全部 4 种）

| 场景分类          | 申请编号示例        | 当前状态       | 触发预期行为                       |
|------------------|--------------------|----------------|----------------------------------|
| **场景一：正常流转** | BK202606010001     | archived       | 完整流程已走通，详情页展示所有节点   |
|                  | BK202606010002     | verified       | 校长登录后可复核归档                |
|                  | BK202606010003     | accepted       | 张班主任登录后可核验通过            |
| **场景二：缺材料**  | BK202606010004     | pending_submit | 教务提交时拦截：`material`缺家长签字 |
|                  | BK202606010005     | returned       | 详情页显示退回异常记录（缺请假证明） |
|                  | BK202606010006     | accepted       | 班主任核验时拦截：缺课时+家长确认    |
| **场景三：超时逾期** | BK202606010007     | pending_accept | 逾期4天，任一步推进抛 `time` 异常   |
|                  | BK202606010008     | accepted       | 逾期6天，列表标红，批量推进被拦截    |
|                  | BK202606010009     | pending_accept | 临期1天，列表黄色脉冲标签            |
| **场景四：退回冲突** | BK202606010010     | returned       | 校长退回，异常记录`status`状态冲突  |
|                  | BK202606010011     | pending_accept | 越权后重新提交，异常`permission`    |
|                  | BK202606010012     | rejected       | 驳回终态，所有变更操作被拦截         |

---

## 🔐 后端校验规则（强制不可绕过）

所有 `POST /applications/:id/status` 调用必须通过以下 5 层校验：

### 1. 版本校验（乐观锁）
- 请求体必须带 `version` 字段
- 后端比对 `application.version === request.version`
- 不匹配 → 抛 **status 异常**：`版本冲突，当前数据已被他人修改，请刷新后重试`

### 2. 角色校验
- 根据目标状态查表获取允许角色，与 `operatorId` 对应角色比对
- 不匹配 → 抛 **permission 异常**：`[角色名]无权执行此操作`

### 3. 处理人校验
- 如 `assigneeId/verifierId/creatorId` 与 `operatorId` 不一致
- → 抛 **permission 异常**：`非该申请的指定责任人`

### 4. 状态合法性校验
- 终态 `archived/rejected` 不可变更 → **status 异常**
- 跳过中间状态（如pending→verified） → **status 异常**
- `deadline` 已过期（非终态） → **time 异常**：`申请已逾期，请先处理时限问题`

### 5. 必填证据校验
- 按目标状态查必填项表（见权限表最后一列）
- 缺项 → 抛 **material 异常**：`缺少必填字段: leaveProof/hoursUsed/...`

---

## 🔌 关键接口清单

### 补课申请
```
GET    /applications                     列表（支持status/priority/assigneeId/grade等筛选）
POST   /applications                     创建申请
GET    /applications/:id                 详情（含关联：附件/过程记录/异常/审计）
PATCH  /applications/:id                 更新基本信息
DELETE /applications/:id                 软删除
POST   /applications/:id/status          ★状态流转（5层校验）
POST   /applications/batch-process       ★批量处理（逐条try/catch，返回成功/失败明细）
POST   /applications/batch-advance-overdue  ★逾期批量推进（全部拦截，不修改状态）
GET    /applications/todo/count/:opId    按处理人分状态统计待办数
POST   /applications/:id/resubmit        退回后重新提交
GET    /applications/:id/attachments     附件列表
POST   /applications/:id/attachments     上传附件信息
DELETE /applications/:id/attachments/:aid 删除附件
GET    /applications/:id/exceptions      异常记录
POST   /applications/:id/exceptions      添加异常
PATCH  /applications/exceptions/:id/resolve  标记异常已解决
```

### 预警与统计
```
GET    /warnings/summary                 5维预警总览计数
GET    /warnings/overdue                 逾期申请列表（按责任人）
GET    /warnings/approaching?days=3       N天内临期列表
GET    /warnings/high-priority           高优先级待处理
GET    /warnings/exceptions              未解决异常
GET    /statistics/overview              整体概览
GET    /statistics/distribution/status    状态分布
GET    /process/records/application/:id  某申请的完整过程记录
GET    /process/audit-logs/application/:id 某申请的审计日志
```

> 📖 所有接口的 Swagger 文档：`http://localhost:8107/api`

---

## 💾 SQLite 持久化表结构

| 表名                | 记录数 | 用途                                        | 关键字段                                |
|--------------------|--------|--------------------------------------------|--------------------------------------|
| `users`            | 5      | 三类身份用户                                 | role(teacher_affairs/class_teacher/principal) |
| `makeup_applications` | 12  | 补课申请主表（12条覆盖4场景）                | status 7枚举 / version乐观锁 / deadline |
| `attachments`      | 6      | 附件元信息（补课凭证/家长签字等）               | applicationId + fileName             |
| `process_records`  | 39     | 状态流转每一步留痕（含证据）                    | fromStatus→toStatus + evidence + extra_data(JSON存hoursUsed) |
| `audit_logs`       | 39     | 全量操作审计（含IP）                          | action + detail                       |
| `exception_records`| 8      | 异常原因归档（四类）                           | category(material/permission/time/status) + resolved |
| `statistics`       | 1      | 每日统计快照（2026-06-14 今日）                 | total/completed/pending/rejected/overdue |

> 📁 数据库文件物理路径：`backend/data/k12.db`，**直接复制即可迁移**
> 
> 🔄 刷新浏览器/F5 → 列表、详情、统计、操作记录**全部对得上**（读的是同一个 SQLite 文件）

---

## 🖥️ 前端页面联动说明

| 页面                    | 联动点说明                                                                 |
|-------------------------|----------------------------------------------------------------------------|
| `Dashboard` 第一屏       | 左侧待办队列按当前角色动态筛选；点击「查看」跳详情；4统计卡读 `/statistics/overview` |
| `ApplicationList` 列表   | 顶部筛选（责任人/优先级/多选状态/截止日期范围）→ 列表实时刷新；底部批量操作栏悬浮，勾选即显示计数 |
|                         | 批量结果：`ElMessage.success/error` 逐条展示（如：「BK0001接单成功 / BK0007失败：已逾期」）|
| `ApplicationDetail` 详情 | 三模块分区：①申请登记(教务编辑)②过程核验(班主任补证据)③复核归档(校长只读+复核)         |
|                         | 右侧三栏：过程记录时间轴 / 异常原因列表(card) / 相关人员                                |
|                         | 乐观锁：加载时记 `currentVersion`，每次操作都携带，失败提示刷新                       |
| `WarningQueue` 预警队列  | 顶部3卡片：正常(绿)/临期(黄)/逾期(红) 一眼分清；逾期卡片有「处理时限问题」快捷入口     |

---

## 📦 技术栈版本

| 层级     | 技术选型              | 版本         |
|---------|----------------------|-------------|
| **前端** | Vue 3                | ^3.4.21     |
|         | Vite                 | ^5.2.8      |
|         | Pinia                | ^2.1.7      |
|         | Element Plus         | ^2.7.0      |
|         | ECharts              | ^5.5.0      |
|         | dayjs                | ^1.11.10    |
| **后端** | NestJS               | ^10.3.0     |
|         | TypeORM              | ^0.3.20     |
|         | better-sqlite3       | ^9.4.3      |
|         | class-validator      | ^0.14.1     |
|         | Swagger              | ^7.2.0      |
| **数据** | SQLite 本地文件       | better-sqlite3 引擎 |
| **端口** | 前端                 | 3107        |
|         | 后端                 | 8107        |
|         | CORS白名单           | localhost:3107 |

---

## 🔧 常用命令速查

```bash
# ===== 后端 =====
cd backend
npm install            # 首次安装
npm run init-db        # 重建数据库 + 演示数据（会清空旧库）
npm run start:dev      # 开发模式启动 8107
npm run build          # 生产构建
npm run start:prod     # 生产启动

# ===== 前端 =====
cd frontend
npm install            # 首次安装
npm run dev            # 开发模式启动 3107
npm run build          # 生产构建
npm run preview        # 预览构建产物
```

---

## ❓ 常见问题

**Q: 切换角色后待办队列不更新？**
A: Dashboard 和 ApplicationList 已在 userStore.switchRole 后自动触发重新拉取，请确认后端 8107 端口正常运行。

**Q: 批量操作某几条失败了会影响其他么？**
A: 不会。后端 `batchProcess` 每条 try/catch，前端显示「成功 X 条，失败 Y 条」并逐条列出失败原因与类别。

**Q: 数据库放哪里？可以备份吗？**
A: 路径是 `backend/data/k12.db`，单文件 SQLite，**直接复制该文件即可备份/迁移**。

**Q: 如何重置演示数据？**
A: 停止后端，运行 `cd backend && npm run init-db`，数据库会被删除并重建为初始状态。

**Q: 后端 500 报错怎么排查？**
A: 控制台 NestJS 会打印堆栈，或访问 `http://localhost:8107/api` 用 Swagger 直接调接口看响应。
