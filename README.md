# B2B批发平台 - 批量导入后校验授信申请系统

## 项目概述

B2B批发平台授信申请管理系统，支持批量导入、校验审核、状态流转、异常拦截和审计追溯。

## 技术栈

- **前端**: SolidStart (Solid.js)
- **后端**: Node.js + Express
- **数据库**: SQLite (better-sqlite3)
- **样式**: Tailwind CSS

## 端口配置

- **前端端口**: 3009
- **后端端口**: 8009
- **API 地址**: http://localhost:8009/api
- **CORS 白名单**: http://localhost:3009

> ⚠️ 所有端口配置统一，请勿修改为其他端口号。

## 快速开始

### 1. 启动后端服务

```bash
cd backend
npm install
npm run init    # 初始化数据库
npm run start   # 启动服务
```

后端服务启动后访问: http://localhost:8009/api/health

### 2. 启动前端服务

```bash
cd frontend
npm install
npm run dev
```

前端服务启动后访问: http://localhost:3009

## 系统角色

| 角色 | 用户名 | 说明 |
|------|--------|------|
| 授信登记员 | clerk1 / clerk2 | 发起/补正授信申请 |
| 授信审核主管 | supervisor1 / supervisor2 | 办理账期授信、额度审核 |
| B2B平台复核负责人 | reviewer1 | 复核归档、生效确认 |
| 商家运营 | merchant_op1 | 处理异常申请 |
| 平台招商 | invest1 | 只读查看申请记录 |

## 业务模块

### 放账期授信
- 校验营业执照、税务登记证、财务报表等材料
- 材料缺失自动标记异常

### 额度审核
- 审核授信额度
- 超时（48小时）自动标记异常

### 生效确认
- 校验授信合同、审批文件、签字确认等证据
- 证据缺失自动拦截

## 状态流转

```
待提交 → 待确认 → 账期授信中 → 额度审核中 → 待复核 → 生效确认中 → 已生效
                ↓           ↓           ↓           ↓
              待补正 ←──── 退回补正 ←──────────┘
                ↑
              异常 → 已复查 → 继续原流程
```

### 状态说明

| 状态 | 说明 |
|------|------|
| 待提交 | 草稿状态，登记员编辑中 |
| 待确认 | 已提交，等待审核主管确认 |
| 账期授信中 | 审核主管处理账期授信 |
| 额度审核中 | 审核主管处理额度审核 |
| 生效确认中 | 平台负责人处理生效确认 |
| 待复核 | 提交给平台负责人复核 |
| 异常 | 发现异常问题 |
| 待补正 | 退回补正，等待登记员修改 |
| 已复查 | 异常已复查通过 |
| 已生效 | 授信生效归档 |
| 已驳回 | 申请被驳回 |

## 校验规则

### 接口层校验
1. **角色权限校验** - 角色无权操作直接拦截
2. **当前处理人校验** - 非当前处理人不能操作
3. **状态校验** - 状态不匹配不能操作
4. **版本校验** - 旧版本提交直接拦截（乐观锁）
5. **必填证据校验** - 缺证据不能操作
6. **重复提交校验** - 同一状态重复提交拦截

### 批量处理校验
1. 账期授信材料校验
2. 额度审核时限校验
3. 生效确认证据校验
4. 异常拦截进审计备注
5. 重复回填拦截
6. 线上线下冲突拦截
7. 覆盖请求拦截

## 核心功能

### 授信申请管理
- 申请列表（分页、筛选、搜索）
- 申请详情（基本信息、三个模块、处理记录、审计备注、异常记录）
- 状态流转（提交、办理、复核、归档、退回、异常、复查）
- 附件/证据管理

### 批量处理
- 批量导入（支持离线台账、商家运营、平台招商来源）
- 批次列表和详情
- 成功/失败逐条记录
- 失败重试
- 批量审计

### 审计轨迹
- 全量操作日志
- 按角色、操作类型筛选
- 关联申请追溯

## 数据库表

1. **users** - 用户表
2. **credit_applications** - 授信申请表
3. **attachments** - 附件/证据表
4. **processing_records** - 处理记录表
5. **audit_notes** - 审计备注表
6. **exception_reasons** - 异常原因表
7. **import_batches** - 导入批次表
8. **import_records** - 导入记录表

## API 接口

### 认证接口
- `POST /api/auth/login` - 登录
- `GET /api/auth/me` - 获取当前用户
- `POST /api/auth/switch-role` - 切换角色

### 授信申请接口
- `GET /api/applications` - 申请列表
- `GET /api/applications/:id` - 申请详情
- `POST /api/applications` - 创建申请
- `PUT /api/applications/:id` - 更新申请
- `POST /api/applications/:id/submit` - 提交申请
- `POST /api/applications/:id/process-account-period` - 处理账期授信
- `POST /api/applications/:id/process-limit-review` - 处理额度审核
- `POST /api/applications/:id/submit-for-review` - 提交复核
- `POST /api/applications/:id/confirm-effective` - 生效确认
- `POST /api/applications/:id/archive` - 归档
- `POST /api/applications/:id/return-correction` - 退回补正
- `POST /api/applications/:id/mark-abnormal` - 标记异常
- `POST /api/applications/:id/recheck` - 复查异常
- `POST /api/applications/:id/reject` - 驳回
- `GET /api/applications/statistics/count` - 统计数据

### 批量处理接口
- `POST /api/batch/import` - 批量导入
- `GET /api/batch` - 批次列表
- `GET /api/batch/:batchId` - 批次详情
- `GET /api/batch/:batchId/records` - 批次记录
- `POST /api/batch/:batchId/retry` - 重试失败项

## 测试场景

### 正常流转测试
1. 登录 clerk1（授信登记员）
2. 新建授信申请
3. 提交申请
4. 切换到 supervisor1（授信审核主管）
5. 办理账期授信
6. 办理额度审核
7. 提交复核
8. 切换到 reviewer1（平台复核负责人）
9. 生效确认
10. 归档

### 异常场景测试
- **缺材料**: 不上传附件直接办理账期授信，会触发材料缺失异常
- **超时**: 额度审核超过48小时，会触发超时异常
- **退回补正**: 审核主管退回补正，登记员重新提交
- **状态冲突**: 在错误的状态下执行操作，会被拦截
- **版本冲突**: 使用旧版本号提交，会被拦截
- **重复回填**: 批量导入相同申请单号，会被拦截
- **线上线下冲突**: 线上线下同单号冲突，会被拦截

## 目录结构

```
.
├── backend/                 # 后端服务
│   ├── server.js           # 入口文件
│   ├── package.json
│   ├── db/
│   │   └── init.js         # 数据库初始化
│   ├── middleware/
│   │   └── auth.js         # 认证中间件
│   ├── routes/
│   │   ├── auth.js         # 认证路由
│   │   ├── applications.js # 申请路由
│   │   ├── attachments.js  # 附件路由
│   │   ├── audit.js        # 审计路由
│   │   └── batch.js        # 批量路由
│   ├── utils/
│   │   ├── db.js           # 数据库工具
│   │   ├── status.js       # 状态映射
│   │   └── validator.js    # 校验工具
│   └── data/
│       └── database.sqlite # SQLite 数据库
│
└── frontend/               # 前端服务
    ├── app.config.ts       # SolidStart 配置
    ├── package.json
    ├── tsconfig.json
    └── src/
        ├── entry-client.tsx
        ├── entry-server.tsx
        ├── root.tsx        # 根组件
        ├── components/     # 组件
        ├── lib/            # 工具库
        ├── routes/         # 页面路由
        └── types.ts        # 类型定义
```

## 注意事项

1. 本系统使用模拟登录，输入用户名即可登录
2. 角色切换会刷新页面数据
3. 所有操作均有审计记录，便于追溯
4. SQLite 数据库文件在 `backend/data/` 目录下
5. 刷新页面后列表、详情、统计和操作记录保持一致
