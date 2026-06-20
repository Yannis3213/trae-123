# 外贸公司-批量导入后校验收汇记录系统

一个围绕收汇核销流程运转的业务系统，覆盖收汇记录登记、过程核验、复核归档三条业务线，支持批量导入、差异比对、审计轨迹全流程管理。

## 技术栈

- **前端**: Remix 2.x (React 18 + TypeScript + Vite)
- **后端**: Node.js + Express 4.x
- **数据库**: SQLite (sqlite3@5.1.7 - 异步版本)
- **端口**: 前端 3003, 后端 8003

## 项目结构

```
├── client/                 # 前端 Remix 项目
│   ├── app/
│   │   ├── routes/         # 路由页面
│   │   ├── components/     # 公共组件
│   │   ├── lib/            # 工具函数与 API
│   │   ├── root.tsx        # 根组件
│   │   ├── entry.client.tsx
│   │   └── entry.server.tsx
│   ├── public/             # 静态资源
│   ├── vite.config.ts
│   └── package.json
└── server/                 # 后端 Express 项目
    ├── src/
    │   ├── app.js          # 应用入口
    │   ├── db/             # 数据库相关
    │   │   ├── index.js    # 数据库连接与初始化
    │   │   └── seed.js     # 演示数据填充
    │   ├── routes/         # API 路由
    │   │   ├── users.js
    │   │   ├── settlements.js
    │   │   └── batches.js
    │   └── middleware/     # 中间件
    │       └── auth.js
    ├── uploads/            # 上传文件目录
    └── package.json
```

## 角色与权限

| 角色 | 用户名 | 姓名 | 职责 |
|------|--------|------|------|
| 外贸业务员 | sales01 | 张明 | 维护入口数据、创建草稿、提交复核、补正数据 |
| 单证主管 | docs01 | 李芳 | 核对过程、核验单据、标记差异 |
| 业务经理 | manager01 | 王强 | 确认结果、归档记录 |

## 业务流程

```
草稿(登记) → 待复核(核验) → 已归档(归档)
   ↓              ↓
业务员录入    单证主管核验
   ↑              ↓
  补正         发现差异
```

- **登记线 (草稿)**: 外贸业务员录入/导入收汇记录，维护基础数据
- **核验线 (待复核)**: 单证主管核对证据、比对线上数据、标记异常差异
- **归档线 (已归档)**: 业务经理确认结果，完成收汇核销归档

## 本地运行

### 1. 启动后端服务

```bash
cd server
npm install
npm run seed    # 初始化数据库并填充演示数据
npm start       # 启动服务，端口 8003
```

### 2. 启动前端服务

```bash
cd client
npm install
npm run dev     # 启动开发服务，端口 3003
```

### 3. 访问系统

打开浏览器访问: http://localhost:3003

选择演示账号登录即可体验完整功能。

## SQLite 数据库

数据库文件位置: `server/settlement.db`

### 核心数据表

- `users` - 用户表
- `settlement_records` - 收汇记录表（核心）
- `batch_imports` - 批量导入批次表
- `audit_trails` - 审计轨迹表
- `corrections` - 补正记录表

### 重新填充演示数据

```bash
cd server
npm run seed
```

## 演示数据说明

系统初始化后包含四类演示数据，全部归属于批次 **BATCH20250601001**：

### BATCH20250601001 批量导入统计（与代码真实口径一致）
| 统计项 | 数量 | 说明 |
|--------|------|------|
| 导入总数 | 9 条 | Excel 文件中的记录数 |
| 导入成功 | 9 条 | 成功写入 settlement_records 的记录 |
| 导入失败 | 0 条 | 导入时校验失败未写入的记录 |
| 实际登记 | 9 条 | 批次关联的收汇记录总数 |
| 草稿（登记线） | 2 条 | SH20250601001、SH20250601006 |
| 待复核（核验线） | 3 条 | SH20250601002、SH20250601003、SH20250601007 |
| 已归档（归档线） | 4 条 | SH20250601004、SH20250601005、SH20250601008、SH20250601009 |
| 历史曾有差异 | 3 条 | SH20250601003、SH20250601007、SH20250601009 |
| 当前存在差异 | 2 条 | SH20250601003（金额差异）、SH20250601007（付款人+银行参考号差异） |
| 待补正 | 2 条 | 即存在差异且状态为待复核的记录（SH20250601003、SH20250601007） |
| 已核验 | 6 条 | verified_by 不为空（含 4 条归档 + 2 条差异） |
| 已归档 | 4 条 | archived_by 不为空 |

### 1. 草稿状态（登记线）- 2 条
- **SH20250601001** - 待提交的新录入记录（50000 USD / Global Trading）
- **SH20250601006** - 草稿状态记录（28000 USD / Northern Goods）

### 2. 待复核状态（核验线）- 3 条
- **SH20250601002** - 正常待复核、无差异（32500 USD / Pacific Imports）
- **SH20250601003** - **存在金额差异**：导入 125000 USD vs 线上 120000 USD
- **SH20250601007** - **存在付款人+银行参考号差异**：付款人名称缩写、银行参考号末位不一致

### 3. 已归档状态（归档线）- 4 条
- **SH20250601004** - 欧元结算的已归档记录（18000 EUR）
- **SH20250601005** - 正常归档记录（45000 USD / Sunrise Exports）
- **SH20250601008** - 已完成外汇核销的归档记录（72000 USD）
- **SH20250601009** - **完整闭环样例**：
  - 阶段 1 录入：业务员批量导入（金额 68000 USD、付款人 "Western Merchants Ltd."）
  - 阶段 2 核验：单证主管发现差异（金额应为 65000、付款人全称含 Co., Ltd.），标记 2 个差异字段
  - 阶段 3 补正：业务员补正金额 68000→65000、付款人名称 Ltd.→Co., Ltd.
  - 阶段 4 再核验：单证主管复核通过，差异清零
  - 阶段 5 归档：业务经理确认完成归档

### 4. 批量导入批次 - 1 个
- **BATCH20250601001** - 文件「收汇明细_202506.xlsx」，共 9 条记录全部导入成功，其中 2 条在核验阶段发现数据差异

## 统计口径说明（全系统统一）

批次统计和收汇记录统计在**数据概览、收汇记录列表、批次列表、批次详情、收汇记录详情**五处保持同一口径：

### 收汇记录统计口径

| 统计名称 | 计算口径 | API 字段 | 筛选参数 |
|----------|----------|----------|----------|
| 全部收汇 | COUNT(*) 全部记录 | `total` | — |
| 草稿（登记线） | status = 'draft' | `draft` | `?status=draft` |
| 待复核（核验线） | status = 'pending_review' | `pending_review` | `?status=pending_review` |
| 已归档（归档线） | status = 'archived' | `archived` | `?status=archived` |
| **历史曾有差异** | ever_had_difference = 1 | `ever_diff_count` | `?ever_had_difference=1` |
| **当前存在差异** | has_difference = 1 | `difference_count` | `?has_difference=1` |
| **待补正** | has_difference = 1 AND status = 'pending_review' | `diff_pending_count` | `?diff_pending=1` |

### 批次统计口径

| 统计名称 | 计算口径 | 来源 |
|----------|----------|------|
| 导入总数 / total_count | 批量导入时的文件记录数 | batch_imports.total_count |
| 导入成功 / success_count | 导入时写入 settlement_records 的记录数 | batch_imports.success_count |
| 导入失败 / fail_count | 导入时校验失败、未写入的记录数 | batch_imports.fail_count |
| 实际登记 / actual_record_count | settlement_records 中 batch_id = X 的记录总数 | 动态 COUNT(*) |
| 草稿 / draft_count | 状态为 draft 的记录数 | 动态 SUM CASE |
| 待复核 / pending_count | 状态为 pending_review 的记录数 | 动态 SUM CASE |
| 已归档 / archived_count | 状态为 archived 的记录数 | 动态 SUM CASE |
| **历史曾有差异** / ever_diff_count | `ever_had_difference = 1`（核验阶段曾标记过差异，含已补正归档） | 动态 SUM CASE |
| **当前存在差异** / difference_count | `has_difference = 1`（当前仍有差异未补正） | 动态 SUM CASE |
| **待补正** / diff_pending_count | `has_difference = 1` 且 `status = 'pending_review'` | 动态 SUM CASE |
| 已核验 / verified_count | verified_by 不为空的记录数 | 动态 SUM CASE |

### 三个差异指标的区分（演示样例对照）
| 指标 | 样例记录（SH2025060100X） | 数值 | 说明 |
|------|--------------------------|------|------|
| 历史曾有差异 | 003、007、009 | 3 条 | 009 已补正归档，但曾有差异被标记 |
| 当前存在差异 | 003、007 | 2 条 | 009 补正后 has_difference 清零 |
| 待补正 | 003、007 | 2 条 | 009 已归档，不在待复核状态 |

## 核验入口（单证主管）

单证主管登录后，可对"待复核"状态的收汇记录执行核验：

1. 进入「收汇记录详情」页，点击顶部 **核验处理** 按钮
2. 在核验弹窗中：
   - **核验结论**：选择「核验通过」或「退回补正」
   - **差异字段勾选**：自动比对导入来源与线上数据，手动勾选存在差异的字段
   - **线上核验数据录入**：逐字段录入从银行/外管系统查询到的真实数据（收汇日期、金额、币种、付款人、银行、银行参考号）
   - **核验备注/证据说明**：记录合同号、水单编号等核验证据
   - **异常原因**：描述差异或退回原因（如金额不符、付款人拼写错误等）
3. 点击 **确认核验并写入审计轨迹** 完成核验
4. 后端同步更新 settlement_records 主字段（无差异时）、差异状态、复核人和审计轨迹

## 补正入口（外贸业务员）

当收汇记录存在数据差异时：
1. 外贸业务员可在「收汇记录详情」→「差异字段」标签页查看字段级差异对比
2. 点击顶部 **补正数据** 按钮（或差异标签页内的快捷按钮）进入补正表单
3. 系统自动带出当前差异字段的原值与线上核验值，业务员可调整补正值
4. 填写补正原因后提交
5. 后端同步更新 settlement_records 主字段、import_source_data/online_verified_data、差异状态并写入补正记录与审计轨迹
6. 补正后状态保持待复核，由单证主管再次核验

## API 接口

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | /api/login | 用户登录 |
| GET | /api/current-user | 获取当前用户 |
| GET | /api/records | 收汇记录列表 |
| GET | /api/records/stats | 统计数据 |
| GET | /api/records/:id | 收汇记录详情 |
| POST | /api/records | 创建收汇记录 |
| PUT | /api/records/:id | 更新收汇记录 |
| POST | /api/records/:id/submit | 提交复核 |
| POST | /api/records/:id/verify | 核验处理 |
| POST | /api/records/:id/archive | 确认归档 |
| POST | /api/records/:id/correct | 数据补正 |
| GET | /api/records/:id/audit-trails | 审计轨迹 |
| GET | /api/batches | 批量导入批次列表 |
| GET | /api/batches/:id | 批次详情 |
| POST | /api/batch-import | 批量导入文件 |
| GET | /api/audit-trails | 全部审计轨迹 |

## CORS 配置

后端已配置允许 `http://localhost:3003` 跨域访问，前端 API 基础地址为 `http://localhost:8003/api`。
