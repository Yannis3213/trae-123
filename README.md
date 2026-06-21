# 直播电商团队-月底集中处理售后处理单系统

## 项目简介

本系统是直播电商团队月底集中处理售后处理单的管理系统，支持三类角色协同办公：售后处理登记员（补正）、售后处理审核主管（办理）、直播电商团队复核负责人（归档）。

## 技术栈

- **前端**：Vue 3 + Vite + Element Plus + Pinia + Vue Router
- **后端**：Node.js + Hono + better-sqlite3
- **数据库**：本地 SQLite

## 端口配置

- 前端：3002
- 后端：8002
- CORS：前端 `http://localhost:3002` 已配置允许跨域访问后端

## 目录结构

```
trae-123/
├── backend/                 # 后端服务
│   ├── src/
│   │   ├── db/              # 数据库模块
│   │   ├── middleware/      # 中间件
│   │   ├── routes/          # 路由
│   │   └── index.js         # 入口文件
│   ├── data/                # SQLite 数据库文件
│   └── package.json
├── frontend/                # 前端项目
│   ├── src/
│   │   ├── views/           # 页面组件
│   │   ├── components/      # 公共组件
│   │   ├── stores/          # Pinia 状态管理
│   │   ├── router/          # 路由配置
│   │   └── utils/           # 工具函数
│   ├── public/
│   ├── index.html
│   ├── vite.config.js
│   └── package.json
└── README.md
```

## 快速开始

### 1. 数据库初始化

后端启动时会自动初始化数据库表和种子数据，无需手动执行。

如需手动初始化：

```bash
cd backend
npm run init-db
```

数据库文件位置：`backend/data/aftersales.db`

### 2. 安装依赖

```bash
# 安装后端依赖
cd backend
npm install

# 安装前端依赖
cd ../frontend
npm install
```

### 3. 启动项目

**启动后端服务（端口 8002）：**

```bash
cd backend
npm run dev
```

**启动前端服务（端口 3002）：**

```bash
cd frontend
npm run dev
```

启动后访问：http://localhost:3002

## 演示账号

| 账号 | 密码 | 角色 | 说明 |
|------|------|------|------|
| registrar1 | 123456 | 售后登记员 | 负责初始队列补正、签收材料 |
| supervisor1 | 123456 | 审核主管 | 负责中段审核办理 |
| reviewer1 | 123456 | 复核负责人 | 负责最终复核归档 |
| liveops1 | 123456 | 直播运营 | 初始队列提交（同登记员权限） |
| selector1 | 123456 | 选品负责人 | 中段处理（同主管权限） |
| director1 | 123456 | 直播总监 | 最终意见（同复核负责人权限） |

## 系统功能

### 角色与职责

1. **售后处理登记员**（补正）
   - 待签收队列管理
   - 材料补正
   - 签收后流转至审核主管

2. **售后处理审核主管**（办理）
   - 处理中段审核
   - 审核通过流转至复核
   - 异常回传至登记员

3. **直播电商团队复核负责人**（归档）
   - 最终意见
   - 归档完成
   - 异常回传至主管

### 状态流转

```
待签收 → 处理中 → 待复核 → 已完成 → 已归档
   ↓        ↓        ↓
   └─── 异常回传 ───┘
```

### 核心功能

1. **首页概览**
   - 待办队列统计
   - 证据摘要（售后退款、仓库核实、客服回访）
   - 异常样例说明

2. **售后处理单列表**
   - 按角色筛选列表
   - 状态、预警、关键词筛选
   - 批量签收/退回
   - 点击进入详情办理

3. **售后详情办理**
   - 基本信息展示
   - 证据摘要与补充入口
   - 材料清单（缺材料高亮）
   - 处理进度
   - 签收/退回/归档操作
   - 审计日志

4. **月底集中处理队列**
   - 责任人、截止时间、预警等级
   - 状态分布统计
   - 批量推进
   - 逾期预警

### 异常样例

1. **缺材料**
   - 缺少客服回访证据、仓库核实照片等
   - 详情页红色高亮提示，列明缺失原因
   - 签收前弹窗提醒材料不全

2. **逾期**
   - 超过截止时间未处理标记为逾期
   - 列表行底色高亮，预警标签显示
   - 显示逾期天数

3. **退回（异常回传）**
   - 审核不通过可退回前一环节
   - 需填写退回原因
   - 状态变更为「异常回传」

4. **并发冲突**
   - 基于版本号的乐观锁
   - 多人同时操作触发版本冲突
   - 提示刷新页面重试

## 数据库表结构

### users（用户表）
- id: 主键
- username: 用户名
- password: 密码
- name: 姓名
- role: 角色
- department: 部门

### after_sales_orders（售后处理单）
- id: 主键
- order_no: 处理单号
- live_room_name: 直播间名称
- product_name: 商品名称
- sku_info: 规格
- customer_name: 客户姓名
- customer_phone: 客户电话
- after_sales_type: 售后类型
- amount: 金额
- apply_reason: 申请原因
- status: 状态
- current_handler: 当前处理人
- version: 版本号（乐观锁）
- deadline: 截止时间
- warning_level: 预警等级
- responsible_person: 责任人
- audit_remark: 审计备注

### after_sales_evidences（证据表）
- id: 主键
- order_id: 关联订单
- evidence_type: 证据类型
- evidence_content: 证据内容
- uploader: 上传人

### after_sales_materials（材料表）
- id: 主键
- order_id: 关联订单
- material_type: 材料类型（必填/选填）
- material_name: 材料名称
- is_provided: 是否已提供
- missing_reason: 缺失原因

### after_sales_audit_logs（审计日志）
- id: 主键
- order_id: 关联订单
- action: 操作动作
- operator: 操作人
- operator_role: 操作人角色
- remark: 备注
- old_status: 原状态
- new_status: 新状态
- version: 版本号

## 常见问题

### Q: 后端启动后数据库文件在哪里？
A: 自动创建在 `backend/data/aftersales.db`

### Q: 如何重置数据库？
A: 删除 `backend/data/aftersales.db` 文件，重新启动后端即可

### Q: 前端请求跨域怎么办？
A: 前端 Vite 已配置代理 `/api` 到 `http://localhost:8002`，后端也配置了 CORS，直接请求 `/api/xxx` 即可

### Q: 忘记演示账号密码？
A: 所有演示账号密码均为 `123456`

### Q: 怎么测试并发冲突？
A: 打开两个浏览器窗口，用不同账号登录，同时操作同一张单据

## License

MIT
