# 社区团购平台 - 月底集中处理团长结算单系统

## 项目简介

本系统是社区团购平台的月底团长结算单集中处理系统，支持三角色接力审批流程：
- **团长结算登记员**：发起/补正结算单
- **团长结算审核主管**：过程核验、办理结算
- **社区团购平台复核负责人**：复核归档、状态同步

## 技术栈

- **前端**：Lit + Vite
- **后端**：Go + Fiber 框架
- **数据库**：SQLite（本地文件）

## 端口配置

| 服务 | 端口 | 说明 |
|------|------|------|
| 前端 | 3105 | http://localhost:3105 |
| 后端 | 8105 | http://localhost:8105 |

> 前端请求地址、后端监听端口、CORS 白名单均使用以上端口，统一配置。

## 快速启动

### 1. 启动后端服务

```bash
cd backend
go mod tidy
go build -o settlement-server .
mkdir -p data
./settlement-server
```

后端服务启动于 `http://localhost:8105`

### 2. 初始化种子数据

```bash
curl -X POST http://localhost:8105/api/seed
```

> 种子数据包含：6个用户（各角色各2名）、5个团长档案、5条结算单（覆盖各状态）、10个附件、10条处理记录、1条异常原因

### 3. 启动前端服务

```bash
cd frontend
npm install
npm run dev
```

前端服务启动于 `http://localhost:3105`

## 业务流程

### 角色配置

| 角色 | 用户名 | 姓名 | 职责 |
|------|--------|------|------|
| 团长结算登记员 | registrar01 | 张登记 | 发起、补正结算单 |
| 团长结算审核主管 | auditor01 | 王审核 | 过程核验、办理审核 |
| 社区团购平台复核负责人 | reviewer01 | 钱复核 | 复核归档、同步财务 |

### 状态流转

```
待审核 → 审核通过 → 已同步
   ↓         ↓
 已退回    已退回
```

### 三个业务模块

1. **团长结算单登记**（登记员）
   - 新建结算单
   - 补正退回的结算单
   - 提交审核
   - 查看处理进度

2. **过程核验**（审核主管）
   - 审核待办列表
   - 单条审核通过/退回
   - 批量审核
   - 添加审核备注

3. **复核归档**（复核负责人）
   - 复核待办列表
   - 复核通过/退回
   - 批量复核
   - 结算台账查询

## 核心功能

### ✅ 角色权限控制
- 列表、详情、后端接口均按角色过滤
- 越权访问返回 403 错误
- 前端菜单按角色动态显示

### ✅ 状态流转校验
- 操作前校验当前状态
- 版本号校验（防止重复提交、旧版本提交）
- 当前节点校验

### ✅ 批量处理
- 支持批量审核通过/退回
- 支持批量复核归档/退回
- 批量结果逐条显示成功/失败原因
- 异常数据自动停原队列

### ✅ 到期预警
- 正常（7天以上）
- 临期（3天内）
- 逾期（已超期）
- 按预警级别分组展示
- 节点超时落到责任人

### ✅ 证据校验
- 审核前校验必填附件（销售明细报表、团长佣金确认单）
- 缺少证据无法通过审核
- 异常原因同步到页面和接口

### ✅ 审计追踪
- 完整处理记录时间线
- 操作人、角色、动作、备注完整记录
- 异常原因留痕
- 附件上传记录

### ✅ 结算台账
- 已归档结算单查询
- 支持按团长、账期、城市筛选
- 累计销售总额、佣金统计

## API 接口

### 公共接口（无需认证）
- `GET /api/roles` - 获取角色列表
- `POST /api/seed` - 初始化种子数据

### 登记模块（登记员）
- `GET /api/registration/orders` - 结算单列表
- `GET /api/registration/orders/:id` - 结算单详情
- `POST /api/registration/orders` - 创建结算单
- `POST /api/registration/orders/:id/submit` - 提交审核
- `PUT /api/registration/orders/:id/correct` - 补正结算单
- `GET /api/registration/leaders` - 团长列表

### 核验模块（审核主管）
- `GET /api/verification/orders` - 待核验列表
- `GET /api/verification/orders/:id` - 结算单详情
- `POST /api/verification/orders/:id/approve` - 审核通过
- `POST /api/verification/orders/:id/return` - 退回补正
- `POST /api/verification/orders/batch` - 批量处理
- `POST /api/verification/orders/:id/notes` - 添加备注
- `GET /api/verification/warnings` - 到期预警

### 复核模块（复核负责人）
- `GET /api/review/orders` - 待复核列表
- `GET /api/review/orders/:id` - 结算单详情
- `POST /api/review/orders/:id/review` - 复核通过
- `POST /api/review/orders/:id/return` - 退回核验
- `POST /api/review/orders/batch` - 批量复核
- `POST /api/review/orders/:id/notes` - 添加备注
- `GET /api/review/warnings` - 到期预警
- `GET /api/review/archive` - 结算台账

## 数据模型

### settlement_orders - 团长结算单
- 基本信息（单号、团长、账期、金额、佣金）
- 状态、当前节点、版本号
- 各环节处理人
- 到期日期、预警级别

### attachments - 附件
- 文件名、类型、大小、URL
- 分类（销售报表、佣金确认单、审核凭证等）
- 上传人信息

### process_records - 处理记录
- 节点、动作、状态变迁
- 操作人、角色
- 时间、备注

### exception_reasons - 异常原因
- 异常类型、原因描述
- 发生节点、操作人
- 是否已解决、解决时间

### group_leaders - 团长档案
- 团长姓名、电话、社区、城市

### users - 用户表
- 用户名、真实姓名、角色、城市

## 测试场景

### 正常流转测试
1. 登记员创建结算单 → 提交审核
2. 审核主管审核通过
3. 复核负责人复核归档 → 已同步

### 异常场景测试
- ❌ 缺材料：缺少必填附件无法通过审核
- ⚠️ 超时/逾期：临期预警、逾期红色标记
- ↩️ 退回补正：核验或复核环节退回，登记员补正后重提
- 🔄 状态冲突：非预期状态操作被拦截
- 📋 版本冲突：旧版本提交被拦截
- 👤 越权访问：跨角色操作被拒绝
- 📦 批量处理：部分成功部分失败，逐条显示原因
