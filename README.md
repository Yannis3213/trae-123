# 货运物流公司 - 历史记录追溯 · 运输订单系统
========================================

## 一、系统概述
-----------

本系统面向货运物流公司三类核心岗位（客服专员、调度主管、运营经理），按运输订单作为唯一的**历史记录追溯系统。运输订单覆盖运输委托、车辆调度、签收回单三大主流程模块，全程状态流转、处理人、版本、审计备注全部落 SQLite，支持审计轨迹记录操作人、前后状态、失败原因；支持导出当前筛选结果携带数据时间，移动补录不覆盖运输订单原值，详情页同时呈现原记录和补录记录对比视图。

## 二、数据库初始化
-----------------

### 2.1 数据库位置

SQLite 本地文件：`backend/data/freight.db`

**首次启动**：首次启动后端服务时自动完成：

1. 自动建表（GORM AutoMigrate：

| 表名               | 说明
|----------------------|-----------------------------------
| users                | 三类角色用户账号密码 bcrypt 哈希存储
| shipping_orders      | 运输订单主表（含版本、补录标记、原单关联、审计备注
| audit_logs           | 审计轨迹表（前后状态、失败原因、版本变更）
| batch_results       | 批量操作结果汇总
| batch_details     | 批量操作明细（单条失败原因

2. 自动灌入演示数据：

### 2.2 重新初始化（如需重置数据库：

```bash
cd backend
rm -f data/freight.db
./freight-backend    # 重新启动会自动重新建表+灌数据
```

## 三、演示账号
------------

| 角色           | 账号        | 密码       | 部门         | 核心权限
|----------------|-------------|------------|--------------|------------------------
| 客服专员       | kefu01      | kefu123    | 客户服务部   | 录入运输委托、提交复核、发起补录
| 调度主管       | diaodu01    | diaodu123  | 调度中心     | 核对调度信息、录入签收回单、提交归档、驳回
| 运营经理       | yunying01 | yunying123 | 运营管理部   | 确认归档、批量确认归档、重开订单

## 四、运输订单状态流转
------------------

```
 草稿(kefu01 创建 → 待复核 → 已归档(yunying01 确认)
        ↑  ↓          ↓
     diaodu01 提交     重开(运营经理可重开)
     或客服提交
```

**状态名称（中文命名：

- 草稿 → 待复核 → 已归档

- 版本号每次变更均+1，写入审计轨迹

## 五、本地启动方式
------------------

### 5.1 前置依赖：

```bash

### 5.2 启动后端服务 Go （端口 8005：

```bash
cd backend

# 首次编译（CGO 必须打开（SQLite 需要 CGO）
CGO_ENABLED=1 go build -o freight-backend .

# 启动后端：
./freight-backend

# 预期输出：
# Server running on  http://localhost:8005
# Database:         ./data/freight.db
```

后端配置（端口 3005

```bash
cd frontend
npm install            # 首次安装（已装好则跳过
npm start
```

浏览器打开  http://localhost:3005

CORS 后端已配置放行 `http://localhost:3005

## 六、常见异常
--------

| 现象 | 原因 | 解决方式
|------|------|----------
| 后端启动报错 `database is locked` | SQLite 多写冲突 | 关闭其他占用 freight.backend 进程
| 前端启动报错 CGO_ENABLED=1` | 未启用

| 登录返回 401 Unauthorized` | Token 过期或未带 | 重新登录
| 403 Forbidden | 角色越权操作 | 使用对应角色账号操作
| 已归档不可编辑 | 状态为已归档不可编辑运输委托/调度/回单 | 经理可先重开再编辑
| 批量操作全选后状态不符合 | 先过滤当前筛选结果 | 筛选正确状态后再批量
| 导出乱码 | Excel 打开 CSV 默认 GBK | 用 WPS 打开正常，记事本转码 UTF-8
| npm install 版本冲突 | Angular 18 需要 TS 5.5 | `--legacy-peer-deps

## 七、核心字段命名
------------

所有模块 | 页面统一命名：

- 列表（list / detail / batch-results / statistics)：
- 字段：货运物流公司现场叫法：

| 模块 | 字段 | 说明
|------|--------|------
| 运输委托 | 客户名称、客户联系人、客户电话、货物名称、重量、体积、件数、发货地、收货地、计划发运/到达、运费、结算方式
| 车辆调度 | 车牌号、司机姓名、司机电话、车辆类型、装载重量、调度日期、实际发运日期
| 签收回单 | 实际到达日期、签收日期、签收人、签收人电话、签收状态、签收备注、回单号、回单状态

## 八、审计轨迹字段
----------------

| 字段 | 内容
|------|-------
| 操作人 | 姓名 + 角色
| 前后状态 | 例如 草稿 → 待复核，颜色区分
| 失败原因 | 批量逐条列出 | 变动
| 字段变更 | 版本 | v1 → v2
| 审计备注 | 每次操作时输入的备注

## 九、后端 API 速览
----------------

| Method | Path | 说明
|--------|------|-----
| POST   | /api/auth/login | 登录
| GET    | /api/auth/me | 当前用户信息
| GET    | /api/orders | 运输订单（分页+筛选
| GET    | /api/orders/:id | 详情（含补录）
| POST   | /api/orders | 客服创建运输委托
| PUT    | /api/orders/:id/delegate | 更新运输委托
| PUT    | /api/orders/:id/dispatch | 更新车辆调度
| PUT    | /api/orders/:id/receipt | 更新签收回单
| POST   | /api/orders/:id/supplement | 移动补录
| POST   | /api/orders/:id/status | 状态流转
| POST   | /api/orders/batch | 批量操作
| GET    | /api/orders/export | 导出CSV（当前筛选
| GET    | /api/orders/statistics | 统计概览
| GET    | /api/orders/batch-results | 批量结果列表
| GET    | /api/orders/batch-results/:id | 批量明细
| GET    | /api/orders/:id/audit-logs | 审计轨迹
