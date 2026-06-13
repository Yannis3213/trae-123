# 口腔连锁门诊-月底集中处理器械追溯单系统

## 技术栈

- **前端**: Fresh (Deno + Preact)，端口 **3109**
- **后端**: Go 1.21 + Gin + GORM，端口 **8109**
- **数据库**: SQLite（本地文件存储）
- **鉴权**: JWT (HS256)
- **CORS 白名单**: http://localhost:3109

> 前端请求地址、后端监听端口、CORS 白名单统一使用 3109（前端）和 8109（后端），无其他硬编码端口。

---

## 目录结构

```
trae-123-9/
├── backend/                    # Go 后端
│   ├── bin/server              # 编译产物（go build 后生成）
│   ├── data/traceability.db    # SQLite 数据库文件（首次启动自动创建）
│   ├── main.go                 # 程序入口 + 种子数据初始化
│   ├── go.mod
│   ├── config/config.go        # 配置（端口、DB 路径、JWT、CORS）
│   ├── models/models.go        # 6 个数据模型
│   ├── handlers/               # auth / order / batch 业务接口
│   ├── middleware/             # CORS / Auth / Permission
│   └── utils/                  # DB / JWT / Response / Password
├── frontend/                   # Fresh 前端
│   ├── deno.json
│   ├── fresh.config.ts         # 端口 3109
│   ├── lib/{api,store,types}.ts
│   ├── routes/                 # 页面路由
│   ├── islands/                # 交互组件（登录、列表、详情、预警、批量等）
│   ├── components/             # 纯组件（Layout, StatusBadge, Timeline）
│   └── static/styles.css
└── README.md
```

---

## 快速启动

### 1. 启动后端（端口 8109）

```bash
cd backend

# 下载依赖
go mod tidy

# 编译
go build -o bin/server .

# 运行
./bin/server
```

启动成功后会看到：

```
Server running on port 8109
Frontend URL: http://localhost:3109
Listening and serving HTTP on :8109
```

**SQLite 初始化**：首次启动时 `backend/data/traceability.db` 自动创建，并通过 GORM AutoMigrate 建表，随后自动写入演示用户、四类单据、附件、处理记录、审计日志和异常记录。重复启动不会覆盖。

如需重置演示数据：

```bash
rm -rf backend/data/*.db* && ./bin/server
```

---

### 2. 启动前端（端口 3109）

```bash
cd frontend

# 开发模式（热更新）
deno task start

# 或生产模式
deno task build && deno task preview
```

访问 http://localhost:3109 即可进入系统。

---

## 演示账号（密码均为 `123456`）

| 用户名     | 真实姓名         | 角色（岗位）                 | 权限说明                                                              |
| ---------- | ---------------- | ---------------------------- | --------------------------------------------------------------------- |
| `qiantai`  | 前台顾问-李芳    | **器械追溯登记员**           | 建单、补正、重新提交；只能查看自己发起的单据                          |
| `yisheng`  | 口腔医生-王强    | **器械追溯审核主管**         | 核验通过 / 退回；查看待核验/重新提交的单据队列，处理后刷新队列        |
| `yuanzhang`| 门店院长-赵敏    | **口腔连锁门诊复核负责人**   | 复核通过并归档 / 退回；查看全店单据，批量推进逾期                      |

页面右上角「角色切换」下拉可在三个演示账号间一键切换，用于快速测试完整闭环。

---

## 四类演示单据（覆盖全部业务场景）

系统启动后自动生成 4 张器械追溯单，覆盖「正常流转 / 缺材料 / 超时或逾期 / 退回补正或状态冲突」四类测试场景：

| 单号            | 患者   | 器械                 | 状态       | 场景说明                                                                    |
| --------------- | ------ | -------------------- | ---------- | --------------------------------------------------------------------------- |
| QXZS-202606-001 | 张伟   | 口腔种植体系统       | **已归档** | ✅ 正常流转完整闭环：登记→提交→核验通过→复核通过→归档，含登记/核验/复核三类附件 |
| QXZS-202606-002 | 刘芳   | 正畸托槽套装         | **待核验** | ⚠️ 缺材料：EvidenceURL 为空（缺少登记证据），已被系统记录一条「缺材料」异常  |
| QXZS-202606-003 | 陈明   | 一次性口腔器械盒     | **已退回** | 🚨 退回补正 + 超时：核验退回原因「缺少消毒批次证明」；DueDate 已逾期 1 天    |
| QXZS-202606-004 | 孙丽   | 牙科光固化复合树脂   | **核验通过** | 📋 等待复核：核验已通过，当前处理角色为「口腔连锁门诊复核负责人」            |

每张单据均关联：
- **附件/证据**（Attachment）：登记附件、核验证据、复核证据
- **处理记录**（ProcessRecord）：完整的状态流转时间线
- **审计日志**（AuditLog）：创建、核验、退回等操作的审计轨迹
- **异常记录**（AbnormalRecord）：退回补正、超时、缺材料等异常原因

---

## 角色-业务闭环说明

```
前台顾问(登记员)      口腔医生(审核主管)       门店院长(复核负责人)
     │                     │                         │
     ├─ 创建草稿           │                         │
     ├─ 提交 ────────────► │                         │
     │                     ├─ 核验通过 ─────────────► │
     │                     ├─ 核验退回 ──► 补正 ─────►│(重新提交)
     │                     │                         ├─ 复核通过并归档
     │                     │                         ├─ 复核退回 ──►(口腔医生重办)
```

### 列表/详情/后端权限联动

| 角色         | 列表可见范围                                           | 可执行操作                                      |
| ------------ | ------------------------------------------------------ | ----------------------------------------------- |
| 登记员       | 仅 `registrant_id = 当前用户` 的单据                   | 新建 / 提交 / 补正 / 重新提交 / 批量提交        |
| 审核主管     | 状态 ∈ {待提交,已退回,重新提交待核验,待核验} 的单据    | 核验通过 / 核验退回 / 批量核验                  |
| 复核负责人   | 状态 ∈ {核验通过,核验不通过,复核通过,复核退回,已归档}  | 复核通过归档 / 复核退回 / 批量推进逾期          |

**后端不是只靠隐藏按钮控权**：每个接口都有 `RequireRole(...)` 中间件校验角色，并同时校验：
- 当前用户是否为该单据的登记人/当前处理人
- 当前状态是否允许目标流转（例如「已归档」不能再核验）
- 必填证据（EvidenceURL）是否提供
- 退回操作是否填写 `returnReason`、补正操作是否填写 `correctionReason`
- 乐观锁 `version` 字段是否匹配（防止重复提交/旧版本提交/状态冲突）

校验失败会返回明确错误（HTTP 状态 + JSON `{code, message}`），例如：
- `401 未登录或登录已过期`
- `403 权限不足 / 当前处理人不是您 / 无权访问该订单`
- `400 缺少登记证据材料 / 请填写退回意见 / 请填写补正原因 / 当前状态不允许提交`
- `409 单据已被他人修改，请刷新后重试`

---

## 到期预警队列

`/warning` 页面三列卡片式展示：

| 列     | 颜色  | 判定条件                              |
| ------ | ----- | ------------------------------------- |
| 正常   | 绿色  | `DueDate - now > 3 天`                |
| 临期   | 橙色  | `0 < DueDate - now ≤ 3 天`            |
| 逾期   | 红色  | `DueDate < now`                       |

每张卡片显示单号、患者、器械名、剩余/逾期天数、当前处理人、状态；节点超时按**当前处理人**计算。复核负责人可点击「批量推进逾期」，结果跳转 `/batch/result` 逐条展示拦截原因。

---

## 批量处理

`POST /api/batch/process` 支持的 Action：

| Action         | 角色         | 逐单校验内容                                                                    |
| -------------- | ------------ | ------------------------------------------------------------------------------- |
| `submit`       | 登记员       | 必须是自己的单、状态∈{待提交,已退回}、EvidenceURL 非空                          |
| `audit_pass`   | 审核主管     | 状态∈{待核验,重新提交待核验}、当前处理人角色是审核主管、EvidenceURL 非空         |
| `audit_return` | 审核主管     | 同上、ReturnReason 必填                                                          |
| `review_pass`  | 复核负责人   | 状态∈{核验通过,复核退回}、EvidenceURL 非空                                       |
| `review_return`| 复核负责人   | 同上、ReturnReason 必填                                                          |
| `push_overdue` | 复核负责人   | 状态≠已归档                                                                      |

批量结果逐条返回 `{orderID, orderNo, success, reason}`，页面 `/batch/result` 展示成功/失败数量与明细。

---

## SQLite 数据表一览

| 表名              | 说明                                                                 |
| ----------------- | -------------------------------------------------------------------- |
| `users`           | 用户（3 个演示账号）                                                 |
| `traceability_orders` | 器械追溯单主表（含状态、版本号、各处理人ID/角色、退回/补正/异常原因）|
| `attachments`     | 附件/证据（登记附件、核验证据、复核证据）                            |
| `process_records` | 处理记录（每次状态变更一条，含前态、现态、操作人、证据）              |
| `audit_logs`      | 审计轨迹（IP、操作详情、时间）                                        |
| `abnormal_records`| 异常记录（退回补正 / 超时 / 缺材料 / 状态冲突 + 原因）                |

刷新页面后列表、详情、统计、操作记录与数据库保持一致；后端每次状态变更均在事务中写主表 + ProcessRecord + AuditLog，退回额外写 AbnormalRecord。

---

## 接口测试（curl 示例）

### 登录

```bash
curl -X POST http://localhost:8109/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"qiantai","password":"123456"}'
```

返回：`{code:0, data:{token, user:{id, username, realName, role}}}`

### 获取订单列表（带 Token）

```bash
TOKEN="粘贴登录返回的 token"
curl -H "Authorization: Bearer $TOKEN" \
  "http://localhost:8109/api/orders?status=&keyword=&page=1&pageSize=20"
```

### 越权测试（用登记员 token 调审核主管专属接口）

```bash
# 用 qiantai token 调 /api/orders/1/audit → 返回 403 权限不足
curl -X POST -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  http://localhost:8109/api/orders/1/audit
```

---

## 附录 1：前后端字段/常量映射表

### 角色常量（前端 ↔ 后端 完全一致）

| 前端 `types.ts` 常量 | 后端 `models.go` 常量 | 显示名称 |
| -------------------- | --------------------- | -------- |
| `ROLE_REGISTRANT` | `RoleRegistrant` | **器械追溯登记员** |
| `ROLE_AUDITOR` | `RoleAuditor` | **器械追溯审核主管** |
| `ROLE_REVIEWER` | `RoleReviewer` | **口腔连锁门诊复核负责人** |

> ⚠️ 所有组件使用上述常量判断角色，不使用 `role === "admin"` 等旧值。

---

### 状态常量（前端 ↔ 后端 完全一致）

| 前端常量 | 后端常量 | 显示名称 |
| -------- | -------- | -------- |
| `STATUS_DRAFT` | `StatusDraft` | 待提交 |
| `STATUS_SUBMITTED` | `StatusSubmitted` | 待核验 |
| `STATUS_RETURNED` | `StatusReturned` | 已退回 |
| `STATUS_RESUBMITTED` | `StatusResubmitted` | 重新提交待核验 |
| `STATUS_AUDIT_PASS` | `StatusAuditPass` | 核验通过 |
| `STATUS_AUDIT_RETURN` | `StatusAuditReturn` | 核验不通过 |
| `STATUS_REVIEW_PASS` | `StatusReviewPass` | 复核通过 |
| `STATUS_REVIEW_RETURN` | `StatusReviewReturn` | 复核退回 |
| `STATUS_ARCHIVED` | `StatusArchived` | 已归档 |

---

### 接口字段映射表（前端请求/响应 ↔ 后端 JSON）

| 前端 TypeScript 字段 | 后端 Go 字段（JSON tag） | 类型 | 说明 |
| -------------------- | ------------------------ | ---- | ---- |
| `id` | `id` | `number / uint` | 主键 |
| `orderNo` | `order_no` | `string` | 单号（自动生成 QXZS-YYYYMM-NNN） |
| `patientName` | `patient_name` | `string` | 患者姓名 |
| `deviceName` | `device_name` | `string` | 器械名称 |
| `deviceBatchNo` | `device_batch_no` | `string` | 器械批次号 |
| `usageDate` | `usage_date` | `string (YYYY-MM-DD)` | 使用日期 |
| `dueDate` | `due_date` | `string (YYYY-MM-DD)` | 到期日期（自动生成：UsageDate+7天） |
| `status` | `status` | `string` | 状态（见上表） |
| `version` | `version` | `number / int` | 乐观锁版本号（每次修改+1） |
| `registrantID` | `registrant_id` | `number / uint` | 登记人ID |
| `registrantName` | `registrant_name` | `string` | 登记人姓名 |
| `registrantRole` | `registrant_role` | `string` | 登记人角色 |
| `auditorID` | `auditor_id` | `number / uint` | 审核主管ID |
| `auditorName` | `auditor_name` | `string` | 审核主管姓名 |
| `reviewerID` | `reviewer_id` | `number / uint` | 复核负责人ID |
| `reviewerName` | `reviewer_name` | `string` | 复核负责人姓名 |
| `currentHandlerID` | `current_handler_id` | `number / uint` | 当前处理人ID |
| `currentHandlerRole` | `current_handler_role` | `string` | 当前处理人角色 |
| `evidenceURL` | `evidence_url` | `string` | 核验/复核证据URL（必填） |
| `returnReason` | `return_reason` | `string` | 退回意见（退回时必填） |
| `correctionReason` | `correction_reason` | `string` | 补正原因（重新提交时必填） |
| `abnormalReason` | `abnormal_reason` | `string` | 异常原因 |
| `remark` | `remark` | `string` | 备注 |
| `attachments` | `attachments` | `Attachment[]` | 附件列表 |
| `processRecords` | `process_records` | `ProcessRecord[]` | 处理记录列表 |
| `auditLogs` | `audit_logs` | `AuditLog[]` | 审计日志列表 |
| `abnormalRecords` | `abnormal_records` | `AbnormalRecord[]` | 异常记录列表 |
| `createdAt` | `created_at` | `string` | 创建时间 |
| `updatedAt` | `updated_at` | `string` | 更新时间 |

---

### 子模型字段映射

**Attachment（附件）：**

| 前端 | 后端 JSON | 说明 |
| ---- | --------- | ---- |
| `fileName` | `file_name` | 文件名 |
| `fileType` | `file_type` | 文件类型 |
| `fileURL` | `file_url` | 文件URL |
| `fileSize` | `file_size` | 文件大小（字节） |
| `uploaderName` | `uploader_name` | 上传人 |
| `stage` | `stage` | 阶段（登记/核验/复核） |

**ProcessRecord（处理记录）：**

| 前端 | 后端 JSON | 说明 |
| ---- | --------- | ---- |
| `fromStatus` | `from_status` | 原状态 |
| `toStatus` | `to_status` | 新状态 |
| `operatorName` | `operator_name` | 操作人 |
| `operatorRole` | `operator_role` | 操作人角色 |
| `evidenceURL` | `evidence_url` | 证据URL |
| `remark` | `remark` | 备注 |
| `processedAt` | `processed_at` | 处理时间 |

**AuditLog（审计日志）：**

| 前端 | 后端 JSON | 说明 |
| ---- | --------- | ---- |
| `action` | `action` | 操作类型 |
| `operatorName` | `operator_name` | 操作人 |
| `operatorRole` | `operator_role` | 操作人角色 |
| `ipAddress` | `ip_address` | IP地址 |
| `details` | `details` | 详情 |
| `createdAt` | `created_at` | 时间 |

**AbnormalRecord（异常记录）：**

| 前端 | 后端 JSON | 说明 |
| ---- | --------- | ---- |
| `abnormalType` | `abnormal_type` | 异常类型 |
| `reason` | `reason` | 异常原因 |
| `reportedByName` | `reported_by_name` | 上报人 |
| `handledByName` | `handled_by_name` | 处理人 |
| `stage` | `stage` | 发生阶段 |
| `createdAt` | `created_at` | 时间 |

---

## 附录 2：端到端测试步骤

### 测试 1：正常完整闭环（登记→提交→核验→复核→归档）

```bash
# 1. 登录登记员
TOKEN_QT=$(curl -s -X POST http://localhost:8109/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"qiantai","password":"123456"}' | python3 -c "import sys,json; print(json.load(sys.stdin)['data']['token'])")

# 2. 新建追溯单（草稿）
RESULT=$(curl -s -X POST http://localhost:8109/api/orders \
  -H "Authorization: Bearer $TOKEN_QT" \
  -H "Content-Type: application/json" \
  -d '{
    "patientName": "测试患者",
    "deviceName": "测试种植体",
    "deviceBatchNo": "TEST202606001",
    "usageDate": "2026-06-14",
    "clinicName": "测试门诊",
    "evidenceURL": "/uploads/test-evidence.pdf",
    "remark": "端到端测试"
  }')
ORDER_ID=$(echo $RESULT | python3 -c "import sys,json; print(json.load(sys.stdin)['data']['id'])")
echo "新建订单ID: $ORDER_ID"

# 3. 提交到核验
curl -s -X POST http://localhost:8109/api/orders/$ORDER_ID/submit \
  -H "Authorization: Bearer $TOKEN_QT" \
  -H "Content-Type: application/json" \
  -d '{"version":1}' | python3 -m json.tool

# 4. 登录审核主管
TOKEN_YSH=$(curl -s -X POST http://localhost:8109/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"yisheng","password":"123456"}' | python3 -c "import sys,json; print(json.load(sys.stdin)['data']['token'])")

# 5. 核验通过
curl -s -X POST http://localhost:8109/api/orders/$ORDER_ID/audit \
  -H "Authorization: Bearer $TOKEN_YSH" \
  -H "Content-Type: application/json" \
  -d '{"pass":true,"evidenceURL":"/uploads/audit-pass.pdf","remark":"核验通过","version":2}' | python3 -m json.tool

# 6. 登录复核负责人
TOKEN_YZH=$(curl -s -X POST http://localhost:8109/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"yuanzhang","password":"123456"}' | python3 -c "import sys,json; print(json.load(sys.stdin)['data']['token'])")

# 7. 复核通过并归档
curl -s -X POST http://localhost:8109/api/orders/$ORDER_ID/review \
  -H "Authorization: Bearer $TOKEN_YZH" \
  -H "Content-Type: application/json" \
  -d '{"pass":true,"evidenceURL":"/uploads/review-pass.pdf","remark":"复核通过，归档","version":3}' | python3 -m json.tool

# 8. 验证详情（检查 status=已归档、version=4）
curl -s -H "Authorization: Bearer $TOKEN_YZH" \
  http://localhost:8109/api/orders/$ORDER_ID | python3 -m json.tool
```

---

### 测试 2：退回补正流程

```bash
# 1. 登记员新建并提交（复用上面步骤 1-3，假设 ORDER_ID=10）
# 2. 审核主管退回（缺少消毒批次证明）
curl -s -X POST http://localhost:8109/api/orders/$ORDER_ID/audit \
  -H "Authorization: Bearer $TOKEN_YSH" \
  -H "Content-Type: application/json" \
  -d '{"pass":false,"returnReason":"缺少消毒批次证明，请补充","version":2}' | python3 -m json.tool

# 3. 登记员补正后重新提交
curl -s -X POST http://localhost:8109/api/orders/$ORDER_ID/correct \
  -H "Authorization: Bearer $TOKEN_QT" \
  -H "Content-Type: application/json" \
  -d '{"correctionReason":"已补充消毒批次证明，批次号 DIS202606001","evidenceURL":"/uploads/dis-proof.pdf","version":3}' | python3 -m json.tool

# 4. 查看详情确认状态=重新提交待核验，returnReason 已清空
curl -s -H "Authorization: Bearer $TOKEN_QT" \
  http://localhost:8109/api/orders/$ORDER_ID | python3 -c "import sys,json; d=json.load(sys.stdin); print('状态:', d['data']['status']); print('退回原因:', d['data']['returnReason'])"
```

---

### 测试 3：异常拦截验证

```bash
# 1. 越权拦截：登记员尝试核验 → 403
curl -s -X POST http://localhost:8109/api/orders/$ORDER_ID/audit \
  -H "Authorization: Bearer $TOKEN_QT" \
  -H "Content-Type: application/json" \
  -d '{"pass":true,"evidenceURL":"/x.pdf","version":1}' | python3 -c "import sys,json; d=json.load(sys.stdin); print('Code:', d['code'], 'Message:', d['message'])"

# 2. 版本冲突拦截：用旧 version 提交 → 409
curl -s -X POST http://localhost:8109/api/orders/$ORDER_ID/submit \
  -H "Authorization: Bearer $TOKEN_QT" \
  -H "Content-Type: application/json" \
  -d '{"version":999}' | python3 -c "import sys,json; d=json.load(sys.stdin); print('Code:', d['code'], 'Message:', d['message'])"

# 3. 缺证据拦截：EvidenceURL 为空 → 400
curl -s -X POST http://localhost:8109/api/orders/$ORDER_ID/audit \
  -H "Authorization: Bearer $TOKEN_YSH" \
  -H "Content-Type: application/json" \
  -d '{"pass":true,"version":2}' | python3 -c "import sys,json; d=json.load(sys.stdin); print('Code:', d['code'], 'Message:', d['message'])"

# 4. 退回原因必填拦截 → 400
curl -s -X POST http://localhost:8109/api/orders/$ORDER_ID/audit \
  -H "Authorization: Bearer $TOKEN_YSH" \
  -H "Content-Type: application/json" \
  -d '{"pass":false,"version":2}' | python3 -c "import sys,json; d=json.load(sys.stdin); print('Code:', d['code'], 'Message:', d['message'])"
```

---

### 测试 4：数据库落库验证

```bash
sqlite3 backend/data/traceability.db "
.headers on
.mode column

SELECT '=== 订单表 ===' AS '';
SELECT id, order_no, patient_name, status, version, current_handler_role
FROM traceability_orders ORDER BY id DESC LIMIT 5;

SELECT '' AS '';
SELECT '=== 处理记录表（最新5条） ===' AS '';
SELECT order_id, from_status, to_status, operator_name, operator_role, evidence_url
FROM process_records ORDER BY id DESC LIMIT 5;

SELECT '' AS '';
SELECT '=== 异常记录表（最新5条） ===' AS '';
SELECT order_id, abnormal_type, reason, stage, reported_by_name
FROM abnormal_records ORDER BY id DESC LIMIT 5;
"
```

---

### 测试 5：预警队列与统计

```bash
# 预警队列（按角色过滤）
curl -s -H "Authorization: Bearer $TOKEN_YZH" \
  http://localhost:8109/api/warning-queue | python3 -m json.tool

# 统计数据
curl -s -H "Authorization: Bearer $TOKEN_YZH" \
  http://localhost:8109/api/statistics | python3 -m json.tool
```

---

## 编译验证命令

```bash
# 后端编译验证
cd backend && go build -o bin/server . && echo "✅ 后端编译通过"

# 前端编译验证
cd frontend && deno task build && echo "✅ 前端编译通过"

# 数据库验证（启动后检查数据）
cd backend && ./bin/server &
sleep 2
sqlite3 data/traceability.db "SELECT 'users:',count(*) FROM users UNION ALL SELECT 'orders:',count(*) FROM traceability_orders;"
kill %1
```

---

## 常见问题

| 问题 | 原因 | 解决 |
| ---- | ---- | ---- |
| 前端请求跨域 | CORS 白名单配置错误 | 确认 `config.go` 中 `FrontendURL` 为 `http://localhost:3109` |
| 数据库文件创建在 frontend 下 | cwd 不在 backend 目录 | 启动后端前 `cd backend`，或使用已修复的绝对路径配置 |
| 越权但未拦截 | token 错误或中间件顺序 | 检查请求头 `Authorization: Bearer <token>` |
| 版本冲突 409 | 数据已被修改 | 刷新页面获取最新 version 后重试 |
| 角色按钮不显示 | 前端用了旧角色常量 | 确认使用 `ROLE_REGISTRANT` / `ROLE_AUDITOR` / `ROLE_REVIEWER` |

