# 软件外包项目组-月底集中处理缺陷处理单系统

## 项目概述

本系统为软件外包项目组提供月底集中处理缺陷处理单的功能，支持三类角色分工协作：

- **项目助理（缺陷处理登记员）**：创建缺陷处理单、补正信息、提交审核
- **开发负责人（缺陷处理审核主管）**：审核处理、修复验证
- **交付经理（软件外包项目组复核负责人）**：复核归档、月底队列监控

## 技术栈

- **前端**：SvelteKit
- **后端**：Node.js + Express
- **数据库**：SQLite（本地文件）
- **前端端口**：3006
- **后端端口**：8006

## 目录结构

```
trae-123-6/
├── frontend/          # 前端 SvelteKit 项目
│   ├── src/
│   │   ├── routes/    # 页面路由
│   │   │   ├── +page.svelte       # 登录页
│   │   │   ├── +layout.svelte     # 布局
│   │   │   ├── defects/           # 缺陷处理单列表
│   │   │   ├── defects/[id]/      # 缺陷处理单详情
│   │   │   ├── queue/             # 月底队列
│   │   │   └── batch/             # 批量结果
│   │   └── lib/api.js             # API 接口封装
│   ├── package.json
│   ├── svelte.config.js
│   └── vite.config.js
├── backend/           # 后端 Express 项目
│   ├── db/
│   │   ├── database.js  # 数据库初始化
│   │   └── seed.js      # 演示数据生成
│   ├── server.js        # 服务主入口
│   ├── package.json
│   └── defects.db       # SQLite 数据库文件（seed 后生成）
└── README.md
```

## 快速开始

### 1. 安装后端依赖

```bash
cd backend
npm install
```

### 2. 初始化数据库与演示数据

```bash
npm run seed
```

### 3. 启动后端服务

```bash
npm start
```

后端服务地址：http://localhost:8006

### 4. 安装前端依赖

```bash
cd ../frontend
npm install
```

### 5. 启动前端服务

```bash
npm run dev
```

前端服务地址：http://localhost:3006

## 配置说明

### CORS 白名单

后端 CORS 已配置允许以下来源访问：
- `http://localhost:3006`
- `http://127.0.0.1:3006`

配置位置：`backend/server.js` 第 13-16 行

### API 基址

前端 API 基址配置：`http://localhost:8006/api`

配置位置：`frontend/src/lib/api.js` 第 1 行

### 端口配置

- 前端开发端口：3006（配置于 `frontend/vite.config.js`）
- 后端服务端口：8006（配置于 `backend/server.js`）

## 演示账号

| 角色 | 用户名 | 密码 | 权限 |
|------|--------|------|------|
| 项目助理（缺陷处理登记员） | zhujun | zhujun123 | 创建、补正、提交审核 |
| 开发负责人（缺陷处理审核主管） | chenggong | chenggong123 | 审核处理、修复验证 |
| 交付经理（复核负责人） | mengxiang | mengxiang123 | 查看归档、月底队列监控 |

## 四类演示数据

系统预置 8 条缺陷处理单演示数据：

### 待补正（2 条）
- DEF-2026-001：登录页面验证码显示异常（高优先级 · 红色预警）
- DEF-2026-002：订单列表分页功能失效（中优先级 · 黄色预警）

### 复核中（3 条）
- DEF-2026-003：报表导出文件格式错误（高优先级 · 红色预警）
- DEF-2026-004：消息推送延迟严重（中优先级 · 黄色预警）
- DEF-2026-005：个人中心头像上传失败（低优先级 · 绿色预警）

### 办结（3 条）
- DEF-2026-006：搜索功能关键词高亮失效（低优先级 · 绿色预警）
- DEF-2026-007：支付回调通知重复发送（高优先级 · 红色预警）
- DEF-2026-008：购物车数量计算错误（中优先级 · 黄色预警）

## 补正入口

**项目助理（zhujun）** 登录后，可通过以下路径进入补正：

1. **列表页补正**：缺陷处理单列表 → 找到状态为「待补正」的单据 → 点击「提交审核」按钮
2. **详情页补正**：点击缺陷处理单进入详情 → 点击右上角「补正完成，提交审核」按钮
3. **批量补正**：批量结果页 → 勾选多条待补正单据 → 点击「批量提交审核」

## 状态流转

```
待补正(pending_correction) 
    ↓ 项目助理提交审核
复核中(reviewing)
    ↓ 开发负责人审核通过 / 驳回
办结(completed) / 待补正(pending_correction)
```

- 状态标签仅显示：待补正、复核中、办结
- 所有页面状态口径统一，无其他命名

## 功能模块

### 缺陷处理单列表
- 按身份筛选可见数据
- 支持状态、严重程度、关键词搜索
- 分页展示
- 项目助理可批量选择提交

### 缺陷处理单详情
- 基本信息展示
- 缺陷描述
- 审计备注
- 审计轨迹（记录每次状态变更）

### 月底队列
- 责任人、截止时间、预警等级、状态串联展示
- 逾期标识
- 支持按截止日期、严重程度、预警等级、状态排序

### 批量结果
- 批量提交审核（项目助理）
- 批量审核通过/驳回（开发负责人）
- 展示批量操作结果（成功/失败数量及明细）

### 审计轨迹
- 记录每次状态变更
- 包含操作人、操作时间、版本号、备注
- 缺陷处理单详情页可查看完整轨迹

## 数据库表结构

### defect_orders（缺陷处理单表）
- id: 主键
- defect_no: 缺陷单号（唯一）
- title: 标题
- description: 描述
- severity: 严重程度（high/medium/low）
- module: 所属模块
- status: 状态（pending_correction/reviewing/completed）
- current_handler: 当前处理人
- version: 版本号
- submitter: 提交人
- submit_time: 提交时间
- due_date: 截止日期
- responsible_person: 责任人
- warning_level: 预警等级（high/normal/low）
- audit_remark: 审计备注

### audit_trails（审计轨迹表）
- id: 主键
- defect_order_id: 缺陷处理单ID
- action: 操作动作
- old_status: 原状态
- new_status: 新状态
- operator: 操作人
- remark: 备注
- version: 版本号
- created_at: 创建时间

### users（用户表）
- id: 主键
- username: 用户名（唯一）
- password: 密码（加密）
- role: 角色（registrar/auditor/reviewer）
- real_name: 真实姓名
