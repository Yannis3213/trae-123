# 仓储配送中心 - 批量导入后校验退货入库单系统

基于 **Fresh(Next.js) + Python + Litestar + SQLite** 构建的退货入库单责任链审批系统。

## 📋 系统概述

系统围绕退货入库单队列展开，实现责任链连续办理：

```
库管员（初始队列·待分派）
    ↓ 转办
仓储主管（处理中段·已转办）
    ↓ 转办
运营经理（最终意见·已回访）
```

**状态枚举**：待分派、已转办、已回访

**单据类型**：正常、缺材料、逾期、退回补正、状态冲突

## 🚀 快速开始

### 端口配置

| 服务 | 端口 | 地址 |
|------|------|------|
| 前端 (Next.js) | 3004 | http://localhost:3004 |
| 后端 (Litestar) | 8004 | http://localhost:8004 |

### 1. 后端启动

```bash
cd backend

# 创建并激活虚拟环境
python3 -m venv .venv
source .venv/bin/activate

# 安装依赖
pip install -r requirements.txt

# 初始化 SQLite 数据库 + 演示数据
python init_db.py

# 启动后端服务
python app.py
# 或使用 uvicorn
uvicorn app:app --host 0.0.0.0 --port 8004 --reload
```

后端健康检查：http://localhost:8004/api/health

### 2. 前端启动

```bash
cd frontend

# 安装依赖
npm install

# 启动开发服务（端口 3004）
npm run dev
```

前端访问：http://localhost:3004

## 🔑 演示账号

| 角色 | 用户名 | 密码 | 负责队列 |
|------|--------|------|----------|
| 库管员 | `keeper01` | `123456` | 待分派 |
| 仓储主管 | `manager01` | `123456` | 已转办 |
| 运营经理 | `operation01` | `123456` | 已回访 |

## 🔌 CORS 白名单

后端已配置 CORS 允许以下来源：
- `http://localhost:3004`
- `http://127.0.0.1:3004`

## 📡 API 接口地址

所有接口前缀：`http://localhost:8004/api`

### 认证接口

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/auth/login` | 登录获取 Token |
| GET | `/auth/me` | 获取当前用户信息 |

### 退货入库单接口

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/orders/` | 获取退货入库单列表（按角色自动过滤队列） |
| GET | `/orders/statistics` | 获取统计数据 |
| GET | `/orders/{id}` | 获取单据详情（含轨迹、附件、导入失败原因） |
| POST | `/orders/{id}/transition` | 状态流转（带版本校验，防止状态冲突） |

状态流转请求体示例：
```json
{
  "target_status": "已转办",
  "current_version": 1,
  "comment": "入库检查完成，转交主管",
  "evidence": {
    "warehouse_entry_evidence": "已完成退货入库验收"
  }
}
```

### 批量导入接口

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/imports/batch` | 批量导入 Excel 文件（multipart/form-data） |
| GET | `/imports/` | 获取批量导入记录列表 |
| GET | `/imports/{id}` | 获取导入审计详情（含失败原因） |
| GET | `/imports/template` | 获取 Excel 模板格式信息 |

## ⚠️ 异常入口与错误返回

系统在以下场景返回明确错误，**不靠隐藏按钮**：

### 状态冲突（HTTP 409）
```json
{
  "detail": "状态冲突：页面版本为 1，但后端记录已更新至版本 2，请刷新页面后重试"
}
```

### 越权操作（HTTP 403）
```json
{
  "detail": "越权操作：库管员仅能处理待分派状态的单据"
}
```
```json
{
  "detail": "无权查看该状态的单据详情，仅待分派单据可由库管员查看"
}
```

### 认证失败（HTTP 401）
```json
{
  "detail": "缺少有效的认证令牌"
}
```
```json
{
  "detail": "用户名或密码错误"
}
```

### 参数校验失败
导入时每行记录会在详情页标注具体失败原因，如：
- "退货入库单号不能为空"
- "数量必须为正整数"
- "退货入库单号 RT20260601001 已存在"
- "数据库写入失败: ..."

## 💾 SQLite 数据存储

- 数据库文件：`backend/data/warehouse.db`
- 已预置 6 条演示退货入库单，覆盖全部 5 种单据类型和 3 种状态
- 数据重置：删除 `backend/data/warehouse.db` 后重新运行 `python init_db.py`

## 🏗️ 项目结构

```
.
├── backend/                 # 后端 (Python + Litestar)
│   ├── app.py              # 应用入口
│   ├── database.py         # 数据库模型 + SQLite 连接
│   ├── init_db.py          # 数据库初始化脚本
│   ├── auth.py             # JWT 认证 + 权限校验
│   ├── schemas.py          # Pydantic 数据模型
│   ├── requirements.txt    # Python 依赖
│   ├── routes/
│   │   ├── auth_routes.py  # 认证接口
│   │   ├── order_routes.py # 退货入库单接口（责任链流转）
│   │   └── import_routes.py# 批量导入接口
│   ├── data/               # SQLite 数据库文件目录
│   └── uploads/            # 导入文件上传目录
│
└── frontend/               # 前端 (Next.js 14)
    ├── src/
    │   ├── app/
    │   │   ├── layout.tsx       # 根布局
    │   │   ├── page.tsx         # 首页（自动跳转）
    │   │   ├── login/page.tsx   # 登录页
    │   │   ├── complaints/
    │   │   │   ├── page.tsx     # 退货入库单队列首页
    │   │   │   └── [id]/page.tsx# 单据详情页（责任链办理）
    │   │   └── imports/
    │   │       ├── page.tsx     # 批量导入页
    │   │       └── [id]/page.tsx# 导入审计详情页
    │   ├── components/
    │   │   └── AppLayout.tsx    # 主布局组件
    │   └── lib/
    │       └── api.ts           # API 工具 + 类型定义
    ├── package.json
    ├── next.config.js           # 已配置 API 代理
    └── tailwind.config.ts
```

## 🔄 责任链处理顺序

详情页按时间线展示完整处理轨迹，每条记录显示：
- 处理动作
- 状态变更（从 → 到）
- 处理人 + 角色
- 处理时间
- 备注说明

三阶段证据摘要与详情入口：
1. **📥 退货入库证据**（库管员填写）
2. **🔍 质检判定证据**（仓储主管填写）
3. **📍 货位分配证据**（运营经理确认）
