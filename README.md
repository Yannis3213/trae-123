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
  -d '{"pass":true,"evidenceURL":"/x.pdf"}' \
  http://localhost:8109/api/orders/1/audit
```
