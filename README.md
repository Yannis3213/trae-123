# 中央厨房-批量导入后校验留样记录系统

## 技术栈

- **前端**: Lit + Vite + TypeScript，端口 **3008**
- **后端**: Node.js + Hono + TypeScript，端口 **8008**
- **数据库**: SQLite (本地文件 `backend/data/central_kitchen.db`)

## 快速启动

```bash
# 1. 安装后端依赖
cd backend && npm install

# 2. 初始化数据库 + 演示数据
npm run seed

# 3. 启动后端 (端口 8008)
npm run dev

# 新终端：安装前端依赖
cd ../frontend && npm install

# 4. 启动前端 (端口 3008)
npm run dev
```

启动后访问 http://localhost:3008

## 端口约定

| 服务 | 端口 | 说明 |
|------|------|------|
| 前端 Vite Dev Server | 3008 | 浏览器访问地址 |
| 后端 Hono API | 8008 | API 服务，前端通过 Vite 代理访问 |
| CORS 白名单 | 3008 | 后端仅允许来自 localhost:3008 的跨域请求 |

前端 `vite.config.ts` 将 `/api` 请求代理到 `http://localhost:8008`。

## SQLite 初始化

首次运行 `npm run seed` 时自动完成：

1. 创建 `backend/data/` 目录
2. 初始化数据库表结构：
   - users(用户表)
   - sessions(会话表)
   - sample_records(留样主表，含processing_stage/sla_deadline/is_overdue/returned_count 新字段)
   - food_samples(食品留样)
   - temperature_records(温度记录)
   - anomaly_disposals(异常处置)
   - anomaly_reasons(异常原因分级)
   - attachments(证据附件)
   - process_logs(处理日志，含from_stage/to_stage/version)
   - audit_notes(审计备注)
   - batch_imports / batch_import_details(批量导入)
   - batch_audit_records / batch_audit_details(批量操作审计)

数据库文件位于 `backend/data/central_kitchen.db`，已被 `.gitignore` 排除。如需重置演示数据，删除该文件后重新运行 `npm run seed` 即可。

### 本地库升级说明（旧库无痛迁移）

后端启动时 `getDb()` 会自动执行 `migrateSchema()` 做增量升级，不需要手动迁移：

| 升级项 | 机制 | 说明 |
|--------|------|------|
| sample_records 加列 | `PRAGMA table_info` + `ALTER TABLE ADD COLUMN` | processing_stage / sla_deadline / is_overdue / returned_count |
| process_logs 加列 | `PRAGMA table_info` + `ALTER TABLE ADD COLUMN` | from_stage / to_stage / version |
| anomaly_reasons / attachments | `CREATE TABLE IF NOT EXISTS` | 新表不存在则创建 |
| **batch_audit_records CHECK 约束** | **检测旧约束 → 事务内重建表 → 迁移数据 → 重命名** | SQLite 不支持 ALTER 修改 CHECK，自动重建迁移，旧值 `forward` → `forward_manager`，remark 追加 `[migrated: forward → forward_manager]` 标记；`batch_audit_details` 外键关联保留 |

迁移过程是事务原子的，任何异常自动回滚，不会出现半迁移状态。

## 演示账号

| 角色 | 用户名 | 密码 | 职责 |
|------|--------|------|------|
| 排产文员 | clerk1 | 123456 | 创建记录、填写食品留样/温度/异常、提交复核 |
| 品控主管 | qc1 | 123456 | 品控审核、登记异常原因、退回补正、转交经理、批量品控通过/退回 |
| 生产经理 | mgr1 | 123456 | 最终归档、退回补正、批量归档/退回 |

## 六类穿透测试单据

| 批次号 | 状态 | 阶段 | 说明 | 对应场景 |
|--------|------|------|------|----------|
| LS-2026-001 | 待复核 | qc_review(品控审核) | 三证据齐全，无异常 | 【正常流转】 qc1品控审核通过→转交经理 |
| LS-2026-002 | 草稿 | clerk(文员办理) | 缺温度记录、食品留样缺量/位置 | 【缺材料】 clerk1提交时被后端拦截 |
| LS-2026-003 | 待复核 | qc_review(品控审核) | sla_deadline已过2天，温度异常+高风险原因 | 【超时逾期】 列表顶栏红色告警 |
| LS-2026-004 | 草稿 | clerk(文员办理) | returned_count=1，含2条退回原因 | 【退回补正】 clerk1重新修改再提交 |
| LS-2026-005 | 待复核 | manager_approval(经理审批) | 已转经理审批中 | 【状态冲突】 qc1对它会被400拒绝(必须先由经理审批) |
| LS-2026-006 | 已归档 | completed | 全流程完成对照 | 对照基线 |

单据按需携带附件和异常原因记录。

## 处理阶段与 SLA 链路

```
┌───────── clerk(文员办理，SLA=24h ─────────┐
│ 证据：食品留样/温度记录/异常处置三步连续办理，异常处置必须填补正/退回 │
└──────────── (排产文员「提交复核」 ──────────────┘
                      ↓
┌──────── qc_review(品控审核，SLA=12h) ────────┐
│ 品控主管：品控审核通过/退回/转交经理，可登记分级异常原因 │
│ 六维校验：角色/处理人/状态/版本/必填证据/异常限制 │
└─────────┬──────────────────┬──────────────────┘
         │ 品控退回      │ 品控通过/转交
         ↓              ↓
   ┌─ clerk重新办理 ─┐  ┌ manager_approval(经理审批，SLA=8h) ─┐
   │ SLA重置24h     │  │ 生产经理：最终归档/退回          │
   └───────────────┘  └──────────────────────────────┘
                           ↓
                    ┌ completed(已归档) ─┐
                    │ SLA清零，完成   │
                    └───────────────┘
```

页面顶部标签仅显示 **草稿 / 待复核 / 已归档（符合需求，processing_stage 在列表/详情做内部流转。

## 异常入口

- **温度异常**: 温度记录标记"异常"时自动进入异常处置流程
- **手动标记**: 异常处置步骤可选择"有异常"
- **异常限制**: 异常只允许**补正**或**退回**，不能悄悄推进状态
- **退回补正**: 品控主管/生产经理可退回记录到草稿状态，并附带分级异常原因
- **异常原因**: 异常原因分级：low(低)/medium(中)/high(高)/critical(严重)，品控/经理登记
- **附件证据分类**: 食品留样、温度记录、异常处置、签字、审计、其他

## 批量操作 & 审计

### 批量 action 枚举（前后端/DB CHECK 约束一致）

`operation_type` 仅允许：**submit / return / archive / qc_approve / forward_manager**

| 后端枚举值 | 前端中文案 | 角色 | 说明 |
|-----------|-----------|------|------|
| submit | 批量提交 | 文员 | 批量提交复核 |
| qc_approve | 批量品控通过 | 品控 | 批量通过品控审核 |
| forward_manager | 批量转交经理 | 品控 | 批量转交经理审批 |
| return | 批量退回 | 品控/经理 | 批量退回补正 |
| archive | 批量归档 | 经理 | 批量最终归档 |

### 事务边界（同成同败）

`POST /records/batch-action` 全部落在单个 `db.transaction()` 内：
1. 逐条执行状态流转 + 版本自增 + 操作日志（process_logs with stage/version）
2. 写入 `batch_audit_records` 汇总行（含 success/fail 计数）
3. 写入 `batch_audit_details` 逐行审计记录（含每条 error_message）
若任何一步 SQLite 抛错，better-sqlite3 事务整体 ROLLBACK，**状态流转与批量审计同时失败**。

每条记录独立校验通过/失败，返回 `results[]` 逐条 `{id,success,error}`，部分成功部分失败不影响事务提交——这是"批量部分成功"的语义保障。

### 批量导入：Tab 分隔文本，重复批次号拒绝覆盖，逐条返回成功/失败明细，失败可按detail_id 单条或批量重试。

## 权限校验维度（后端六维防护）

| 维度 | 说明 | 错误码 |
|------|------|--------|
| 角色校验 | 只有生产文员不能越权处理 | 403 越权 400 阶段/400 阶段/角色不匹配 状态冲突 400 必须先转经理  |
| 处理人校验 | assigned_to 或 assigned_role 必须匹配当前用户 | 403 |

## 后端新接口

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/records/:id/qc-approve` | 品控审核通过→manager_approval，可附异常原因 |
| POST | `/records/:id/forward-manager` | 品控转交经理→manager_approval |
| POST | `/records/:id/return` | 品控(qc_review)/经理(qc_review或manager_approval)退回，returned_count+1 |
| POST | `/records/:id/anomaly-reason` | 品控/经理登记分级异常原因(severity分级) |
| POST/DELETE | `/records/:id/attachment[/:aid]` | 附件上传删除，仅上传人本人删除 |
| POST | `/records/batch-action` | 5种动作 submit/qc_approve/forward_manager/return/archive，状态流转+批量审计事务同成同败 |

## 核心流程标签仅三个页面入口：

```
列表筛选(列表页：记录列表 | 批量导入
详情页：食品留样→温度记录→异常处置（三步连续办理）
待复核下qc_review →品控审核通过/转交经理/退回
待复核下manager_approval → 经理归档/退回
操作记录：操作日志+审计备注+异常原因+证据附件
```
