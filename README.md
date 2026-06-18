# 街道办事处-批量导入后校验志愿服务单系统

## 项目概述

街道办事处志愿服务单批量导入后校验系统，支持社区专干建单补正、街道科员办理、分管领导复核的完整工作流。

## 技术栈

- **前端**: Preact + Vite，端口 3002
- **后端**: Node.js + Fastify，端口 8002
- **数据库**: SQLite（better-sqlite3），数据文件 `backend/data/voucher.db`
- **CORS**: 后端允许 `http://localhost:3002` 跨域访问

## 本地运行

### 1. 安装依赖

```bash
cd backend && npm install
cd ../frontend && npm install
```

### 2. 启动后端（端口 8002）

```bash
cd backend
npm run dev
# 或
npm start
```

后端启动时自动执行数据库初始化和种子数据填充（幂等，重复启动不会重复插入）。

### 3. 启动前端（端口 3002）

```bash
cd frontend
npm run dev
```

### 4. 访问

浏览器打开 http://localhost:3002

## 演示账号

| 用户名      | 密码    | 角色       | 姓名   | 所属单位   |
|------------|---------|-----------|--------|-----------|
| community1 | 123456  | 社区专干   | 张社工 | 阳光社区   |
| community2 | 123456  | 社区专干   | 李社工 | 和平社区   |
| street1    | 123456  | 街道科员   | 王科员 | 民政科     |
| leader1    | 123456  | 分管领导   | 赵主任 | 街道办     |

## 四类演示数据

### 1. 缺材料（3 条）

- 张伟（阳光社区环境清洁）、周小芳（关爱老人）、何丽萍（关爱老人）
- 状态：异常，异常原因：缺材料
- 社区专干可进入补正入口，补充材料后提交

### 2. 逾期（3 条）

- 马国强（阳光社区环境清洁）、林小红（关爱老人）、黄志明（阳光社区环境清洁）
- 状态：异常，异常原因：逾期
- 社区专干可补正说明后重新提交

### 3. 退回（2 条）

- 杨秀英（阳光社区环境清洁）、徐海波（关爱老人）
- 状态：已退回，原因：信息不完整
- 经街道科员办理 → 分管领导复核后退回，社区专干可补正

### 4. 并发冲突（2 条）

- 罗小明（阳光社区环境清洁）、谢丽丽（关爱老人）
- 状态：异常，异常原因：并发冲突
- 批量导入时检测到数据已被其他用户更改，重试记录保留

## 补正入口

1. 以社区专干（community1 / community2）登录
2. 进入「志愿服务单登记」标签
3. 找到状态为「异常」或「已退回」的单据
4. 点击「补正」按钮或点击行进入详情
5. 在详情面板的「操作」标签中填写补正表单
6. 修改志愿者信息并填写补正说明（必填）
7. 提交后状态变为「已补正」，等待街道科员办理

## 角色工作流

```
社区专干建单(待确认) → 街道科员办理(已办理) → 分管领导复核(已复核)
       ↓                    ↓                       ↓
   可补正(已补正)       可标记异常(异常)          可退回(已退回)
                            ↓                       ↓
                      社区专干补正              社区专干补正
```

- **社区专干**: 创建志愿服务单、补正异常/退回单据、批量导入、上传附件
- **街道科员**: 办理待确认/已补正单据、标记异常
- **分管领导**: 复核已办理单据（通过/退回）

## SQLite 种子数据

数据库在 `backend/data/voucher.db`，首次启动自动创建并填充：

- 4 个演示用户
- 3 个志愿活动
- 6 条报名审核记录
- 16 条志愿服务单（覆盖所有状态和异常类型）
- 34 条审计轨迹记录
- 1 条批量导入记录（含 5 条明细：新增×2、覆盖×1、冲突×1、失败×1）
- 6 条附件记录

重置数据：删除 `backend/data/voucher.db` 后重启后端即可重新生成。

## API 接口

| 方法   | 路径                                        | 说明               |
|--------|---------------------------------------------|--------------------|
| POST   | /api/auth/login                             | 登录               |
| GET    | /api/auth/me?userId=                        | 获取用户信息        |
| GET    | /api/volunteer-activities                   | 活动列表           |
| POST   | /api/volunteer-activities                   | 创建活动           |
| GET    | /api/registration-reviews                   | 报名列表           |
| POST   | /api/registration-reviews                   | 创建报名           |
| PUT    | /api/registration-reviews/:id/review        | 审核报名           |
| GET    | /api/service-vouchers                       | 服务单列表+统计     |
| GET    | /api/service-vouchers/:id                   | 服务单详情         |
| POST   | /api/service-vouchers                       | 创建服务单         |
| PUT    | /api/service-vouchers/:id/status            | 状态变更           |
| PUT    | /api/service-vouchers/:id/correct           | 补正               |
| PUT    | /api/service-vouchers/:id/process           | 办理               |
| PUT    | /api/service-vouchers/:id/review            | 复核               |
| POST   | /api/service-vouchers/batch-import          | 批量导入           |
| GET    | /api/service-vouchers/batch/:batchId        | 批量结果           |
| POST   | /api/service-vouchers/batch/:batchId/retry  | 重试失败项         |
| GET    | /api/service-vouchers/:id/audit-trail       | 审计轨迹           |
| POST   | /api/service-vouchers/:id/attachments       | 上传附件           |
| GET    | /api/service-vouchers/:id/attachments       | 附件列表           |
| GET    | /api/attachments/:id/download               | 下载附件           |
| GET    | /api/stats                                  | 统计数据           |

## 批量导入说明

- 支持 JSON 输入和文件上传（.json / .csv）
- 导入时自动判定类型：新增（不存在）、覆盖（已存在且无冲突）、冲突（并发修改）
- 失败项可重试（最多 3 次），重试记录保留
- 每次导入生成批次记录，含详细明细

## 状态分组统计

列表统计按「待确认」「异常」「已复查」分组显示：

- **待确认**: 包含待确认、已补正状态
- **异常**: 包含异常状态
- **已复查**: 包含已办理、已复核状态
