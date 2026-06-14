# 保险代理公司-批量导入后校验续保任务系统

> 技术栈：Angular 17 + Vite + Go + Gin + GORM + SQLite（本地持久化）

---

## 端口约定（全局共用，请勿修改）

| 模块 | 端口 | 访问地址 |
|------|------|---------|
| 前端（Angular + Vite） | **3102** | http://localhost:3102 |
| 后端（Go + Gin + SQLite） | **8102** | http://localhost:8102 |
| CORS 白名单 | - | `http://localhost:3102`（已硬编码到后端） |
| 前端 API 代理 | - | `/api/*` → `http://localhost:8102/api/*`（Vite 代理） |

---

## 启动命令

### 1. 后端（首次运行会自动初始化 SQLite）

```bash
cd backend
go mod tidy   # 下载依赖（首次）
go run .      # 启动服务监听 :8102
```

**启动后会自动：**
- 在当前目录创建 SQLite 数据库文件 `insurance.db`
- 自动迁移 8 张表（AutoMigrate）
- 幂等导入演示账号 + 4 条演示单据 + 1 条导入批次 + 关联数据

### 2. 前端

```bash
cd frontend
npm install        # 首次安装依赖
npm run dev        # Vite 开发服务器 端口 3102
```

启动后访问：http://localhost:3102

---

## SQLite 初始化说明

- **数据库位置**：`backend/insurance.db`
- **持久化**：续保任务、附件、处理记录、审计备注、异常原因、批次导入全部落地到 SQLite
- **刷新后**：列表、详情、统计、操作记录与数据库一致
- **重置数据**：删除 `backend/insurance.db` 后重启后端即可重新初始化

### 8 张表

| 表名 | 说明 |
|------|------|
| users | 用户账号（bcrypt 加密密码） |
| renewal_tasks | 续保任务主表（UUID 主键、Version 乐观锁） |
| attachments | 附件元数据（按证据类别分类） |
| processing_records | 处理记录（状态变更 + 操作人 + IP + UA + 版本校验） |
| audit_notes | 审计备注（可追踪到待补正/复核中/办结） |
| exception_logs | 异常原因（仅作为证据，不替代详情页处理结果） |
| batch_imports | 批量导入批次（批次号、来源、差异明细） |

---

## 演示账号（密码统一：`123456`）

| 用户名 | 姓名 | 角色 | 职责 |
|--------|------|------|------|
| manager01 | 张经理 | **客户经理** | 续保任务登记、提交、退回后补正重提交 |
| underwriter01 | 李核保 | **核保专员** | 过程核验（通过 / 退回补正，填写异常原因） |
| underwriter02 | 赵核保 | **核保专员** | 核保专员（备用，可用于多处理人测试） |
| auditor01 | 王复核 | **业务负责人** | 复核归档（办结 / 驳回，加审计备注） |
| auditor02 | 备用审计 | **业务负责人** | 备用，用于跨权限测试 |

---

## 四类演示单据（穿透测试样例）

| 任务号 | 状态 | 场景 | 测试覆盖 |
|--------|------|------|---------|
| **TASK2024001** | `draft`（待提交） | **正常流转**：张经理登记，尚未提交 | 从创建→提交→核验→归档完整链路 |
| **TASK2024002** | `verifying`（核验中） | **缺材料**：李核保核验中，已标记 missing_evidence 异常 | 核验退回补正 → 客户经理重提交；证据校验拦截 |
| **TASK2024003** | `pending_archive`（待复核归档） | **超时/逾期**：续保截止已过（2024-01-15），优先级高 | 列表逾期红色高亮；超时异常日志；归档决策 |
| **TASK2024004** | `to_correct`（待补正） | **退回补正 / 状态冲突**：核保退回，异常已记录 | 客户经理补正重提交；状态机冲突拦截；旧版本冲突 |

**关联离线台账批次**：`BATCH20240101`（线下台账导入-北京分公司，差异明细包含缺字段 3 条、重复保单 2 条）

---

## 异常入口（后端拦截点汇总）

以下接口可直接用 cURL / Postman 测试，后端会按规则拦截：

| 拦截类型 | 触发条件 | 状态码 | 返回示例 |
|----------|---------|--------|---------|
| **越权** | auditor 调 verify；manager 调 archive；非当前处理人调 verify | 403 | `{code:403,message:"当前处理人不是你，越权处理被拒"}` |
| **重复提交** | 同一 task 连续 submit 两次（第二次状态已是 pending_verify） | 400 | `{code:400,message:"重复提交：当前状态不允许此操作"}` |
| **状态冲突** | 从 draft 直接调 archive 跳过 verify | 400 | `{code:400,message:"状态冲突：前置状态必须为 pending_archive"}` |
| **旧版本提交** | 请求 body.version < DB 当前版本（乐观锁） | 409 | `{code:409,message:"版本冲突，数据已被他人更新，请刷新后重试",data:{current_version:N}}` |
| **缺证据** | submit 无 category=submit 的证据；verify 无 verify 类 | 400 | `{code:400,message:"缺少提交证据：请至少上传 1 条 category=submit 的附件"}` |
| **重复回填 / 线上线下冲突** | 同批次 batch_no 且 offline_ledger_no 已存在 | 400 | `{code:400,message:"离线台账号已被导入，禁止重复回填"}` |
| **批次号重复** | POST /api/batches 传入已存在的 batch_no | 400 | `{code:400,message:"批次号已存在"}` |

### 接口速查

```bash
# 登录
curl -X POST http://localhost:8102/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"username":"manager01","password":"123456"}'

# 获取列表（带筛选）
curl -H 'Authorization: Bearer <token>' \
  'http://localhost:8102/api/tasks?page=1&page_size=10&status=draft&priority=high&assigned_to=2&deadline_before=2024-06-30&keyword=张三'

# 统计 + 处理依据
curl -H 'Authorization: Bearer <token>' http://localhost:8102/api/tasks/stats

# 详情
curl -H 'Authorization: Bearer <token>' http://localhost:8102/api/tasks/<task_uuid>

# 客户经理提交（版本锁 + 证据）
curl -X POST http://localhost:8102/api/tasks/<id>/submit \
  -H 'Authorization: Bearer <manager_token>' -H 'Content-Type: application/json' \
  -d '{"assigned_to":2,"version":1,"remark":"材料齐全请核验","evidences":[{"file_name":"客户签字确认书.pdf","file_path":"/tmp/a.pdf","category":"submit"}]}'

# 核保核验通过
curl -X PUT http://localhost:8102/api/tasks/<id>/verify \
  -H 'Authorization: Bearer <underwriter_token>' -H 'Content-Type: application/json' \
  -d '{"version":2,"decision":"pass","evidences":[{"file_name":"核保确认单.pdf","file_path":"/tmp/b.pdf","category":"verify"}]}'

# 核保退回补正（记录异常）
curl -X PUT http://localhost:8102/api/tasks/<id>/verify \
  -H 'Authorization: Bearer <underwriter_token>' -H 'Content-Type: application/json' \
  -d '{"version":2,"decision":"reject","exception_type":"missing_evidence","exception_reason":"缺少投保提示书","evidences":[{"file_name":"核保退回说明.pdf","file_path":"/tmp/c.pdf","category":"verify"}]}'

# 业务负责人归档（加审计备注，追踪到「办结」）
curl -X PUT http://localhost:8102/api/tasks/<id>/archive \
  -H 'Authorization: Bearer <auditor_token>' -H 'Content-Type: application/json' \
  -d '{"version":3,"decision":"approve","audit_note":"符合要求，予以办结","remark":"季度任务完成","evidences":[{"file_name":"复核意见书.pdf","file_path":"/tmp/d.pdf","category":"archive"}]}'

# 客户经理补正重提交
curl -X PUT http://localhost:8102/api/tasks/<id>/resubmit \
  -H 'Authorization: Bearer <manager_token>' -H 'Content-Type: application/json' \
  -d '{"version":3,"remark":"已补充投保提示书","evidences":[{"file_name":"补充材料.pdf","file_path":"/tmp/e.pdf","category":"resubmit"}]}'

# 批量处理（部分成功，逐条返回原因）
curl -X POST http://localhost:8102/api/tasks/batch \
  -H 'Authorization: Bearer <auditor_token>' -H 'Content-Type: application/json' \
  -d '{"items":[{"task_id":"xxx","action":"archive_approve","data":{"version":N,"audit_note":"批量办结"}},...]}'

# 加审计备注（auditor 专属）
curl -X POST http://localhost:8102/api/tasks/<id>/notes \
  -H 'Authorization: Bearer <auditor_token>' -H 'Content-Type: application/json' \
  -d '{"content":"待补正-请客户经理补充身份证正反面"}'

# 创建导入批次（用于离线台账与批次号核验）
curl -X POST http://localhost:8102/api/batches \
  -H 'Authorization: Bearer <manager_token>' -H 'Content-Type: application/json' \
  -d '{"batch_no":"BATCH20240201","source":"线下台账导入-上海分公司","file_name":"2024Q2续保单.xlsx","total_count":50,"difference_detail":"{\"policy_missing\":2}"}'
```

---

## 前端关键页面

### 1. 列表页 `/tasks`（第一屏 = 待办 + 处理依据）
- **顶部**：4 个状态统计卡（待提交/待核验/待补正/待归档） + 我的待办计数 + 三模块处理依据规则文本
- **筛选区**：责任人、优先级、状态、截止时间范围、关键字、重置
- **批量操作栏**（按登录角色动态显示）：
  - 客户经理：批量提交、批量重提交
  - 核保专员：批量核验通过、批量退回补正
  - 业务负责人：批量办结、批量驳回
- **列表列**：复选框 / 任务号 / 客户 / 险种 / 保险公司 / 保单号 / 续保截止 / 责任人 / 优先级 / 状态 / 详情
  - 逾期行标红（renewal_deadline < 今日 且 未归档）
- **批量结果弹窗**：逐条显示 taskNo + 成功/失败 + 具体原因

### 2. 详情页 `/tasks/:id`（左侧主业务区 + 右侧追踪区）

**左侧主业务区 —— 三个 Tab（按状态 + 角色控制可编辑）**

| Tab | 可编辑角色 + 状态 | 可编辑内容 |
|-----|------------------|-----------|
| 续保任务登记 | manager + draft / to_correct | 续保提醒、报价确认、保单回写（共 12 字段） + 证据上传 + 提交/重提交按钮 |
| 过程核验 | underwriter + verifying | 查看登记信息（只读） + 核验证据 + 决策（通过/退回补正+异常原因） |
| 复核归档 | auditor + pending_archive | 查看登记+核验（只读） + 归档证据 + 决策（办结/驳回） + **审计备注（必填）** |

**右侧追踪区（全程只读，用于审计追溯）**
- 基础信息卡（任务号、客户、保单、责任人、状态、优先级、批次、离线台账号）
- 状态变更时间轴（ProcessingRecords 倒序，含操作人、动作、旧→新、版本号、IP）
- 审计备注（AuditNotes 倒序，可追溯到「待补正」「复核中」「办结」）
- 异常原因（ExceptionLogs 倒序，仅作为证据，状态以详情页为准）
- 附件列表（按类别分组）

---

## 状态机 & 权限流转图

```
 [客户经理 manager01]
       │
       ▼  create
    draft（待提交）
       │ submit（必填 submit 证据、指定核保专员、Version=1）
       ▼
 pending_verify（待核验）  ──► [核保专员池，underwriter1/2 可抢单]
       │ 核保专员 pick + start（CurrentHandler 设为自己）
       ▼
 verifying（核验中）  ──► 当前处理人 = 指定核保专员
       │
       ├─ decision=pass（必填 verify 证据）
       │        ▼
       │   pending_archive（待复核归档）
       │        │  [业务负责人 auditor]
       │        ├─ decision=approve（必填 archive 证据 + audit_note）
       │        │        ▼
       │        │    archived（已办结）◄─── 审计备注：「办结」
       │        │
       │        └─ decision=reject（异常 conflict）
       │                 ▼
       │             rejected（已驳回）
       │
       └─ decision=reject（必填 verify 证据 + exception_type/reason）
                ▼
           to_correct（待补正）◄─── 审计备注：「待补正」
                │  [客户经理 manager01]
                │  resubmit（必填 resubmit/correct 证据）
                ▼
           pending_verify（重新进入核保）◄── 审计备注：「复核中」
```

**后端六类校验全流程生效**：越权 / 重复提交 / 状态冲突 / 版本冲突（409） / 缺证据 / 当前处理人校验
