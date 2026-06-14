# 政务服务大厅 - 批量导入后校验证照领取单系统

证照发放异常台账切入，围绕证照领取单完成全流程闭环管理的 0 到 1 系统。

## 系统架构

| 层次 | 技术栈 | 端口 | 说明 |
|-----|-------|------|------|
| 前端 | Vue 3.4 + Vite 5 + Vue Router 4 + Pinia + Element Plus + ECharts | **3007** | 所有页面/组件 |
| 后端 | NestJS 10 + TypeORM 0.3 + class-validator + bcrypt + JWT | **8007** | RESTful API /api 前缀 |
| 数据库 | SQLite 3 (better-sqlite3) | - | 本地文件 `backend/data/gov-cert.db` |

**端口统一约定：**
- 前端开发服务器：`3007`（Vite配置 `server.port=3007`）
- 后端监听端口：`8007`（NestJS `app.listen(8007)`）
- 后端 CORS 白名单：`http://localhost:3007`
- 前端请求 baseURL：`http://localhost:8007/api`
- 前端 Vite 代理：`/api` → `http://localhost:8007`

---

## 快速启动

### 1. 安装依赖

```bash
# 方式一：根目录一键安装
cd /Users/echo/Desktop/zqzl/yannis3213/trae-123-7
npm install
npm run install:all

# 方式二：分别安装
cd backend && npm install
cd ../frontend && npm install
```

### 2. 启动服务

```bash
# 方式一：根目录同时启动前后端（推荐）
cd /Users/echo/Desktop/zqzl/yannis3213/trae-123-7
npm run dev

# 方式二：分别启动（两个终端窗口）
# 终端1 - 后端（端口8007）
cd backend && npm run start:dev

# 终端2 - 前端（端口3007）
cd frontend && npm run dev
```

### 3. 访问系统

打开浏览器访问：**http://localhost:3007**

---

## 演示账号

| 角色 | 用户名 | 密码 | 姓名 | 部门 | 权限范围 |
|-----|-------|------|-----|------|---------|
| 窗口受理员 | `clerk01` | `123456` | 张晓华 | 综合受理窗口 | 建单(DRAFT)、提交待签收(DRAFT→PENDING_SIGN)、补正重提(EXCEPTION_RETURN→PENDING_SIGN) |
| 审批科员 | `officer01` | `123456` | 李明远 | 证照审批科 | **需为当前处理人**，可推进 PENDING_SIGN → EXCEPTION_RETURN（异常回传）或 SIGN_COMPLETED（签收完成） |
| 大厅负责人 | `manager01` | `123456` | 王国栋 | 政务服务大厅 | 全权限，复核归档(SIGN_COMPLETED→ARCHIVED)，处理所有异常 |

---

## SQLite 数据库初始化

数据库文件路径：`backend/data/gov-cert.db`

**自动初始化：** 首次启动后端时，种子服务 (`SeedService`) 会自动检测用户表是否为空，若为空则自动执行：

1. 创建 3 个演示账号（见上表）
2. 创建 2 个模拟离线台账导入批次
3. 创建 15 张证照领取单（覆盖全部场景）

**手动触发（如需重置数据）：**

```bash
cd backend
# 删除现有数据库文件
rm -rf data/gov-cert.db
# 启动后端自动重建
npm run start:dev
# 或手动运行种子脚本
npm run seed
```

**数据表结构（8张核心表）：**

| 表名 | 用途 | 关键字段 |
|-----|------|---------|
| `user` | 用户/角色 | id, username, password, role(WINDOW_CLERK/APPROVAL_OFFICER/HALL_MANAGER) |
| `cert_receipt` | 证照领取单 | receiptNo(唯一), status, priority, deadline, version(乐观锁), exceptionTags(JSON) |
| `attachment` | 附件 | certReceiptId, fileName, fileUrl, uploadedBy |
| `process_record` | 处理记录（状态流转轨迹） | fromStatus, toStatus, operatorId, rejectReason, evidenceFiles(JSON), version |
| `audit_note` | 审计备注 | operatorId, action, content, createdAt |
| `exception_reason` | 异常原因 | type(MISSING_MATERIALS/TIMEOUT/RETURNED_CORRECTION/STATUS_CONFLICT/OTHER), resolved |
| `import_batch` | 导入批次 | batchNo(唯一), source, totalCount/successCount/failCount, status |
| `import_batch_item` | 导入批次明细 | batchId, rowIndex, certReceiptId, success, errorMessage |

---

## 状态流转与角色边界

```
         [窗口受理员]              [审批科员/当前处理人]              [大厅负责人]
DRAFT ──────────────────► PENDING_SIGN ──────────────────────► SIGN_COMPLETED ──────────────► ARCHIVED
  │   (提交待签收)            │        │                         │            (归档确认)
  │                          │        │                         │
  │                          │        └──── EXCEPTION_RETURN ◄──┘
  │                          │         (异常回传，必填rejectReason)
  │                          │                 │
  └──────────────────────────┴─────────────────┘
          (补正重提/重新提交待签收)
```

### 状态枚举（CertStatus）
| 值 | 标签 | 说明 |
|----|------|------|
| `DRAFT` | 草稿 | 初始状态，窗口受理员创建 |
| `PENDING_SIGN` | 待签收 | 等待审批科员核验 |
| `EXCEPTION_RETURN` | 异常回传 | 核验未通过，退回补正 |
| `SIGN_COMPLETED` | 签收完成 | 核验通过，待归档 |
| `ARCHIVED` | 已归档 | 负责人确认后完成 |

### 关键校验规则

| 校验项 | 规则 |
|-------|------|
| **角色权限** | 状态变更前校验当前用户角色是否可执行该操作 |
| **当前处理人** | 审批科员操作时必须是 `currentHandlerId` 对应用户 |
| **乐观锁版本** | 请求体 `version` 必须与数据库 `version` 一致，否则抛 409 版本冲突 |
| **必填证据** | →EXCEPTION_RETURN 必填 `rejectReason`；→SIGN_COMPLETED 必填 `evidenceFiles[至少1个]` |
| **非法流转** | 不允许的状态路径直接拦截（如 DRAFT→ARCHIVED） |
| **批量操作** | 逐条校验，失败不中断，整体返回 `{successCount, failCount, results[]}` |

---

## 四类异常样例

系统预置了完整的异常场景演示数据，登录后可直接体验：

### 📌 样例 1：缺材料（MISSING_MATERIALS）
- **单据号**：`ZZ20260612001`（不动产权证，何志强）
- **当前状态**：`PENDING_SIGN`（待签收）
- **异常标签**：`MISSING_MATERIALS`
- **异常描述**：缺少购房发票原件，需补充后再办理
- **操作建议**：以 `officer01` 登录 → 进入详情 → 异常回传 → 填写退回原因；或以 `clerk01` 登录 → 补正后重提

### 📌 样例 2：超时/逾期（TIMEOUT）
- **单据号**：`ZZ20260520001`（护照，冯文博）
- **当前状态**：`PENDING_SIGN`（待签收）
- **异常标签**：`TIMEOUT`
- **截止时间**：2026-05-25（已逾期约20天，列表中红色警示）
- **操作建议**：以 `officer01` 登录 → 尽快处理；或添加审计备注说明情况

### 📌 样例 3：退回补正（RETURNED_CORRECTION）
- **单据号**：`ZZ20260613001`（驾驶证C1，许文杰）
- **当前状态**：`EXCEPTION_RETURN`（异常回传）
- **异常标签**：`RETURNED_CORRECTION`
- **退回原因**：身份证照片模糊不清，需重新提交清晰扫描件
- **操作建议**：以 `clerk01` 登录 → 进入详情 → 补正后 → 提交待签收

### 📌 样例 4：状态冲突（STATUS_CONFLICT）
- **单据号**：`ZZ20260611001`（营业执照，曹丽娟）
- **当前状态**：`SIGN_COMPLETED`（签收完成，已解决冲突）
- **异常标签**：`STATUS_CONFLICT`
- **异常描述**：离线台账状态与线上不一致，需人工复核
- **操作建议**：以 `manager01` 登录 → 执行归档；或故意用旧 version 提交触发 409 版本冲突体验

---

## 导入批次演示

系统预置了 2 批模拟离线台账导入数据：

### 📦 第一批：`BATCH2026061501`
- 文件名：`台账第一批_20260615.xlsx`
- 导入时间：6月15日
- 总数：5 条，成功：5 条，失败：0 条
- 状态：COMPLETED（全部成功）
- 对应单据号：ZZ20260615001 ~ ZZ20260615005

### 📦 第二批：`BATCH2026061502`
- 文件名：`台账第二批_20260615.xlsx`
- 导入时间：6月15日
- 总数：5 条，成功：4 条，失败：1 条
- 状态：PARTIAL_SUCCESS（部分成功）
- 失败明细：
  - 第 2 行 `ZZ20260615001`：**重复回填** - 单据号已存在，需确认覆盖
- **操作建议**：进入批次详情 → 重试失败项 / 确认覆盖导入

### 导入核心校验逻辑
- **重复回填拦截**：同一 receiptNo 已存在时，不直接写入，标记为失败并提示
- **线上线下冲突检测**：已存在单据状态与导入状态不一致时标记冲突
- **覆盖请求二次确认**：必须带 `confirmOverride=true` 才允许覆盖
- **逐条失败原因返回**：每个导入项独立记录 `errorMessage`

---

## 核心功能清单

### 列表页（/receipts）
- ✅ 关键字搜索（领取单号/证照名/领取人/身份证）
- ✅ 状态/优先级/异常标签/截止时间/责任人/处理人/批次号多维筛选
- ✅ 责任人/优先级/截止时间/当前处理人/异常标签列露出
- ✅ 过期截止时间红色警示
- ✅ 批量选择 + 批量异常回传/签收完成/归档（逐条返回成功/失败原因）
- ✅ 分页

### 详情页（/receipts/:id）
- ✅ 5 个 Tab：基本信息 / 附件 / 处理记录 / 退回异常 / 审计备注
- ✅ 附件上传/预览/下载
- ✅ 处理记录时间线（含证据文件、退回原因红色标）
- ✅ 状态操作按钮组（根据角色+当前状态动态渲染）：
  - 待签收提交、异常回传（弹窗填原因）、签收完成（选证据）、补正重提、归档确认
- ✅ 添加审计备注
- ✅ 版本冲突弹窗提示刷新

### 工作台（/dashboard）
- ✅ 4 色统计卡片：待签收/异常回传/签收完成/归档
- ✅ 优先级分布 + 状态分布 ECharts 图表
- ✅ 我的待办列表
- ✅ 快捷入口：新建、批量导入、待我处理

### 批次管理（/batches）
- ✅ 批次列表：来源/进度条/成功/失败计数
- ✅ 批次详情：差异报告（重复、冲突）、逐条结果、重试/确认覆盖

### 后端安全校验
- ✅ JWT 认证守卫 + 角色守卫
- ✅ 状态机严格校验流转路径
- ✅ 乐观锁版本一致性校验
- ✅ 越权操作拦截（非当前处理人、角色不足）
- ✅ 重复提交检测 + 状态冲突拦截
- ✅ 缺证据请求拦截（必填字段校验）
- ✅ 审计日志自动记录（全局拦截器）

---

## 测试场景清单

登录系统后可按以下顺序验证所有功能：

| # | 场景 | 操作步骤 | 预期结果 |
|---|------|---------|---------|
| 1 | 正常完整流转 | clerk01 新建 → 提交待签收 → officer01 签收完成 → manager01 归档 | 状态D→P→S→A，所有处理记录完整 |
| 2 | 缺材料处理 | officer01 打开 ZZ20260612001 → 异常回传填原因 | 状态P→E，异常标签保留 |
| 3 | 超时逾期警示 | 列表页观察 ZZ20260520001 截止时间列 | 红色字体+TIMEOUT标签突出显示 |
| 4 | 退回补正流程 | clerk01 打开 ZZ20260613001 → 补正重提 | 状态E→P，版本+1 |
| 5 | 状态冲突（版本） | 详情页打开后不刷新，用浏览器调试工具修改 version=1 提交 | 弹出409版本冲突提示 |
| 6 | 越权操作 | 用 clerk01 尝试签收完成（P→S） | 返回403，提示仅审批科员可操作 |
| 7 | 非当前处理人 | 用 manager01 以外的 officer 账号操作不属于自己的单据 | 返回403，提示仅当前处理人可操作 |
| 8 | 批量部分成功 | 选择 3 张不同状态的单据 → 批量签收完成 | 结果弹窗显示成功x条失败x条，每条有原因 |
| 9 | 导入重复回填 | 批次 BATCH2026061502 详情查看第2行 | 显示重复标记+失败原因 |
| 10 | 导入覆盖确认 | 批次详情 → 确认覆盖导入 → 带 confirmOverride | 重复项强制更新成功 |
| 11 | 缺证据拦截 | officer01 签收时不上传证据文件 | 400错误，提示"必须上传至少一个证据文件" |
| 12 | 审计备注 | 任意单据 → 添加审计备注 | 审计Tab新增记录，操作人时间完整 |

---

## 项目目录结构

```
trae-123-7/
├── package.json              # 根目录：统一启动脚本
├── README.md                 # 本文档
├── backend/                  # NestJS 后端（端口8007）
│   ├── package.json
│   ├── tsconfig.json
│   ├── nest-cli.json
│   ├── data/                 # SQLite 数据库文件目录
│   │   └── gov-cert.db       # 首次启动后自动生成
│   └── src/
│       ├── main.ts           # 入口：8007端口+CORS+全局管道
│       ├── app.module.ts     # 根模块
│       ├── config/
│       │   └── database.config.ts  # SQLite 配置
│       ├── common/
│       │   ├── enums/        # 8个枚举定义
│       │   └── decorators/   # @CurrentUser 等装饰器
│       ├── entities/         # 8个 TypeORM Entity
│       ├── guards/           # JWT守卫 + 角色守卫
│       ├── interceptors/     # 审计日志全局拦截器
│       ├── modules/
│       │   ├── auth/         # 认证模块
│       │   ├── users/        # 用户模块
│       │   ├── cert-receipts/# 证照领取单核心模块
│       │   └── import/       # 导入批次模块
│       └── seeds/
│           ├── seed.service.ts   # 启动时自动执行的种子数据
│           └── run-seed.ts       # 手动seed脚本入口
└── frontend/                 # Vue3 前端（端口3007）
    ├── package.json
    ├── vite.config.ts        # port=3007 + /api代理
    ├── tsconfig.json
    ├── index.html
    └── src/
        ├── main.ts           # 入口：注册Pinia/ElementPlus/路由
        ├── App.vue
        ├── router/           # 路由守卫 + 6个路由
        ├── stores/           # Pinia: user, receipt
        ├── utils/
        │   ├── request.ts    # Axios封装（baseURL=8007/api+拦截器）
        │   └── constants.ts  # 枚举映射+账号配置
        ├── api/              # user, receipt, batch 三个API模块
        ├── assets/styles/    # 全局样式（蓝色政务风）
        ├── components/       # Layout/Filter/Dialog/Timeline/Buttons
        └── views/            # Login/Dashboard/List/Detail/Batch*/404
```

---

## 常见问题

**Q: 首次启动后端报错找不到 data 目录？**
A: 种子服务会自动创建 `backend/data` 目录，无需手动建立。若权限问题可手动 `mkdir backend/data`。

**Q: 前端提示网络错误/CORS？**
A: 检查后端是否在 **8007** 端口启动；CORS 只放行 `http://localhost:3007`，不要用 `127.0.0.1:3007` 访问。

**Q: 数据库想重置？**
A: `rm backend/data/gov-cert.db` 然后重启后端，种子自动重建。

**Q: 版本冲突如何复现？**
A: 两个浏览器窗口同时打开同一详情页，A窗口操作成功后，B窗口继续操作（B此时version是旧的）→ 触发409弹窗。
