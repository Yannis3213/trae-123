# 旅行社-月底集中处理签证申请系统

月底集中处理签证申请的流程管理平台，覆盖签证申请登记、过程核验、复核归档三个业务模块。

## 技术栈

- 前端：Remix + React + Tailwind CSS（端口 31010）
- 后端：Python + FastAPI + SQLite（端口 81010）

## 快速启动

### 1. 安装依赖

```bash
# 后端
cd backend
pip3 install -r requirements.txt

# 前端
cd ../frontend
npm install
```

### 2. 初始化数据库并填充演示数据

```bash
cd backend
python3 seed.py
```

首次启动后端时也会自动初始化数据库。如需重置演示数据，再次执行 `python3 seed.py`。

### 3. 启动后端

```bash
cd backend
python3 run.py
```

后端运行在 http://localhost:81010

### 4. 启动前端

```bash
cd frontend
npm run dev
```

前端运行在 http://localhost:31010

## 演示账号

| 用户名 | 姓名 | 角色 | ID |
|--------|------|------|-----|
| scheduler_zhang | 张计调 | 计调专员 | 1 |
| supervisor_li | 李主管 | 导游主管 | 2 |
| ops_wang | 王运营 | 运营负责人 | 3 |
| scheduler_zhao | 赵计调 | 计调专员 | 4 |
| supervisor_chen | 陈主管 | 导游主管 | 5 |

## 业务流程

```
计调专员(创建/提交) → 导游主管(核验) → 运营负责人(复核) → 归档
```

### 状态流转

| 当前状态 | 可操作角色 | 可变更状态 |
|----------|-----------|-----------|
| 草稿 | 计调专员 | 已提交 |
| 已提交 | 计调专员 | 待核验 |
| 待核验 | 导游主管 | 核验完成、核验失败 |
| 核验失败 | 导游主管 | 待核验、退回补正 |
| 核验失败 | 计调专员 | 退回补正 |
| 核验完成 | 导游主管 | 待复核 |
| 待复核 | 运营负责人 | 复核通过、复核驳回、退回补正 |
| 复核驳回 | 运营负责人 | 待复核、退回补正 |
| 退回补正 | 计调专员 | 待核验 |
| 复核通过 | 运营负责人 | 已归档 |

### 筛选条件

保留三个关键筛选状态：
- **待核验**：已提交等待导游主管核验
- **核验失败**：材料或信息不通过，需处理
- **核验完成**：导游主管核验通过，待运营负责人复核

## 四类异常样例

### 1. 材料问题

- **申请 #5（孙伟 - 新加坡）**：缺少银行流水和在职证明，核验失败
- **申请 #8（郑十 - 加拿大）**：银行流水余额不足被驳回，需补充存款证明

### 2. 权限问题

- 计调专员尝试复核操作会被拦截
- 导游主管尝试归档操作会被拦截
- 非当前处理人尝试操作会被拦截

### 3. 时限问题

- **申请 #6（钱七 - 美国）**：截止日期已过3天，逾期
- **申请 #7（吴八 - 澳大利亚）**：截止日期临近2天，临期

### 4. 状态问题

- 版本冲突：基于旧版本提交会被拦截
- 状态冲突：不允许跨状态跳转
- 重复提交：同一状态重复操作会被拦截
- 退回补正后直接归档等不符合顺序的变更会被拦截

## API 接口

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | /api/applications | 签证申请列表 |
| GET | /api/applications/expiry-groups | 到期预警分组 |
| GET | /api/applications/{id} | 申请详情 |
| POST | /api/applications | 创建申请 |
| PUT | /api/applications/{id} | 更新申请 |
| POST | /api/applications/{id}/transition | 状态流转 |
| POST | /api/applications/{id}/materials | 添加材料 |
| PUT | /api/applications/{id}/materials/{mid} | 更新材料 |
| POST | /api/applications/{id}/audit-notes | 添加审计备注 |
| POST | /api/applications/{id}/exceptions | 记录异常 |
| POST | /api/applications/{id}/corrections | 创建补正请求 |
| POST | /api/applications/{id}/submission-tracking | 创建递交跟踪 |
| PUT | /api/applications/{id}/submission-tracking | 更新递交跟踪 |
| POST | /api/batch/transition | 批量状态变更 |
| POST | /api/batch/advance-overdue | 批量推进逾期 |
| GET | /api/stats/dashboard | 统计面板 |
| GET | /api/stats/processing-records | 处理记录查询 |
| GET | /api/users | 用户列表 |

## SQLite 数据表

| 表名 | 说明 |
|------|------|
| users | 用户账号 |
| visa_applications | 签证申请主表 |
| visa_materials | 签证材料 |
| processing_records | 处理记录 |
| audit_notes | 审计备注 |
| exception_reasons | 异常原因 |
| submission_tracking | 递交跟踪 |
| correction_requests | 补正请求 |

## 端口说明

- 前端开发服务器：http://localhost:31010
- 后端 API 服务器：http://localhost:81010
- CORS 白名单：http://localhost:31010
- 前端 Vite 代理：/api → http://localhost:81010
