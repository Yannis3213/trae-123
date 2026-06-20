# 外贸公司-批量导入后校验收汇记录系统

一个围绕收汇核销流程运转的业务系统，覆盖收汇记录登记、过程核验、复核归档三条业务线，支持批量导入、差异比对、审计轨迹全流程管理。

## 技术栈

- **前端**: Remix 2.x (React 18 + TypeScript + Vite)
- **后端**: Node.js + Express 4.x
- **数据库**: SQLite (better-sqlite3)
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

系统初始化后包含四类演示数据：

### 1. 草稿状态（登记线）- 2 条
- SH20250601001 - 待提交的新录入记录
- SH20250601006 - 草稿状态记录

### 2. 待复核状态（核验线）- 3 条
- SH20250601002 - 正常待复核，无差异
- SH20250601003 - 存在金额差异的异常记录
- SH20250601007 - 存在付款人和银行参考号差异的异常记录

### 3. 已归档状态（归档线）- 3 条
- SH20250601004 - 欧元结算的已归档记录
- SH20250601005 - 正常归档记录
- SH20250601008 - 已完成核销的归档记录

### 4. 批量导入批次 - 1 个
- BATCH20250601001 - 包含 8 条记录的导入批次（7 成功 1 异常）

## 补正入口

当收汇记录存在数据差异时：
1. 外贸业务员可在「收汇记录详情」→「差异字段」标签页查看差异
2. 点击「补正数据」按钮进入补正表单
3. 填写补正值和原因后提交
4. 补正记录自动写入审计轨迹
5. 补正后状态保持待复核，由单证主管再次核验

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
