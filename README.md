# 法务服务中心 - 批量导入后校验法律服务账单系统

## 系统概述

本系统是一个围绕**法律服务账单**全生命周期管理的专业平台，涵盖账单登记、过程核验、复核归档三个核心阶段。系统采用责任链权限设计，确保法律服务账单从导入到归档的全过程可追溯、可审计。

**技术栈**:
- 前端: SolidStart (TypeScript) - 端口 **3006**
- 后端: Python Flask - 端口 **8006**
- 数据库: SQLite 本地存储
- 跨域配置: CORS 白名单 `http://localhost:3006`
- API 基址: `http://localhost:8006/api`

---

## 🚀 快速启动

### 1. 启动后端服务 (端口 8006)

```bash
cd backend

# 创建虚拟环境并安装依赖
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt

# 初始化数据库并导入种子数据
python seed.py

# 启动服务
python app.py
```

后端服务将运行在: **http://localhost:8006**

### 2. 启动前端服务 (端口 3006)

```bash
cd frontend

# 安装依赖
npm install --legacy-peer-deps

# 启动开发服务器
npm run dev
```

前端服务将运行在: **http://localhost:3006**

### 3. 配置说明

- **CORS 白名单**: 后端已配置允许 `http://localhost:3006` 跨域访问
- **API 基址**: 前端已配置为 `http://localhost:8006/api`
- 如需修改端口或域名，请同步更新:
  - 后端: `.env` 文件 (`FLASK_PORT`, `CORS_ORIGIN`)
  - 前端: `src/lib/api.ts` (`API_BASE` 常量)

---

## 🔐 演示账号

所有演示账号密码统一为: **`demo123`**

| 用户名 | 角色 | 角色名称 | 职责 |
|--------|------|----------|------|
| `registrant1` | registrant | **法律服务账登记员** | 账单登记、补正异常 |
| `supervisor1` | supervisor | **法律服务账审核主管** | 过程核验、办理账单 |
| `reviewer1` | reviewer | **法务服务中心复核负责人** | 最终复核、归档 |
| `assistant1` | case_assistant | **案件助理** | 查看待登记队列 |
| `lawyer1` | lawyer | **承办律师** | 查看待核验队列 |
| `director1` | director | **律所主任** | 查看全部账单、监管 |

---

## 📊 四类演示数据

系统预置了 **10条** 法律服务账单、**7条** 证据、**6条** 异常、**15条** 审计记录，覆盖以下四类典型场景：

### 1. 正常账单 (BILL-NORM-001 ~ BILL-NORM-003)
- 数量: 3条，状态覆盖: 待接单、已接单、验收通过
- 包含完整的客户信息、案件信息、金额等
- 证据: 登记阶段案件进展报告（1条）
- 用途: 演示正常流程流转

### 2. 需补正账单 (BILL-CORR-001 ~ BILL-CORR-002)
- 数量: 2条，包含字段异常（案件编号格式错误、律师名称不匹配等）
- 已记录异常原因和补正历史
- 证据: 核验阶段编号调整申请单（1条）
- 异常: 登记阶段资料缺失、核验阶段格式问题（2条）
- **补正入口**: 账单详情页 → 「法律服务账单登记」标签页 → 异常记录 → 添加补正
- 用途: 演示异常补正流程

### 3. 带证据账单 (BILL-EVID-001 ~ BILL-EVID-002)
- 数量: 2条，附带合同、发票、交付单等证据材料
- 证据与工作流阶段关联（登记/核验/复核）
- 证据: 登记阶段(合同)+核验阶段(合同/发票/工作记录)+复核阶段(委托函) 共4条
- 每条证据含: `type`(类型)、`description`(描述)、`file_name`(附件名)、`stage`(阶段)、`handler_name`(处理人)、`difference`(差异说明)、`audit_remark`(审计备注)
- 用途: 演示证据链管理

### 4. 带异常账单 (BILL-EXCP-001 ~ BILL-EXCP-003)
- 数量: 3条，包含金额差异、客户名称更正、律师指派调整等异常记录
- 完整的审计追踪可追溯每次修改
- 证据: 复核阶段客户名称更正说明函（1条）
- 异常: 登记(1)+核验(1)+复核(2) 共4条
- 每条异常含: `field`(异常类型)、`original_value`(原值)、`corrected_value`(改后值)、`reason`(原因)、`stage`(阶段)、`handler_name`(处理人)、`difference`(差异)、`audit_remark`(审计备注)
- 用途: 演示异常处理和责任追溯

---

## 🔄 工作流与权限设计

### 责任链模式

```
[法律服务账单登记员] → [法律服务账审核主管] → [法务服务中心复核负责人]
        ↓补正                   ↓办理                    ↓归档
    待接单 → 已接单 → 验收通过
```

### 状态流转

| 状态代码 | 状态名称 | 可执行角色 | 流转目标 |
|----------|----------|------------|----------|
| `pending` | **待接单** | 登记员、案件助理 | 已接单 |
| `accepted` | **已接单** | 审核主管、承办律师 | 验收通过 |
| `verified` | **验收通过** | 复核负责人、律所主任 | （终态） |

### 角色专属队列

- **案件助理 (case_assistant)**: 仅看到「待接单」状态账单，负责初步登记
- **承办律师 (lawyer)**: 仅看到「已接单」状态账单，负责办理核验
- **律所主任 (director)**: 看到全部账单，拥有全局监管视角

---

## 📝 核心功能

### 1. 批量导入与校验

- **导入格式**: 支持 CSV / JSON
- **校验规则**:
  - 必填字段校验（账单编号、客户名称、金额）
  - 账单编号唯一性检测（重复回填拦截）
  - 数据格式校验（日期、金额、编号格式）
- **离线台账**: `bill_offline_ledger` 表存储原始导入内容，包含:
  - `batch_no` 批次号
  - `source` 数据来源
  - `original_content` 原文内容
  - `difference` 差异字段记录
  - `duplicate_flag` 重复标记
- **导入结果**: 展示成功/失败/重复数量，支持错误详情导出

### 2. 三阶段功能区

每个功能区均可独立操作以下内容：

#### 法律服务账单登记（登记员/案件助理）
- ✅ 更新账单状态（待接单 → 已接单）
- 📎 上传登记阶段证据材料
- ❗ 记录登记阶段异常原因
- 🔧 执行字段补正

#### 过程核验（审核主管/承办律师）
- ✅ 更新账单状态（已接单 → 验收通过）
- 📎 上传核验阶段证据材料
- ❗ 记录核验阶段异常原因
- 🔧 执行核验补正

#### 复核归档（复核负责人/律所主任）
- ✅ 最终确认验收通过
- 📎 上传归档阶段证据材料
- ❗ 记录复核阶段异常原因
- 📦 执行最终归档

### 3. 审计追踪

每次状态变更、字段修改、证据上传、异常记录均会写入 `bill_audits` 表，包含：
- 操作人 ID 和角色
- 操作时间
- 状态变更前后
- 操作类型和备注

**反推责任**: 通过审计日志可清晰追溯每一步操作的责任人

### 4. 异常与补正管理

- 异常记录存储在 `bill_exceptions` 表，包含:
  - `field` 异常类型（金额不符、资料缺失、时间冲突、信息错误、格式问题）
  - `original_value` 原始值
  - `corrected_value` 更正后的值
  - `reason` 异常原因
  - `stage` 阶段（registration/verification/review）
  - `handler_id` / `handler_name` 处理人
  - `difference` 差异说明
  - `audit_remark` 审计备注
- 证据材料存储在 `bill_evidence` 表，包含:
  - `type` 证据类型（发票、合同、委托函、工作记录、出庭证明、其他）
  - `description` 描述
  - `file_name` 附件名称
  - `stage` 阶段
  - `handler_name` 处理人
  - `difference` 差异说明
  - `audit_remark` 审计备注
- 支持从账单详情页直接回溯异常历史和证据链

---

## 📁 项目结构

```
trae-123-6/
├── frontend/                          # SolidStart 前端 (端口 3006)
│   ├── src/
│   │   ├── components/                # 组件
│   │   │   ├── Layout.tsx             # 导航布局
│   │   │   ├── StatCard.tsx           # 统计卡片
│   │   │   ├── StatusBadge.tsx        # 状态徽章
│   │   │   ├── BillList.tsx           # 账单列表
│   │   │   ├── BillDetail.tsx         # 账单详情（三阶段Tab）
│   │   │   ├── EvidenceForm.tsx       # 证据表单
│   │   │   ├── ExceptionForm.tsx      # 异常记录表单
│   │   │   ├── AuditTrail.tsx         # 审计日志时间线
│   │   │   └── BatchImport.tsx        # 批量导入组件
│   │   ├── lib/
│   │   │   ├── types.ts               # TypeScript 类型定义
│   │   │   ├── api.ts                 # API 客户端 (base: http://localhost:8006/api)
│   │   │   └── auth.ts                # 认证状态管理
│   │   └── routes/
│   │       ├── index.tsx              # 登录页
│   │       ├── dashboard.tsx          # 工作台/仪表盘
│   │       ├── batch-import.tsx       # 批量导入页
│   │       └── bills/
│   │           ├── index.tsx          # 账单列表页（角色队列）
│   │           └── [id].tsx           # 账单详情页（工作流）
│   ├── app.config.ts                  # SolidStart 配置（端口3006）
│   ├── vite.config.ts                 # Vite 配置（端口3006）
│   └── package.json
│
├── backend/                           # Flask 后端 (端口 8006)
│   ├── app.py                         # 主应用（CORS、路由、中间件）
│   ├── models.py                      # 数据库模型和工具函数
│   ├── seed.py                        # 数据库初始化和种子数据
│   ├── requirements.txt               # Python 依赖
│   ├── .env.example                   # 环境变量示例
│   └── legal_bills.db                 # SQLite 数据库（seed后生成）
│
└── README.md
```

---

## 🗄️ 数据库表结构

### SQLite Seed 说明

执行 `python seed.py` 会:
1. 创建所有数据表（如果不存在）
2. 清除旧数据（开发环境）
3. 插入 6 个演示用户
4. 插入 13 条演示账单（四类数据）
5. 插入 5 条证据记录
6. 插入 5 条异常记录
7. 插入 15 条审计记录
8. 插入 3 条批量导入台账记录

### 核心数据表

| 表名 | 说明 | 关键字段 |
|------|------|----------|
| `users` | 用户表 | `id`, `username`, `password`, `role`, `full_name` |
| `legal_bills` | 法律服务账单主表 | `id`, `bill_no`, `batch_no`, `source`, `client_name`, `case_no`, `lawyer_name`, `amount`, `status`, `registrant_id`, `supervisor_id`, `reviewer_id` |
| `bill_evidence` | 证据材料表 | `id`, `bill_id`, `type`, `description`, `file_name`, `stage`, `uploader_id`, `handler_name`, `difference`, `audit_remark` |
| `bill_exceptions` | 异常记录表 | `id`, `bill_id`, `field`, `original_value`, `corrected_value`, `reason`, `stage`, `handler_id`, `handler_name`, `difference`, `audit_remark` |
| `bill_audits` | 审计追踪表 | `id`, `bill_id`, `operator_id`, `operator_role`, `action`, `old_status`, `new_status`, `remark` |
| `bill_offline_ledger` | 批量导入台账 | `id`, `bill_id`, `batch_no`, `source`, `original_content`, `difference`, `duplicate_flag`, `import_time` |

---

## 🌐 API 接口列表

所有接口均返回当前角色信息 (`current_role`, `current_role_name`, `current_user`)

| 方法 | 端点 | 说明 |
|------|------|------|
| `POST` | `/api/auth/login` | 登录获取 Token |
| `GET` | `/api/auth/me` | 获取当前用户信息 |
| `GET` | `/api/legal-bills` | 账单列表（支持状态、角色筛选） |
| `GET` | `/api/legal-bills/<id>` | 账单详情（含审计追踪） |
| `POST` | `/api/legal-bills` | 创建账单 |
| `PUT` | `/api/legal-bills/<id>/status` | 更新账单状态（写入审计日志） |
| `POST` | `/api/legal-bills/batch-import` | 批量导入（含重复检查、差异记录） |
| `GET` | `/api/legal-bills/<id>/evidence` | 证据列表 |
| `POST` | `/api/legal-bills/<id>/evidence` | 添加证据 |
| `GET` | `/api/legal-bills/<id>/exceptions` | 异常记录列表 |
| `POST` | `/api/legal-bills/<id>/exceptions` | 添加异常/补正记录 |
| `GET` | `/api/dashboard/stats` | 仪表板统计卡片数据 |
| `GET` | `/api/legal-bills/<id>/audits` | 完整审计追踪 |
| `GET` | `/api/health` | 健康检查 |

---

## 🔧 补正入口指引

### 方式一: 从列表快速补正
1. 登录系统（使用 `registrant1` 或 `assistant1`）
2. 进入「账单列表」→ 选择「待登记队列」
3. 找到状态为「待接单」且标记异常的账单
4. 点击「查看详情」

### 方式二: 从详情页补正（推荐）
1. 进入账单详情页
2. 切换到「法律服务账单登记」标签页（第一阶段）
3. 查看「异常记录」区域
4. 点击「添加补正」按钮
5. 填写:
   - 异常字段（如: `case_no`, `amount`, `lawyer_name`）
   - 原始值（自动填充）
   - 更正后的值
   - 异常原因说明
6. 提交后系统自动:
   - 写入 `bill_exceptions` 表
   - 写入 `bill_audits` 审计记录
   - 更新账单字段值

### 方式三: 批量导入时补正
1. 进入「批量导入」页面
2. 上传文件后查看校验结果
3. 针对标红的错误记录，点击「在线补正」
4. 补正后重新提交导入

---

## 🛡️ 安全设计

1. **Token 认证**: 所有 API 调用需携带 Bearer Token
2. **权限校验**: 每次状态变更前校验角色权限
3. **密码加密**: SHA256 哈希存储用户密码
4. **审计追踪**: 所有操作留痕，支持责任追溯
5. **输入验证**: 后端对所有输入进行格式和范围校验
6. **重复拦截**: 批量导入时自动检测并拦截重复账单编号

---

## ✅ 验证清单

- [x] 后端服务启动在端口 8006
- [x] 前端服务启动在端口 3006
- [x] CORS 跨域配置正确
- [x] API 基址配置正确
- [x] SQLite 数据库初始化完成
- [x] 种子数据导入完成（4类演示数据）
- [x] 6 个演示账号可正常登录
- [x] 角色队列过滤正常
- [x] 三阶段功能区可操作
- [x] 状态变更自动记录审计日志
- [x] 批量导入含重复检测和差异记录
- [x] 异常补正可从详情回溯

---

## 📞 常见问题

**Q: 如何重置数据库？**
A: 删除 `backend/legal_bills.db`，重新执行 `python seed.py`

**Q: 如何修改端口？**
A: 后端修改 `.env` 文件，前端修改 `vite.config.ts` 和 `app.config.ts`，同时更新 `API_BASE`

**Q: 为什么登录后看不到账单？**
A: 不同角色看到不同队列，请确认使用了正确的演示账号

**Q: 如何导出审计日志？**
A: 进入账单详情页 → 审计追踪区域 → 点击「导出」按钮
