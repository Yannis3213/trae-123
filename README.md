# 法务服务中心-月底集中处理合同审查单系统

## 系统概述

合同审查单全流程管理系统，支持合同审查、意见补正、定稿归档三个核心阶段。
合同审查负责入口数据，意见补正负责过程核对，定稿归档负责最终证据，
三个阶段必须对齐全才能推进到下一状态。

**系统入口固定**: 法务服务中心-月底集中处理合同审查单系统

## 技术栈

- **前端**: Next.js 14 App Router + TypeScript + Ant Design
  - 端口: 3006
- **后端**: Python + Django 5 + Django Ninja
  - 端口: 8006
- **数据库**: SQLite (本地文件 `backend/db.sqlite3`)

## 端口配置说明

所有配置统一使用以下端口，请勿修改：
- 后端服务端口: **8006**
- 前端服务端口: **3006**
- 前端 API 请求地址: `http://localhost:8006/api`
- CORS 白名单已配置允许所有来源

## 角色配置

| 角色 | 账号 | 职责 |
|------|------|------|
| 案件助理 | case_assistant | 维护入口数据 |
| 合同审查登记员 | contract_registrar | 发起/补正 |
| 合同审查审核主管 | review_supervisor | 办理 |
| 承办律师 | lawyer | 核对过程 |
| 律所主任 | director | 确认结果 |
| 法务服务中心复核负责人 | review_leader | 复核归档 |

**所有演示账号密码均为: `123456`**

## 页面标签

系统只出现以下三种状态标签:
- **待分派** (PENDING_ASSIGN)
- **已转办** (ASSIGNED)
- **已回访** (REVIEWED)

## 快速开始

### 1. 后端启动

```bash
cd backend

# 安装依赖
pip install -r requirements.txt

# 数据库迁移（SQLite 初始化）
python manage.py makemigrations
python manage.py migrate

# 创建演示数据（6个用户 + 4类单据）
python manage.py seed_data

# 启动后端服务（端口 8006）
python manage.py runserver 8006
```

后端 API 文档: http://localhost:8006/api/docs

### 2. 前端启动

```bash
cd frontend

# 安装依赖
npm install

# 启动前端服务（端口 3006）
npm run dev
```

前端访问地址: http://localhost:3006

## 四类演示单据

系统预置了四种典型场景的合同审查单，用于测试不同业务场景：

### 1. 【正常流转】软件开发服务合同
- **合同编号**: HT-2026-06-001
- **状态**: 待分派
- **阶段**: 合同审查
- **特点**: 证据齐全，可正常走完完整流程
- **测试路径**: 分派 → 审核 → 归档

### 2. 【缺材料】年度法律顾问服务合同
- **合同编号**: HT-2026-06-002
- **状态**: 已转办
- **阶段**: 意见补正
- **特点**: 缺少审查意见和补正说明，推进时会被拦截
- **测试路径**: 尝试推进 → 被拦截（错误码 42201）→ 上传缺失证据 → 重新提交

### 3. 【超时逾期】设备采购框架合同
- **合同编号**: HT-2026-06-003
- **状态**: 已转办
- **阶段**: 意见补正
- **特点**: 已过截止时间 3 天，非退回操作会被拦截
- **测试路径**: 尝试推进 → 被拦截（错误码 42205）→ 执行退回 → 成功

### 4. 【状态冲突】战略合作框架协议
- **合同编号**: HT-2026-06-004
- **状态**: 已回访
- **阶段**: 定稿归档
- **特点**: 已进入定稿归档但证据不完整，存在退回补正历史记录
- **测试路径**: 尝试用旧版本提交 → 版本冲突（40902）→ 刷新获取最新版本 → 尝试归档 → 证据缺失（42201）→ 补全证据 → 归档成功

## 异常拦截说明

系统在状态变更时会进行多重校验，校验不通过时返回明确的错误码和错误信息，
**不只是靠隐藏按钮**：

| 错误码 | 异常类型 | 触发场景 |
|--------|----------|----------|
| 40100 | 未授权 | 请求未携带 Token |
| 40101 | Token 无效 | Token 过期或伪造 |
| 40300 | 权限不足 | 角色无权限执行该操作 |
| 40301 | 角色要求 | 操作需要特定角色 |
| 40302 | 非当前处理人 | 单据当前处理人不是你 |
| 40901 | 状态冲突 | 当前状态不允许执行该操作 |
| 40902 | 版本冲突 | 提交的版本号与当前版本不一致 |
| 40903 | 重复提交 | 5 分钟内重复执行同一操作 |
| 42201 | 证据缺失 | 当前阶段缺少必填证据 |
| 42202 | 阶段超期 | 阶段处理时间已超期 |
| 42203 | 无效流转 | 状态转换路径不合法 |
| 42204 | 阶段不匹配 | 合同审查/意见补正/定稿归档数据未对齐 |
| 42205 | 单据逾期 | 整体截止时间已过 |

### 异常测试样例

1. **越权操作测试**
   ```bash
   # 用案件助理账号尝试审核
   curl -X POST http://localhost:8006/api/contracts/1/process \
     -H "Authorization: Bearer <case_assistant_token>" \
     -H "Content-Type: application/json" \
     -d '{"action":"review","version":1}'
   # 返回: 403 {"detail":"角色[案件助理]无权执行[review]操作","error_code":"40300"}
   ```

2. **版本冲突测试**
   ```bash
   # 故意传旧版本号
   curl -X POST http://localhost:8006/api/contracts/1/process \
     -H "Authorization: Bearer <token>" \
     -H "Content-Type: application/json" \
     -d '{"action":"review","version":999}'
   # 返回: 422 {"detail":"版本冲突：当前版本为1，您提交的版本为999...","error_code":"40902"}
   ```

3. **证据缺失测试**
   ```bash
   # 尝试推进缺材料的单据
   curl -X POST http://localhost:8006/api/contracts/2/process \
     -H "Authorization: Bearer <token>" \
     -H "Content-Type: application/json" \
     -d '{"action":"review","target_status":"REVIEWED","version":1}'
   # 返回: 422 {"detail":"意见补正过程核对缺少必填证据：补正说明, 审查意见","error_code":"42201"}
   ```

4. **逾期拦截测试**
   ```bash
   # 尝试推进已逾期的单据
   curl -X POST http://localhost:8006/api/contracts/3/process \
     -H "Authorization: Bearer <token>" \
     -H "Content-Type: application/json" \
     -d '{"action":"review","target_status":"REVIEWED","version":1}'
   # 返回: 422 {"detail":"单据已逾期，截止时间为...","error_code":"42205"}
   ```

5. **阶段不匹配测试**
   ```bash
   # 合同审查入口数据未完成时尝试进入定稿归档
   curl -X POST http://localhost:8006/api/contracts/4/process \
     -H "Authorization: Bearer <token>" \
     -H "Content-Type: application/json" \
     -d '{"action":"archive","target_stage":"FINAL_ARCHIVE","version":1}'
   # 返回: 422 {"detail":"合同审查、意见补正、定稿归档数据未对齐：合同审查入口数据不完整","error_code":"42204"}
   ```

## 核心功能

### 1. 列表筛选
- 按状态、阶段、预警状态、证据完整性筛选
- 按合同编号、名称、甲乙双方关键字搜索
- "只看我的"过滤当前用户相关的单据
- 列表根据角色自动过滤可见范围

### 2. 详情办理
- 基本信息展示
- 阶段进度条（合同审查 → 意见补正 → 定稿归档）
- 处理记录时间线（可反推责任）
- 证据附件分阶段展示
- 异常操作记录
- 操作按钮根据角色和状态动态显示

### 3. 批量处理
- 支持批量分派、办理、补正、审核、退回、归档
- 逐条返回处理结果（成功/失败原因）
- 结果表格展示每条明细
- 版本校验，避免并发冲突

### 4. 到期预警队列
- **正常**: 截止时间 > 2 天
- **临期**: 0 ≤ 剩余时间 ≤ 2 天
- **逾期**: 截止时间已过
- 按责任人计算节点超时
- 一眼分清三类状态

### 5. 操作记录审计
- 所有操作都有记录：操作人、角色、动作、原状态、目标状态、时间
- 补正内容单独记录
- 异常操作（越权、冲突、缺证据）单独日志
- 可追溯完整操作链路

## API 列表

### 认证
- `POST /api/auth/login` - 登录
- `GET /api/auth/me` - 获取当前用户
- `GET /api/auth/users` - 获取用户列表

### 合同审查单
- `GET /api/contracts` - 列表查询
- `GET /api/contracts/{id}` - 详情查询
- `POST /api/contracts` - 创建
- `PUT /api/contracts/{id}` - 更新
- `POST /api/contracts/{id}/process` - 处理
- `POST /api/contracts/{id}/assign` - 分派

### 批量处理
- `POST /api/batch/assign` - 批量分派
- `POST /api/batch/process` - 批量处理

### 统计与预警
- `GET /api/statistics` - 统计数据
- `GET /api/warnings` - 到期预警队列

### 证据管理
- `POST /api/evidence/{contract_id}/upload` - 上传证据

## 数据库表结构

SQLite 数据库包含以下表：

| 表名 | 说明 |
|------|------|
| sys_user | 用户表（含角色） |
| contract_review | 合同审查单主表 |
| attachment | 附件/证据表 |
| processing_record | 处理记录表 |
| audit_note | 审计备注表 |
| exception_log | 异常日志表 |
| django_admin_log | Django 操作日志 |

## 权限矩阵

| 操作 | 案件助理 | 登记员 | 审核主管 | 承办律师 | 律所主任 | 复核负责人 |
|------|---------|--------|----------|----------|----------|------------|
| 查看列表 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 创建单据 | ✓ | ✓ | | | | |
| 分派 | | ✓ | ✓ | | | |
| 办理 | | | ✓ | ✓ | | |
| 补正 | | ✓ | | ✓ | | |
| 审核 | | | ✓ | ✓ | | |
| 退回 | | | ✓ | ✓ | | ✓ |
| 归档 | | | | | ✓ | ✓ |
| 最终复核 | | | | | ✓ | ✓ |
| 查看统计 | | | ✓ | | ✓ | ✓ |
| 批量处理 | | ✓ | ✓ | | | ✓ |
| 上传证据 | ✓ | ✓ | ✓ | ✓ | | |

## 注意事项

1. **端口固定**: 后端必须使用 8006，前端必须使用 3006，已在配置中写死
2. **证据对齐**: 三个阶段的证据完整性标志独立校验，必须全部为 true 才能进入定稿归档
3. **版本乐观锁**: 每次操作都要传当前版本号，防止并发修改冲突
4. **拦截机制**: 除了前端按钮隐藏，后端 API 层有独立校验，直接调用接口也会被拦截
5. **操作留痕**: 所有操作包括异常尝试都会记录，支持审计追溯

## 刷新验证

每次刷新页面后，以下数据应保持一致：
- 列表状态与详情状态一致
- 统计数字与实际数据一致
- 到期预警队列分类正确
- 操作记录完整可查
- 版本号与数据库一致
