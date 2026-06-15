# 三甲医院医务部-批量导入后校验医疗事件单系统

## 系统简介

本系统专为三甲医院医务部设计，聚焦医疗事件单在**不良事件**、**事件上报**、**整改追踪**之间的流转管理。系统采用角色分离的队列机制，确保各岗位职责清晰，操作留痕完整。

### 核心功能模块

| 模块 | 功能描述 | 操作角色 |
|------|---------|---------|
| **医疗事件单登记** | 不良事件新增，记录患者信息、事件类型、等级、描述 | 科室秘书 |
| **过程核验** | 事件上报补正、转办处理、回访确认，同步记录证据 | 质控医生 |
| **复核归档** | 整改追踪复核、审批归档或退回，形成完整闭环 | 医务部主任 |
| **批量导入** | CSV 批量导入，区分新增、覆盖、冲突三种模式 | 医务部主任 |
| **队列管理** | 按职责拆分待办队列，各人处理各人的事 | 所有角色 |
| **异常追踪** | 缺材料、逾期、退回、并发冲突自动标记 | 系统自动 |

### 状态流转

```
待分派 → 已转办 → 已回访 → 已归档
   ↓        ↓        ↓
  退回     退回     退回
```

- **待分派**：科室秘书创建后，等待质控医生处理
- **已转办**：质控医生已接收，正在处理中
- **已回访**：质控医生已完成回访确认
- **已归档**：医务部主任复核通过，事件单结案
- **已退回**：需要补正材料或重新处理

---

## 数据库初始化

### 数据库说明

- **类型**：SQLite 3
- **文件路径**：`backend/data/medical_events.db`
- **持久化**：所有数据（医疗事件单、附件、处理记录、审计备注、异常原因）均持久化到本地文件，重启应用后数据完整保留

### 数据表结构

| 表名 | 说明 | 关键字段 |
|------|------|---------|
| `medical_events` | 医疗事件单主表 | event_no(唯一)、status、version(乐观锁)、is_overdue、is_missing_material |
| `attachments` | 附件表 | event_id、file_name、file_path |
| `processing_records` | 处理记录表 | action、status_before、status_after、evidence、remark |
| `audit_notes` | 审计备注表 | note_type、content、author |
| `exception_reasons` | 异常原因表 | exception_type(缺材料/逾期/退回/并发冲突/导入失败)、reason |
| `import_records` | 导入记录表 | import_type(新增/覆盖/冲突)、fail_details(JSON)、retry_count |
| `users` | 用户表 | username、password_hash、role、department |

### 自动初始化

首次启动后端服务时，系统将自动：
1. 创建 `backend/data/` 目录
2. 创建 `medical_events.db` 数据库文件
3. 执行建表 SQL 语句
4. 插入演示数据（用户、医疗事件单、处理记录等）

### 手动重置数据库

如需重新初始化数据库：

```bash
# 删除现有数据库
rm -f backend/data/medical_events.db

# 重启后端服务，系统将自动重建
cd backend && uvicorn app.main:app --host 0.0.0.0 --port 8009 --reload
```

---

## 演示账号

系统预置 3 个角色账号，密码均为 `123456`：

| 角色 | 用户名 | 密码 | 职责权限 |
|------|--------|------|---------|
| 🏥 **科室秘书** | `secretary` | `123456` | 创建事件单、补正材料、查看自己创建的事件单 |
| 👨‍⚕️ **质控医生** | `doctor` | `123456` | 转办、回访、查看待处理队列、批量转办 |
| 👔 **医务部主任** | `director` | `123456` | 复核归档、退回、查看所有、批量复核、批量导入 |

### 角色操作按钮对应关系

| 状态 | 科室秘书 | 质控医生 | 医务部主任 |
|------|---------|---------|-----------|
| 待分派 | ❌ | ✅ 转办 | ✅ 转办/退回 |
| 已转办 | ❌ | ✅ 回访/退回 | ✅ 回访/退回 |
| 已回访 | ❌ | ❌ | ✅ 复核/退回 |
| 已退回 | ✅ 补正 | ❌ | ❌ |
| 已归档 | ❌ | ❌ | ❌ |

---

## 常见异常

### 1. 缺材料 ⚠️

**现象**：事件单卡片显示黄色警告标记，列表筛选可选择"缺材料"

**原因**：
- 退回时标记为材料缺失
- 系统自动检测必填附件缺失

**处理方式**：
1. 科室秘书登录，在"我的待补正"队列中找到对应事件单
2. 点击"补正材料"，上传缺失的附件
3. 填写补正说明后提交
4. 状态自动流转回"待分派"

### 2. 逾期 ⏰

**现象**：事件单显示红色逾期标记，标注逾期天数

**原因**：
- 事件发生后超过 3 个工作日未处理
- 转办后超过 5 个工作日未回访

**处理方式**：
1. 系统自动标记 `is_overdue = true`
2. 向当前处理人发送提醒
3. 处理完成后异常记录保留备查

### 3. 已退回 🔴

**现象**：事件单状态为"已退回"，显示退回原因

**原因**：
- 质控医生/医务部主任审核不通过
- 填写了退回原因和异常记录

**处理方式**：
1. 科室秘书在"我的待补正"中查看
2. 根据退回原因修改内容或补充材料
3. 提交后重新进入流程

### 4. 并发冲突 🔄

**现象**：保存时提示"数据已被其他用户更新，请刷新后重试"

**原因**：
- 多人同时编辑同一份事件单
- 基于 version 字段的乐观锁检测到冲突

**处理方式**：
1. 刷新页面获取最新数据
2. 重新编辑后提交
3. 异常记录中保留冲突详情

### 5. 导入失败 ❌

**现象**：导入结果显示部分失败，导入记录中 `fail_count > 0`

**原因**：
- CSV 格式错误
- 必填字段缺失
- 数据校验不通过
- 覆盖模式无权限

**处理方式**：
1. 在导入历史中找到失败记录
2. 查看 `fail_details` 了解具体原因
3. 修改 CSV 后重新导入，或点击"重试失败记录"
4. 重试次数记录在 `retry_count` 字段

---

## 本地启动方式

### 环境要求

- Python 3.9+
- Node.js 18+
- npm 或 pnpm

### 端口说明

| 服务 | 端口 | 地址 |
|------|------|------|
| 前端 SolidStart | 3009 | http://localhost:3009 |
| 后端 Starlette | 8009 | http://localhost:8009 |

### CORS 配置

后端已配置 CORS 中间件，允许 `http://localhost:3009` 跨域访问。前端 API 请求地址为 `http://localhost:8009/api`。

### 启动后端服务（终端 1）

```bash
cd /Users/echo/Desktop/zqzl/yannis3213/trae-123-9/backend

# 创建虚拟环境（首次运行）
python3 -m venv venv
source venv/bin/activate

# 安装依赖（首次运行）
pip install -r requirements.txt

# 启动服务（端口 8009，自动重载）
uvicorn app.main:app --host 0.0.0.0 --port 8009 --reload
```

验证后端是否启动成功：
```bash
curl http://localhost:8009/health
# 预期返回: {"status": "ok"}
```

### 启动前端服务（终端 2）

```bash
cd /Users/echo/Desktop/zqzl/yannis3213/trae-123-9/frontend

# 安装依赖（首次运行）
npm install

# 启动开发服务器（端口 3009）
npm run dev
```

验证前端是否启动成功：
打开浏览器访问 http://localhost:3009

### 完整启动流程

1. **打开终端 1**，启动后端服务
2. **打开终端 2**，启动前端服务
3. 浏览器访问 http://localhost:3009
4. 使用演示账号登录（如：`secretary` / `123456`）
5. 开始体验系统功能

---

## 系统演示数据说明

首次启动后，数据库自动预置以下演示数据：

### 医疗事件单（15 条）

| 状态 | 数量 | 备注 |
|------|------|------|
| 待分派 | 5 | 含 2 条缺材料、1 条逾期 |
| 已转办 | 4 | 含 1 条缺材料、1 条逾期 |
| 已回访 | 3 | 含 1 条并发冲突标记 |
| 已归档 | 1 | 完整流程示例 |
| 已退回 | 2 | 含退回原因记录 |

### 其他演示数据

- 处理记录：32 条（完整的状态流转痕迹）
- 附件：4 条（示例附件记录）
- 异常记录：8 条（覆盖所有异常类型）
- 审计备注：6 条（审核意见和退回说明）
- 导入记录：1 条（8 成功 / 2 失败，支持重试）

---

## 技术栈

### 前端

- **框架**：SolidStart (Solid.js)
- **语言**：TypeScript
- **样式**：Tailwind CSS
- **构建**：Vite
- **路由**：@solidjs/router

### 后端

- **框架**：Starlette (ASGI)
- **服务器**：Uvicorn
- **数据验证**：Pydantic
- **数据库**：SQLite 3
- **认证**：JWT Token

---

## 目录结构

```
trae-123-9/
├── backend/                    # Python + Starlette 后端
│   ├── app/
│   │   ├── main.py            # 应用入口 + API 路由
│   │   ├── database.py        # SQLite 连接
│   │   ├── models.py          # 数据模型
│   │   ├── schemas.py         # Pydantic 模式
│   │   ├── auth.py            # JWT 认证
│   │   ├── utils.py           # 工具函数
│   │   └── seed_data.py       # 演示数据
│   ├── data/
│   │   └── medical_events.db  # SQLite 数据库
│   ├── uploads/               # 附件存储
│   ├── requirements.txt
│   └── .env.example
├── frontend/                   # SolidStart 前端
│   ├── src/
│   │   ├── routes/            # 页面路由
│   │   ├── components/        # 通用组件
│   │   └── lib/               # API、类型、认证
│   ├── package.json
│   ├── vite.config.ts         # 端口 3009 配置
│   └── tailwind.config.js
└── README.md                   # 本文档
```

---

## API 接口速查

### 认证

```bash
# 登录
POST /api/auth/login
Body: {"username": "secretary", "password": "123456"}

# 获取当前用户
GET /api/auth/me
Header: Authorization: Bearer <token>
```

### 事件单

```bash
# 列表（分页、筛选）
GET /api/events?page=1&page_size=10&status=待分派

# 详情（含关联数据）
GET /api/events/:id

# 创建
POST /api/events

# 更新（乐观锁）
PUT /api/events/:id
```

### 状态流转

```bash
# 转办
POST /api/events/:id/assign
Body: {"handler_id": 2, "remark": "请尽快处理", "evidence": "已电话通知"}

# 回访
POST /api/events/:id/visit
Body: {"result": "患者已康复", "evidence": "回访录音_20240115.mp3"}

# 复核归档
POST /api/events/:id/review
Body: {"conclusion": "符合归档条件", "remark": "流程规范"}

# 退回
POST /api/events/:id/return
Body: {"reason": "缺诊断证明", "exception_type": "缺材料"}
```

### 批量操作

```bash
# 批量转办
POST /api/events/batch/assign
Body: {"event_ids": [1, 2, 3], "handler_id": 2}

# 批量复核
POST /api/events/batch/review
Body: {"event_ids": [4, 5], "conclusion": "统一复核通过"}

# 批量导入
POST /api/events/import
FormData: file=@events.csv, import_type=新增|覆盖|冲突

# 重试导入失败记录
POST /api/imports/:id/retry
```

---

## 故障排查

### 后端启动失败

```bash
# 错误: Address already in use
# 解决: 杀掉占用 8009 端口的进程
lsof -ti:8009 | xargs kill -9
```

### 前端启动失败

```bash
# 清除缓存重新安装
rm -rf node_modules package-lock.json
npm install
npm run dev
```

### 前后端通信失败

1. 确认后端已启动：`curl http://localhost:8009/health`
2. 确认前端 API 地址配置正确（`frontend/src/lib/api.ts`）
3. 确认 CORS 配置允许 3009 端口访问

### 数据库损坏

```bash
# 备份后重置
cp backend/data/medical_events.db backup.db
rm backend/data/medical_events.db
# 重启后端自动重建
```
