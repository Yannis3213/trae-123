# 社区健身房-月底集中处理私教课程单系统

🏋️ 社区健身房私教课程单月底集中处理系统，用于拦截课时核销逾期等异常情况，保障私教课程单办理质量。

## 技术栈

- **前端**: Lit + Vite
- **后端**: Node.js + NestJS
- **数据库**: SQLite（本地文件）
- **ORM**: TypeORM
- **端口**: 前端 8010 / 后端 3010

## 项目结构

```
trae-123/
├── backend/                 # 后端项目 (NestJS)
│   ├── data/                # SQLite 数据库文件目录
│   │   └── gym.db           # 数据库文件（自动生成）
│   ├── src/
│   │   ├── config/          # 配置
│   │   ├── entities/        # 数据库实体
│   │   ├── modules/         # 业务模块
│   │   │   └── course-order/ # 课程单模块
│   │   ├── seed/            # 数据种子
│   │   ├── app.module.ts
│   │   └── main.ts
│   └── package.json
├── frontend/                # 前端项目 (Lit + Vite)
│   ├── src/
│   │   ├── pages/           # 页面组件
│   │   ├── styles/          # 全局样式
│   │   ├── app-shell.js     # 应用外壳
│   │   └── main.js
│   ├── index.html
│   └── package.json
└── README.md
```

## 角色与流程

### 三种角色

| 角色 | 用户名 | 姓名 | 职责 |
|------|--------|------|------|
| 会籍顾问 | consultant01 | 张会籍 | 发起课程单、补正材料、提交复核 |
| 私教主管 | supervisor01 | 李主管 | 复核校验、异常拦截、退回补正 |
| 门店经理 | manager01 | 王经理 | 最终确认办结 |

### 三个状态

- **待补正** (pending_fix): 会籍顾问处理阶段，材料不完整需补正
- **复核中** (reviewing): 私教主管审核阶段，进行异常校验
- **办结** (completed): 门店经理确认，流程结束

### 三段主流程

1. **私教预约** - 预约时间、教练安排、材料审核
2. **课时核销** - 课时消耗确认、时限校验
3. **训练反馈** - 训练效果、满意度、证据材料

> 主流程不被通知或导出打断，可连续办理

## 异常拦截机制

复核按钮点击后自动校验三类异常，异常信息写入审计备注：

### 1. 私教预约材料异常
- 缺少合同文件
- 缺少身份证复印件
- 缺少健康声明书
- 预约信息不完整

### 2. 课时核销时限异常
- 核销逾期（超时未核销）
- 缺少会员签字确认
- 核销课时数异常

### 3. 训练反馈证据异常
- 缺少训练照片证据
- 缺少训练视频证据
- 未填写满意度评分
- 未填写训练内容

## 到期预警

| 预警级别 | 说明 | 判定标准 |
|---------|------|---------|
| 正常 | 正常办理中 | 剩余天数 > 1 天 |
| 临期 | 即将到期，需关注 | 剩余天数 ≤ 1 天 |
| 逾期 | 已超期，异常 | 剩余天数 < 0 天 |

节点超时自动落到对应责任人。

## 演示数据

系统启动时自动插入 6 条演示数据，覆盖各种场景：

| 课程单号 | 会员 | 状态 | 场景说明 |
|---------|------|------|---------|
| PT202512001 | 陈明 | 办结 | ✅ 正常流转 - 完整流程演示 |
| PT202512002 | 李婷 | 复核中 | 🔄 复核中 - 正在处理 |
| PT202512003 | 王强 | 待补正 | 📋 缺材料 - 预约材料不完整 |
| PT202512004 | 赵丽 | 待补正 | ⏰ 超时逾期 - 核销逾期 |
| PT202512005 | 孙浩 | 待补正 | ↩️ 退回补正 - 主管审核不通过 |
| PT202512006 | 周敏 | 复核中 | ⚠️ 状态冲突 - 反馈与核销不一致 |

### 异常入口

在课程单详情页点击「**异常入口**」按钮，可查看完整的异常诊断报告，包括：
- 异常项总数
- 预约材料问题清单
- 核销时限问题清单
- 反馈证据问题清单

## 本地启动

### 环境要求

- Node.js >= 16
- npm 或 yarn

### 启动步骤

#### 1. 启动后端服务

```bash
cd backend
npm install
npm run start:dev
```

后端服务地址: http://localhost:3010/api

数据库文件自动生成在 `backend/data/gym.db`

#### 2. 启动前端服务

```bash
cd frontend
npm install
npm run dev
```

前端访问地址: http://localhost:8010

### 快速启动（同时启动前后端）

```bash
# 终端 1
cd backend && npm run start:dev

# 终端 2
cd frontend && npm run dev
```

## SQLite 初始化

系统采用 **自动初始化** 模式：

1. 首次启动后端时，TypeORM 自动创建数据库表结构
2. SeedService 自动检测是否有数据，无数据则插入演示数据
3. 数据库文件位于 `backend/data/gym.db`

### 重置数据库

如需重置数据，删除数据库文件后重启后端即可：

```bash
rm backend/data/gym.db
cd backend && npm run start:dev
```

## CORS 白名单

后端已配置 CORS 白名单，允许以下来源访问：

- `http://localhost:8010`
- `http://127.0.0.1:8010`

配置文件: `backend/src/config/configuration.ts`

## 接口地址

所有接口前缀: `/api`

### 课程单接口

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/course-orders` | 获取课程单列表 |
| GET | `/api/course-orders/:id` | 获取课程单详情 |
| GET | `/api/course-orders/dashboard/stats` | 获取统计数据 |
| GET | `/api/course-orders/users` | 获取用户列表 |
| GET | `/api/course-orders/:id/audit-logs` | 获取审计日志 |
| POST | `/api/course-orders/:id/submit-review` | 提交复核（会籍顾问） |
| POST | `/api/course-orders/:id/supervisor-review` | 复核校验（私教主管） |
| POST | `/api/course-orders/:id/return-fix` | 退回补正（私教主管） |
| POST | `/api/course-orders/:id/fix` | 补正材料（会籍顾问） |
| POST | `/api/course-orders/:id/complete` | 确认办结（门店经理） |

### 查询参数

- `status`: 按状态筛选 (pending_fix / reviewing / completed)
- `role`: 角色过滤
- `userId`: 用户 ID 过滤

### 状态枚举

```
pending_fix  -> 待补正
reviewing    -> 复核中
completed    -> 办结
```

### 预警级别

```
normal   -> 正常
warning  -> 临期
overdue  -> 逾期
```

## 审计追溯

所有操作均记录审计日志，可从详情页回溯：

- 创建课程单
- 提交预约
- 提交复核
- 私教主管复核
- 退回补正
- 补正材料
- 确认办结
- 异常拦截（标记异常原因）

每条日志包含：操作人、操作时间、状态变更、异常原因等。

## 功能特性

✅ 三段式角色权限流转（会籍顾问 → 私教主管 → 门店经理）

✅ 三态管理（待补正 / 复核中 / 办结）

✅ 私教预约、课时核销、训练反馈三段连续办理

✅ 复核点击后自动校验异常，拦截进审计备注

✅ 到期预警（正常 / 临期 / 逾期），超时落责任人

✅ 完整审计日志，支持详情回溯

✅ 内置演示数据，覆盖多种异常场景

✅ 异常入口一键查看诊断报告

✅ SQLite 本地文件存储，开箱即用
