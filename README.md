# 行政后勤中心-批量导入后校验访客预约系统

## 项目概述

本系统是一个完整的访客预约全流程管理系统，从后勤主管接手访客预约开始，系统自动检查材料完整性和时限要求。系统支持批量导入、多角色审批、过程核验、复核归档、台账沉淀等完整业务流程。

## 技术栈

### 后端
- **框架**: Litestar 2.9 (Python)
- **数据库**: SQLite (本地文件存储)
- **ORM**: SQLAlchemy 2.0 (异步)
- **认证**: JWT Token
- **端口**: 8006

### 前端
- **框架**: Remix 2.8
- **语言**: TypeScript 5
- **样式**: Tailwind CSS 3.4
- **HTTP客户端**: Axios
- **端口**: 3006

## 端口配置说明

**重要：所有配置统一使用以下端口，请勿修改**

| 服务 | 端口 | 配置位置 |
|------|------|----------|
| 前端开发服务器 | 3006 | `frontend/vite.config.ts`, `frontend/package.json` |
| 后端API服务 | 8006 | `backend/app/config.py`, `backend/app/main.py` |
| 前端API请求地址 | http://localhost:8006/api/v1 | `frontend/app/utils/constants.ts` |
| CORS白名单 | http://localhost:3006 | `backend/app/config.py` |

## 快速开始

### 1. 环境准备

```bash
# 后端依赖安装
cd backend
pip install -r requirements.txt
# 或者使用 poetry
poetry install

# 前端依赖安装
cd ../frontend
npm install
```

### 2. SQLite 数据库初始化

数据库文件位置：`backend/data/visitor_appointment.db`

**首次启动前需要初始化数据库和演示数据：**

```bash
cd backend

# 方式1：只创建数据库表结构
python -c "import asyncio; from app.database import init_db; asyncio.run(init_db())"

# 方式2：创建数据库并初始化演示账号
python -c "
import asyncio
from app.database import init_db, async_session
from app.services.auth_service import AuthService

async def main():
    await init_db()
    async with async_session() as db:
        await AuthService.init_default_users(db)
        await db.commit()

asyncio.run(main())
"

# 方式3：完整初始化（推荐）- 创建数据库 + 账号 + 四类演示数据
python init_demo_data.py
```

**生成批量导入模板（可选）：**

```bash
cd backend
python generate_templates.py
```

### 3. 启动服务

**后端服务 (端口 8006)：**

```bash
cd backend
python -m app.main
# 或者
uvicorn app.main:app --host 0.0.0.0 --port 8006 --reload
```

**前端服务 (端口 3006)：**

```bash
cd frontend
npm run dev
```

### 4. 访问系统

- 前端地址：http://localhost:3006
- 后端API文档：http://localhost:8006/docs
- 后端健康检查：http://localhost:8006/api/v1/health

## 默认账号

系统初始化时会自动创建以下三个角色的账号：

| 角色 | 用户名 | 密码 | 职责 |
|------|--------|------|------|
| 访客预约登记员 | `registrar` | `registrar123` | 发起/补正预约、批量导入 |
| 访客预约审核主管 | `supervisor` | `supervisor123` | 审核办理、退回补正、拒绝 |
| 行政后勤中心复核负责人 | `reviewer` | `reviewer123` | 复核归档、接待确认、离场归档 |

## 四类演示数据说明

执行 `python init_demo_data.py` 后，系统会创建以下四类演示场景：

### 场景1：正常流转 (张正常)
- **状态**: 已完成全流程（离场归档）
- **路径**: 草稿 → 提交审核 → 审核中 → 待复核 → 审核通过 → 接待确认 → 离场归档
- **材料**: 身份证、访客登记表、审批单齐全
- **验证点**: 完整的状态流转、操作记录可追溯、台账沉淀正确

### 场景2：材料缺失 (王缺料)
- **状态**: 退回补正
- **问题**: 提交时缺少「访客登记表」和「来访审批单」
- **验证点**: 材料完整性校验、退回补正流程、异常原因记录、登记员可见补正提示

### 场景3：超期未处理 (赵超时)
- **状态**: 待审核（已超期）
- **问题**: 预约提交后超过48小时未审核
- **验证点**: 超期自动检测、超期标记、超期拦截操作、截止时间计算

### 场景4：状态冲突 (钱冲突)
- **状态**: 待复核
- **包含异常**:
  - 越权操作尝试（登记员越权审核）
  - 版本冲突（使用旧版本提交）
  - 状态跳转冲突（直接从待复核跳转到接待确认）
- **验证点**: 权限控制、版本校验、状态机校验、异常原因留存

## 功能特性

### 🔐 角色权限控制
- 不同角色登录看到不同的列表数据
- 不同角色可执行的操作严格控制
- 操作记录根据角色权限可见性过滤（行政经理可看专员和主管的记录）

### 🔄 状态机流转
```
草稿 → 待审核 → 审核中 → 待复核 → 审核通过 → 接待确认 → 离场归档
         ↓        ↓         ↓
      退回补正   拒绝       拒绝
         ↓
      (重新提交)
```
- 非法状态转换被拦截
- 状态冲突时保留原值
- 提示需要谁补正

### 📋 材料完整性校验
- 提交审核必须有：身份证、访客登记表
- 提交复核必须有：+ 来访审批单
- 材料缺失自动拦截并提示补正

### ⏰ 时限控制
- 待审核：24小时处理时限
- 待复核：48小时处理时限
- 超期自动标记，禁止操作

### 📦 批量导入
- 支持 Excel (.xlsx, .xls) 和 CSV 格式
- 导入前逐行校验（必填字段、格式、重复回填）
- 重复导入拦截（文件哈希校验）
- 导入结果逐条返回（成功/失败原因）
- 批次号、来源、差异留存

### 🔢 版本控制
- 每次操作版本号+1
- 旧版本提交被拦截
- 防止并发修改冲突

### 🔍 审计追溯
- 所有操作留痕（操作人、时间、状态变化、备注）
- 审计备注支持状态标签：待审核、审核通过、已同步
- 异常原因记录（类型、原因、建议、报告人）

### 📊 台账沉淀
- 所有处理结果沉淀到台账
- 支持按访客登记线索筛选
- 可追溯接待确认、离场归档状态
- 显示批次号、来源、差异

### 🛡️ 接口安全
- 即使绕开页面直调接口，后端也会校验：
  - 当前角色权限
  - 当前处理人
  - 当前状态
  - 版本号
  - 必填证据
  - 防重复提交

## 项目结构

```
trae-123-6/
├── backend/                          # 后端 Python 项目
│   ├── app/
│   │   ├── main.py                   # 应用入口 (端口8006)
│   │   ├── config.py                 # 配置文件 (CORS白名单)
│   │   ├── database.py               # 数据库连接
│   │   ├── models/                   # 数据模型
│   │   │   └── __init__.py           # 7张表定义
│   │   ├── services/                 # 业务逻辑
│   │   │   ├── permissions.py        # 角色权限、状态机
│   │   │   ├── state_service.py      # 状态流转服务
│   │   │   ├── auth_service.py       # 认证服务
│   │   │   ├── visitor_service.py    # 访客预约服务
│   │   │   └── batch_service.py      # 批量导入/处理服务
│   │   ├── controllers/              # API接口
│   │   │   └── __init__.py           # 路由定义
│   │   ├── middleware/               # 中间件
│   │   │   └── __init__.py           # 认证中间件
│   │   └── schemas/                  # DTO定义
│   │       └── __init__.py           # 请求/响应模型
│   ├── data/                         # SQLite数据库目录
│   ├── init_demo_data.py             # 演示数据初始化脚本
│   ├── generate_templates.py         # 导入模板生成脚本
│   ├── requirements.txt              # Python依赖
│   └── pyproject.toml                # Poetry配置
│
└── frontend/                         # 前端 Remix 项目
    ├── app/
    │   ├── routes/                   # 页面路由
    │   │   ├── _index.tsx            # 登录页
    │   │   ├── appointments.tsx      # 主布局
    │   │   ├── appointments.registration.tsx   # 访客预约登记
    │   │   ├── appointments.verification.tsx   # 过程核验
    │   │   ├── appointments.review.tsx         # 复核归档
    │   │   ├── appointments.$id.tsx            # 详情页
    │   │   ├── ledger.tsx            # 台账页面
    │   │   └── audit.tsx             # 审计记录
    │   ├── components/               # 通用组件
    │   │   ├── RoleSwitcher.tsx      # 角色切换
    │   │   ├── StatusBadge.tsx       # 状态徽章
    │   │   ├── FilterBar.tsx         # 筛选栏
    │   │   ├── DataTable.tsx         # 数据表格
    │   │   ├── BatchOperationBar.tsx # 批量操作栏
    │   │   ├── BatchResultModal.tsx  # 批量结果弹窗
    │   │   ├── StatusFlowChart.tsx   # 状态流转图
    │   │   ├── ProcessingTimeline.tsx # 处理记录时间线
    │   │   ├── AuditRemarkPanel.tsx  # 审计备注面板
    │   │   ├── EvidenceUploader.tsx  # 证据上传组件
    │   │   └── ConfirmModal.tsx      # 确认对话框
    │   ├── utils/                    # 工具函数
    │   │   ├── api.ts                # API封装 (请求地址8006)
    │   │   ├── auth.ts               # 认证管理
    │   │   ├── constants.ts          # 常量枚举
    │   │   ├── types.ts              # TypeScript类型
    │   │   └── helpers.ts            # 辅助函数
    │   ├── contexts/                 # React Context
    │   │   └── AuthContext.tsx       # 认证上下文
    │   ├── hooks/                    # 自定义Hooks
    │   │   └── useAuth.ts            # 认证Hook
    │   └── root.tsx                  # 根组件
    ├── vite.config.ts                # Vite配置 (端口3006)
    ├── remix.config.js               # Remix配置
    ├── tailwind.config.js            # Tailwind配置
    ├── tsconfig.json                 # TypeScript配置
    └── package.json                  # NPM依赖
```

## 核心业务流程

### 访客预约登记模块（登记员）
1. 手动创建预约或批量导入
2. 上传证据材料（身份证、访客登记表等）
3. 提交审核（系统自动校验材料完整性）
4. 被退回的预约进行补正

### 过程核验模块（审核主管）
1. 查看待审核列表
2. 核验材料完整性
3. 审核通过/退回补正/拒绝
4. 批量审核处理

### 复核归档模块（复核负责人）
1. 查看待复核列表
2. 复核通过/退回/拒绝
3. 接待确认（访客到达）
4. 离场归档（访客离开）
5. 查看台账

## 接口安全校验清单

即使绕开前端页面直接调用接口，后端也会进行以下校验：

| 校验项 | 说明 | 错误提示 |
|--------|------|----------|
| 角色权限 | 检查当前角色是否有权执行该操作 | 越权操作提示 |
| 状态合法性 | 检查当前状态是否允许转换到目标状态 | 状态冲突提示 |
| 版本号 | 提交版本必须等于当前最新版本 | 版本冲突，需要刷新 |
| 材料完整性 | 检查必填证据是否齐全 | 材料缺失提示 |
| 超期检查 | 检查是否超过处理时限 | 已超期提示 |
| 重复提交 | 文件哈希校验防止重复导入 | 重复导入提示 |
| 处理人 | 检查是否是当前处理人 | 非当前处理人提示 |

## 数据库表结构

SQLite 数据库包含以下7张表：

1. **users** - 用户表（账号、角色、密码）
2. **visitor_appointments** - 访客预约主表
3. **attachments** - 附件/证据材料表
4. **processing_records** - 处理记录表（操作日志）
5. **audit_remarks** - 审计备注表
6. **exception_reasons** - 异常原因表
7. **batch_import_records** - 批量导入记录表
8. **visitor_ledgers** - 访客台账表

## 常见问题

### Q: 前端显示 CORS 错误？
A: 确认后端已启动（端口8006），且 `backend/app/config.py` 中的 `CORS_ORIGINS` 包含 `http://localhost:3006`

### Q: 数据库文件在哪里？
A: `backend/data/visitor_appointment.db`，删除该文件重新启动即可重建数据库

### Q: 如何重置演示数据？
A: 删除 `backend/data/visitor_appointment.db`，然后重新执行 `python init_demo_data.py`

### Q: 批量导入支持什么格式？
A: 支持 .xlsx, .xls, .csv 格式，模板可通过 `python generate_templates.py` 生成

## 验证闭环流程

### 正常流转验证
1. 登录 `registrar` 创建预约并提交
2. 登录 `supervisor` 审核通过
3. 登录 `reviewer` 复核通过、接待确认、离场归档
4. 查看台账，状态应为「已离场归档」

### 材料缺失验证
1. 登录 `registrar` 创建预约，不上传材料直接提交
2. 系统提示材料缺失，提交失败
3. 或提交后被 `supervisor` 退回补正

### 超期验证
1. 使用演示数据中的「赵超时」记录
2. 尝试操作，系统提示已超期
3. 查看异常原因，确认超期记录

### 状态冲突验证
1. 登录 `registrar` 尝试直接审核通过（越权）
2. 系统提示越权操作
3. 查看异常原因，确认拦截记录

## License

MIT
