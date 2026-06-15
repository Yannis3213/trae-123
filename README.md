# 社区健身房器械巡检管理系统

基于 Qwik City + Litestar 构建的器械巡检单管理系统，支持批量导入、状态流转、审计追踪等完整功能。

## 🎯 核心特性

### 业务流程
- **三角色协作**：会籍顾问建单 → 私教主管推进 → 门店经理复核
- **三状态流转**：待补正 → 复核中 → 办结
- **异常处理**：缺料、逾期、退回补正等异常场景完整支持
- **操作记录**：每一步操作可反推责任，完整审计追踪

### 核心功能
- ✅ 巡检单创建、编辑、查看、状态流转
- ✅ 批量导入（支持重复单号、来源冲突校验）
- ✅ 批量状态变更（部分成功、逐条结果）
- ✅ 按状态分组统计（待补正/复核中/办结）
- ✅ 角色切换、权限控制
- ✅ 版本锁防止重复提交和状态冲突
- ✅ 证据链检查（附件、必填项验证）
- ✅ 审计日志、处理记录、批量操作记录
- ✅ 离线台账溯源（批次号、来源、差异）

## 🏗️ 技术架构

### 端口约定（全局统一）
| 服务 | 端口 | 说明 |
|------|------|------|
| 前端 | 3008 | Qwik City 开发服务器 |
| 后端 | 8008 | Litestar API 服务器 |

**重要**：前后端配置中所有端口、CORS 白名单、代理地址均统一使用以上端口，不得写死其他端口。

### 技术栈
- **前端**：Qwik City 1.x + TypeScript
- **后端**：Python 3.10+ + Litestar 2.x
- **数据库**：SQLite 3（本地文件）
- **认证**：JWT Bearer Token
- **ORM**：SQLAlchemy 2.x

## 📁 项目结构

```
.
├── frontend/                    # Qwik City 前端
│   ├── src/
│   │   ├── routes/             # 路由页面
│   │   │   ├── index.tsx       # 登录页
│   │   │   └── (app)/          # 应用内页面
│   │   │       ├── layout.tsx  # 主布局（侧边栏+导航）
│   │   │       ├── dashboard/  # 工作台
│   │   │       ├── orders/     # 巡检单列表+详情
│   │   │       ├── batch/      # 批量处理
│   │   │       └── audit/      # 审计日志
│   │   ├── lib/                # 工具库
│   │   │   ├── api.ts          # API 客户端
│   │   │   └── auth.ts         # 认证和权限
│   │   └── global.css          # 全局样式
│   └── vite.config.ts          # Vite 配置（端口 3008）
│
├── backend/                     # Litestar 后端
│   ├── app/
│   │   ├── config.py           # 配置（端口 8008）
│   │   ├── database.py         # 数据库连接
│   │   ├── models.py           # 数据模型
│   │   ├── schemas.py          # Pydantic 模型
│   │   ├── services.py         # 业务逻辑
│   │   ├── controllers.py      # API 路由
│   │   ├── auth.py             # 认证和权限
│   │   └── main.py             # 应用入口
│   ├── data/                   # SQLite 数据目录
│   └── requirements.txt        # Python 依赖
│
└── README.md
```

## 🚀 快速开始

### 环境要求
- Node.js >= 18.0.0
- Python >= 3.10
- pip (Python 包管理器)
- npm 或 yarn

### 1. 启动后端服务

```bash
# 进入后端目录
cd backend

# 创建虚拟环境
python3 -m venv .venv
source .venv/bin/activate  # macOS/Linux

# 安装依赖
pip install -r requirements.txt

# 复制环境变量配置
cp .env.example .env

# 启动服务（端口 8008）
python -m app.main
```

后端启动后：
- API 文档：http://localhost:8008/api/schema
- 健康检查：http://localhost:8008/health

**SQLite 初始化**：首次启动时会自动：
1. 在 `backend/data/` 目录下创建 `inspection.db` 数据库文件
2. 创建所有数据表
3. 初始化演示账号和四类演示单据

### 2. 启动前端服务

```bash
# 进入前端目录
cd frontend

# 安装依赖
npm install

# 启动开发服务器（端口 3008）
npm run dev
```

前端启动后访问：http://localhost:3008

## 👤 演示账号

系统内置三个演示账号，密码均为 `123456`：

| 用户名 | 密码 | 角色 | 权限 |
|--------|------|------|------|
| `consultant` | 123456 | 会籍顾问 | 创建巡检单、补正后提交复核 |
| `trainer` | 123456 | 私教主管 | 推进到复核中、退回补正 |
| `manager` | 123456 | 门店经理 | 复核通过、退回补正 |

**角色切换方式**：点击页面右上角「切换角色」按钮即可重新登录选择其他角色。

## 📋 四类演示单据

系统启动后自动创建四张演示巡检单，覆盖所有异常场景：

### 1. 正常流转单
- **单号**：INSP-NORMAL-001
- **器械**：跑步机A01
- **状态**：待补正
- **说明**：无异常，可正常推进到复核中

### 2. 缺料异常单
- **单号**：INSP-MATERIAL-002
- **器械**：动感单车B03
- **状态**：待补正
- **材料状态**：缺料
- **异常**：脚踏板防滑垫缺失
- **推进要求**：必须上传「缺料证明」并填写异常原因

### 3. 逾期异常单
- **单号**：INSP-OVERDUE-003
- **器械**：椭圆机C02
- **状态**：复核中
- **截止日期**：已过期（演示数据设置为昨天）
- **异常**：运动时轨道有异响
- **推进要求**：推进时必须填写逾期原因
- **前置条件**：已上传巡检照片和巡检记录

### 4. 退回补正单
- **单号**：INSP-RETURNED-004
- **器械**：史密斯架D01
- **状态**：待补正
- **异常**：钢索有明显磨损痕迹
- **状态路径**：待补正 → 复核中 → 待补正（已被退回补正）
- **退回原因**：巡检照片不清晰，需要重新拍摄
- **说明**：可查看完整的处理记录时间线

## 🔄 状态流转规则

```
待补正 (会籍顾问)
    ↓ 提交复核 (需巡检照片+巡检记录)
复核中 (私教主管/门店经理)
    ├─→ 待补正 (退回补正)
    └─→ 办结 (需维修确认单+验收照片)
办结 (完成)
```

### 角色权限矩阵
| 操作 | 会籍顾问 | 私教主管 | 门店经理 |
|------|----------|----------|----------|
| 创建巡检单 | ✅ | ❌ | ❌ |
| 编辑待补正单据 | ✅ | ✅ | ✅ |
| 待补正→复核中 | ✅ | ✅ | ✅ |
| 复核中→待补正（退回） | ❌ | ✅ | ✅ |
| 复核中→办结 | ❌ | ✅ | ✅ |
| 批量导入 | ✅ | ✅ | ❌ |
| 批量变更 | ✅ | ✅ | ✅ |

### 必填证据
| 目标状态 | 需上传证据 |
|----------|------------|
| 复核中 | 巡检照片、巡检记录 |
| 办结 | 维修确认单、验收照片 |
| 缺料状态额外 | 缺料证明 |

## 🛡️ 异常拦截机制

### 后端拦截规则（绕开页面调 API 也会被拦截）
1. **越权访问**：根据当前角色判断是否有权操作该状态的单据
2. **处理人校验**：只有当前处理人角色才能推进
3. **版本冲突**：提交版本与数据库版本不一致时拒绝（防止重复提交）
4. **状态冲突**：状态已变更时拒绝操作，提示刷新
5. **缺证据**：缺少必填附件证据时拒绝推进
6. **逾期拦截**：逾期单据推进时必须填写异常原因
7. **缺料拦截**：缺料单据推进时必须填写异常原因并上传缺料证明

### 批量导入拦截
1. **重复回填**：单号已存在的数据自动拒绝
2. **线上线下冲突**：数据来源与导入来源不一致时拒绝
3. **覆盖请求**：不会覆盖已有数据，全部为增量导入

## 🔍 数据库表结构

### inspection_orders（巡检单主表）
存储巡检单核心信息，包含状态、版本、异常类型、批次信息等。

### attachments（附件表）
存储证据文件信息，区分证据类型（巡检照片、巡检记录、维修确认单等）。

### processing_records（处理记录表）
记录每一次状态流转，包含：来源状态、目标状态、操作人、备注、异常原因。

### audit_logs（审计日志表）
记录所有关键操作，包含：操作人、角色、IP、User-Agent、操作详情。

### import_batches（导入批次表）
记录批量导入批次，包含：批次号、来源、成功/失败数量、差异详情。

### batch_operations（批量操作表）
记录每次批量操作的逐条结果，支持失败重试和审计追踪。

## 📊 数据库查询验证

启动后可直接查看 SQLite 数据库验证数据：

```bash
# 进入 backend 目录
cd backend

# 使用 sqlite3 客户端查看
sqlite3 data/inspection.db

-- 查看所有巡检单
SELECT order_no, status, current_handler, version, material_status FROM inspection_orders;

-- 查看处理记录
SELECT order_id, from_status, to_status, action, handler, created_at FROM processing_records ORDER BY created_at DESC;

-- 查看审计日志
SELECT operator_name, operator_role, action, detail, created_at FROM audit_logs ORDER BY created_at DESC;

-- 查看附件证据
SELECT order_id, file_name, evidence_type FROM attachments;
```

## 🧪 异常样例测试

### 测试 1：版本冲突
1. 打开两个浏览器标签页，同时进入同一张单据详情
2. 在第一个标签页提交状态变更
3. 在第二个标签页尝试提交 → 应该提示「版本冲突」

### 测试 2：缺证据拦截
1. 登录会籍顾问，选择一张「待补正」单据
2. 尝试直接推进到「复核中」（不先上传证据）
3. 应该提示「缺少巡检照片证据」

### 测试 3：越权操作
1. 登录会籍顾问
2. 尝试将「复核中」的单据办结 → 应该提示无权限

### 测试 4：批量导入重复
1. 进入批量导入页面，点击「加载演示数据」
2. 执行导入，第3条数据会失败（单号 INSP-NORMAL-001 已存在）
3. 查看差异详情，可看到「重复回填」标记

### 测试 5：逾期推进
1. 登录会籍顾问或私教主管
2. 对 INSP-OVERDUE-003（逾期单）尝试推进
3. 不填异常原因 → 应该提示「单据已逾期，推进时必须填写异常原因」

## 🔧 API 接口列表

### 认证
- `POST /api/auth/login` - 登录
- `GET /api/auth/me` - 获取当前用户

### 巡检单
- `GET /api/inspection-orders` - 列表查询（支持 status、equipment_name 筛选）
- `GET /api/inspection-orders/{id}` - 详情
- `POST /api/inspection-orders` - 创建
- `PUT /api/inspection-orders/{id}` - 更新（需 version）
- `POST /api/inspection-orders/{id}/transition` - 状态流转
- `POST /api/inspection-orders/batch-transition` - 批量状态变更
- `POST /api/inspection-orders/batch-import` - 批量导入

### 查询
- `GET /api/statistics` - 统计数据
- `GET /api/audit-logs` - 审计日志
- `GET /api/processing-records` - 处理记录
- `GET /api/import-batches` - 导入批次
- `GET /api/batch-operations` - 批量操作记录

## 🔄 刷新一致性保证

所有页面刷新后：
- 列表状态与数据库一致
- 详情数据、附件、处理记录完整
- 统计数字准确
- 操作记录完整可追溯

## 📝 注意事项

1. **数据存储**：SQLite 数据库文件位于 `backend/data/inspection.db`，删除该文件可重置所有数据
2. **端口冲突**：确保 3008 和 8008 端口未被占用
3. **CORS**：后端已配置 CORS 白名单，仅允许 `http://localhost:3008` 访问
4. **前端代理**：Vite 配置了 `/api` 代理到 `http://localhost:8008`
5. **JWT 有效期**：7天，过期需重新登录

## 🐛 常见问题

### 后端启动失败
- 检查 Python 版本 >= 3.10
- 确保虚拟环境已激活
- 检查 8008 端口是否被占用：`lsof -i :8008`

### 前端启动失败
- 检查 Node.js 版本 >= 18
- 删除 `node_modules` 重新 `npm install`
- 检查 3008 端口是否被占用：`lsof -i :3008`

### 数据库损坏
删除 `backend/data/inspection.db`，重启后端即可重新初始化。

## 📄 License

MIT
