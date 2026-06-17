# 连锁药房-月底集中处理会员用药单系统

一个专注于会员用药单在「会员购药」「用药提醒」「回访登记」三段流程之间流转的集中处理系统。

## 技术栈

- **前端**: Preact + Vite
- **后端**: Rust + Actix Web
- **数据库**: SQLite (项目内本地文件)

## 端口配置

- 前端服务: `http://localhost:3010`
- 后端服务: `http://localhost:8010`
- API 前缀: `/api`
- CORS: 前端通过 Vite 代理转发到后端

## 项目结构

```
trae-123-10/
├── backend/                  # 后端项目
│   ├── src/
│   │   ├── main.rs          # 主入口
│   │   ├── models/          # 数据模型
│   │   ├── db/              # 数据库初始化
│   │   └── handlers/        # API 处理器
│   ├── data/                # SQLite 数据库文件目录
│   ├── .env                 # 环境变量
│   └── Cargo.toml
├── frontend/                # 前端项目
│   ├── src/
│   │   ├── pages/           # 页面组件
│   │   ├── components/      # 通用组件
│   │   ├── context/         # 状态管理
│   │   ├── utils/           # 工具函数
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── index.html
│   ├── vite.config.js
│   └── package.json
└── README.md
```

## 快速开始

### 环境要求

- Node.js >= 16
- Rust >= 1.70
- Cargo (随 Rust 安装)

### 1. 数据库初始化

数据库会在后端首次启动时自动初始化，包括：
- 创建所有数据表
- 插入演示账号
- 生成示例会员用药单

数据库文件位置: `backend/data/pharmacy.db`

如需重置数据库，删除该文件后重启后端即可。

### 2. 启动后端服务

```bash
cd backend
cargo run
```

后端将在 `http://localhost:8010` 启动。

首次启动会自动下载依赖并编译，可能需要几分钟。

### 3. 启动前端服务

```bash
cd frontend
npm install
npm run dev
```

前端将在 `http://localhost:3010` 启动。

### 4. 访问系统

打开浏览器访问: `http://localhost:3010`

## 演示账号

所有演示账号的密码均为: `123456`

| 用户名 | 角色 | 职责 |
|--------|------|------|
| `reg_clerk` | 会员用药登记员 | 发起和补正会员用药单 |
| `audit_super` | 会员用药审核主管 | 办理各阶段业务 |
| `review_mgr` | 连锁药房复核负责人 | 复核归档 |
| `store_clerk` | 门店店员 | 查看门店队列，办理购药和回访 |
| `pharmacist` | 执业药师 | 查看队列，办理用药提醒 |
| `area_mgr` | 区域经理 | 查看区域内所有单据 |

## 角色与权限

### 会员用药登记员 (registration_clerk)
- 创建会员用药单
- 修改待提交/已退回的用药单
- 提交用药单进入下一阶段
- 重新提交被退回的用药单

### 会员用药审核主管 (audit_supervisor)
- 办理购药阶段
- 办理用药提醒阶段
- 办理回访登记阶段
- 退回用药单

### 连锁药房复核负责人 (review_manager)
- 复核完成的用药单
- 归档用药单
- 退回用药单

### 门店店员 (store_clerk)
- 查看本门店队列
- 办理购药阶段
- 办理回访登记阶段

### 执业药师 (pharmacist)
- 查看本门店队列
- 办理用药提醒阶段

### 区域经理 (area_manager)
- 查看区域内所有单据
- 查看统计数据

## 业务流程

```
登记阶段 → 购药阶段 → 用药提醒阶段 → 回访登记阶段 → 复核阶段 → 归档
   ↓          ↓            ↓              ↓             ↓
  退回       退回         退回           退回          退回
   ↓          ↓            ↓              ↓             ↓
重新提交 →  继续...
```

### 各阶段说明

1. **登记阶段** (registration)
   - 登记员创建用药单，填写会员信息、诊断、用药等
   - 状态: draft → pending_submit → submitted
   - 可退回，退回后可修改重新提交

2. **购药阶段** (purchase)
   - 门店办理会员购药
   - 状态: submitted → in_purchase → purchase_completed
   - 填写购药信息

3. **用药提醒阶段** (reminder)
   - 执业药师进行用药提醒
   - 状态: purchase_completed → in_reminder → reminder_completed
   - 填写提醒记录

4. **回访登记阶段** (followup)
   - 工作人员回访用药效果
   - 状态: reminder_completed → in_followup → followup_completed
   - 填写回访记录

5. **复核阶段** (review)
   - 复核负责人审核所有内容
   - 状态: followup_completed → reviewing → archived
   - 审核通过则归档，有问题可退回

## 到期预警

系统自动计算预警级别，区分三种状态：

- **正常** (normal): 到期日 > 3 天
- **临期** (near_due): 到期日 ≤ 3 天
- **逾期** (overdue): 到期日已过

每个节点超时责任会落到当前阶段的办理人或责任人。

## 常见异常与失败样例

### 1. 缺材料异常
- **场景**: 提交用药单时缺少必要的诊断或用药信息
- **处理**: 审核退回，登记员补正后重新提交
- **审计备注**: 能追踪到"待提交"→"已退回"→"重新提交"的完整链路

### 2. 逾期异常
- **场景**: 用药单超过到期日仍未完成
- **处理**: 系统自动标记为逾期，责任人需说明原因
- **预警**: 临期前 3 天开始预警

### 3. 退回异常
- **场景**: 审核过程中发现问题，退回给前一环节
- **处理**: 退回时必须填写原因，记录异常
- **追踪**: 所有退回记录保存在审计日志和异常记录中

### 4. 并发冲突
- **场景**: 两人同时修改同一份用药单
- **处理**: 使用版本号(version)控制，后提交者会收到冲突提示
- **解决**: 刷新页面获取最新版本后重新操作

## 主要功能

### 列表页
- 支持按状态、阶段、预警级别、会员姓名筛选
- 支持批量提交、批量退回
- 显示预警统计（正常/临期/逾期）
- 我的队列 / 全部单据切换

### 详情页
- 基本信息展示
- 各阶段信息独立标签页
- 审计记录完整追踪
- 异常记录展示
- 处理流程时间线
- 操作按钮按角色权限动态显示

### 审计追踪
- 所有状态变更都有审计记录
- 记录操作人、操作时间、前后状态、备注
- 支持添加自定义备注

## API 接口

### 认证
- `POST /api/auth/login` - 登录

### 会员用药单
- `GET /api/orders` - 获取列表（支持分页、筛选）
- `POST /api/orders` - 创建用药单
- `GET /api/orders/:id` - 获取详情
- `PUT /api/orders/:id` - 修改用药单
- `GET /api/orders/my-queue` - 获取我的队列
- `GET /api/orders/warning-stats` - 获取预警统计
- `POST /api/orders/batch` - 批量操作

### 状态流转
- `POST /api/orders/:id/submit` - 提交
- `POST /api/orders/:id/start-purchase` - 开始购药
- `POST /api/orders/:id/complete-purchase` - 完成购药
- `POST /api/orders/:id/start-reminder` - 开始用药提醒
- `POST /api/orders/:id/complete-reminder` - 完成用药提醒
- `POST /api/orders/:id/start-followup` - 开始回访
- `POST /api/orders/:id/complete-followup` - 完成回访
- `POST /api/orders/:id/return` - 退回
- `POST /api/orders/:id/review` - 开始复核
- `POST /api/orders/:id/archive` - 归档

### 审计与记录
- `GET /api/orders/:id/audit-remarks` - 获取审计备注
- `POST /api/orders/:id/remarks` - 添加备注
- `GET /api/orders/:id/processing-records` - 获取处理记录
- `GET /api/orders/:id/attachments` - 获取附件列表
- `GET /api/orders/:id/exceptions` - 获取异常记录

## 数据库表结构

### users - 用户表
存储系统用户信息和角色权限。

### medication_orders - 会员用药单
主表，存储用药单的所有核心信息，包括各阶段数据。

### audit_remarks - 审计备注
记录所有状态变更和操作备注，用于审计追踪。

### attachments - 附件
存储相关附件信息。

### processing_records - 处理记录
详细记录各阶段的处理过程。

### exception_records - 异常记录
记录业务异常，如退回、逾期等。

## 开发说明

### 并发控制
所有修改操作都使用乐观锁（版本号 version）控制并发。
每次成功修改后版本号 +1，提交时版本号不匹配则返回 409 冲突。

### 权限控制
- 后端每个接口都校验用户角色权限
- 前端按钮和页面按角色动态显示
- 不同角色看到的列表数据范围不同

### 数据一致性
- 状态变更使用数据库事务
- 审计记录和处理记录同步写入
- 页面刷新后列表与详情保持一致

## 注意事项

1. 本系统使用 SQLite 作为数据库，适合中小规模使用
2. 首次启动后端会自动创建数据库和示例数据
3. 生产环境建议更换为 PostgreSQL 或 MySQL
4. JWT 密钥请在 .env 中修改，不要使用默认值
5. 密码使用 bcrypt 加密存储
